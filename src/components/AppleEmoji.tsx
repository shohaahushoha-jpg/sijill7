import React, { useEffect, useMemo, useRef, useState } from 'react';

const APPLE_CDN = 'https://cdn.jsdelivr.net/npm/emoji-datasource-apple@15.1.0/img/apple/64';

/** Converts an emoji string into the hyphen-joined hex codepoint filename used by emoji-datasource-apple. */
function emojiToCodepoints(emoji: string): string {
  const cps: string[] = [];
  for (const ch of emoji) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;
    if (cp === 0xfe0f) continue;
    cps.push(cp.toString(16));
  }
  return cps.join('-');
}

export function countryCodeToAppleFlagUrl(code: string): string {
  const upper = (code || '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return '';
  const offset = 127397;
  const c1 = (upper.charCodeAt(0) + offset).toString(16);
  const c2 = (upper.charCodeAt(1) + offset).toString(16);
  return `${APPLE_CDN}/${c1}-${c2}.png`;
}

interface AppleEmojiProps {
  emoji: string;
  size?: number;
  sizeEm?: string;
  className?: string;
  white?: boolean;
  eager?: boolean;
}

/**
 * Renders any emoji using the site's unified high-resolution emoji artwork
 * across all devices, with seamless native fallback if offline.
 */
export const AppleEmoji: React.FC<AppleEmojiProps> = ({
  emoji,
  size = 18,
  sizeEm,
  className = '',
  white = false,
  eager = false,
}) => {
  const [failed, setFailed] = useState(false);
  const src = useMemo(() => {
    const key = emojiToCodepoints(emoji);
    return key ? `${APPLE_CDN}/${key}.png` : '';
  }, [emoji]);

  if (failed || !src) {
    return (
      <span
        className={`emoji-apple inline-block align-middle leading-none ${white ? 'apple-white' : ''} ${className}`}
      >
        {emoji}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={emoji}
      width={size}
      height={size}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      draggable={false}
      onError={() => setFailed(true)}
      className={`inline-block shrink-0 select-none object-contain ${white ? 'apple-white' : ''} ${className}`}
      style={
        sizeEm
          ? { width: sizeEm, height: sizeEm, verticalAlign: '-0.14em' }
          : { width: size, height: size, verticalAlign: '-0.18em' }
      }
    />
  );
};

interface AppleFlagProps {
  code?: string;
  flag: string;
  size?: number;
  className?: string;
}

export const AppleFlag: React.FC<AppleFlagProps> = ({
  code,
  flag,
  size = 18,
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const src = useMemo(() => {
    if (code && /^[A-Za-z]{2}$/.test(code)) return countryCodeToAppleFlagUrl(code);
    const key = emojiToCodepoints(flag);
    return key ? `${APPLE_CDN}/${key}.png` : '';
  }, [code, flag]);

  if (failed || !src) {
    return (
      <span className={`emoji-apple inline-block align-middle leading-none ${className}`}>
        {flag}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={flag}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setFailed(true)}
      className={`inline-block shrink-0 select-none align-[-0.18em] object-contain ${className}`}
      style={{ width: size, height: size }}
    />
  );
};

// Matches Unicode emoji sequences including ZWJ sequences, flags, skin tones, and keycaps
const EMOJI_SPLIT_REGEX =
  /(\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*)/gu;

interface AppleTextProps {
  text: string;
  emojiSize?: number;
  inlineMode?: boolean;
  eager?: boolean;
}

/**
 * Automatically replaces every emoji inside any text string
 * with the site's unified emoji artwork on every device.
 */
export const AppleText: React.FC<AppleTextProps> = ({
  text,
  emojiSize = 18,
  inlineMode = false,
  eager = false,
}) => {
  const parts = useMemo(() => {
    if (!text) return [];
    return text.split(EMOJI_SPLIT_REGEX);
  }, [text]);

  if (parts.length === 1) return <>{text}</>;

  return (
    <>
      {parts.map((part, idx) => {
        if (!part) return null;
        if (idx % 2 === 1) {
          return (
            <AppleEmoji
              key={`${idx}-${part}`}
              emoji={part}
              size={emojiSize}
              sizeEm={inlineMode ? '1.05em' : undefined}
              eager={eager}
              white={part === '🪶' || part === '🪶\uFE0F'}
              className={inlineMode ? '' : 'mx-[1px]'}
            />
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
};

interface AppleEmojiTextareaProps
  extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  wrapperClassName?: string;
  mirrorClassName?: string;
  placeholderClassName?: string;
  caretClassName?: string;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
}

/**
 * Seamless live-emoji textarea: keeps native typing, cursor, RTL/LTR shaping,
 * selection, copy/paste, and resize while immediately displaying unified emoji artwork inline.
 */
export const AppleEmojiTextarea: React.FC<AppleEmojiTextareaProps> = ({
  value,
  onChange,
  placeholder,
  className = '',
  wrapperClassName = '',
  mirrorClassName = '',
  placeholderClassName = 'text-[#4A4D56]',
  caretClassName = 'caret-[#E8E6E1]',
  textareaRef,
  onScroll,
  dir,
  ...rest
}) => {
  const innerMirrorRef = useRef<HTMLDivElement | null>(null);
  const innerTaRef = useRef<HTMLTextAreaElement | null>(null);
  const resolvedRef = textareaRef ?? innerTaRef;

  const syncScroll = () => {
    const ta = resolvedRef.current;
    const mirror = innerMirrorRef.current;
    if (!ta || !mirror) return;
    mirror.scrollTop = ta.scrollTop;
    mirror.scrollLeft = ta.scrollLeft;
  };

  useEffect(() => {
    syncScroll();
  });

  // Preserve trailing blank line height in mirror div
  const mirrorContent = value.endsWith('\n') ? `${value}\u200B` : value;

  return (
    <div className={`relative ${wrapperClassName}`}>
      <div
        ref={innerMirrorRef}
        aria-hidden="true"
        dir={dir}
        className={`emoji-mirror pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap break-words ${mirrorClassName}`}
      >
        {value ? (
          <AppleText text={mirrorContent} inlineMode eager />
        ) : (
          <span className={placeholderClassName}>{placeholder}</span>
        )}
      </div>
      <textarea
        ref={resolvedRef}
        value={value}
        onChange={onChange}
        onScroll={(e) => {
          syncScroll();
          onScroll?.(e);
        }}
        placeholder={placeholder}
        dir={dir}
        className={`emoji-input-native relative z-10 block w-full bg-transparent text-transparent placeholder:text-transparent selection:bg-[#93A8BC]/35 selection:text-transparent ${caretClassName} ${className}`}
        {...rest}
      />
    </div>
  );
};

interface AppleEmojiInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  wrapperClassName?: string;
  mirrorClassName?: string;
  placeholderClassName?: string;
  caretClassName?: string;
}

/**
 * Seamless live-emoji single-line input: renders unified emoji artwork inline while typing
 * without any extra preview bars or hints.
 */
export const AppleEmojiInput: React.FC<AppleEmojiInputProps> = ({
  value,
  onChange,
  placeholder,
  className = '',
  wrapperClassName = '',
  mirrorClassName = '',
  placeholderClassName = 'text-[#4A4D56]',
  caretClassName = 'caret-[#E8E6E1]',
  onScroll,
  dir,
  type = 'text',
  ...rest
}) => {
  const mirrorRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const syncScroll = () => {
    const el = inputRef.current;
    const mirror = mirrorRef.current;
    if (!el || !mirror) return;
    mirror.scrollLeft = el.scrollLeft;
  };

  useEffect(() => {
    syncScroll();
  });

  return (
    <div className={`relative flex items-center ${wrapperClassName}`}>
      <div
        ref={mirrorRef}
        aria-hidden="true"
        dir={dir}
        className={`emoji-mirror pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre ${mirrorClassName}`}
      >
        <span className="inline-block w-full truncate">
          {value ? (
            <AppleText text={value} inlineMode eager />
          ) : (
            <span className={placeholderClassName}>{placeholder}</span>
          )}
        </span>
      </div>
      <input
        ref={inputRef}
        type={type}
        value={value}
        onChange={onChange}
        onScroll={(e) => {
          syncScroll();
          onScroll?.(e);
        }}
        placeholder={placeholder}
        dir={dir}
        className={`emoji-input-native relative z-10 block w-full bg-transparent text-transparent placeholder:text-transparent selection:bg-[#93A8BC]/35 selection:text-transparent ${caretClassName} ${className}`}
        {...rest}
      />
    </div>
  );
};

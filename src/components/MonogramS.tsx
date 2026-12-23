import React from 'react';
import { MEDIA } from '../lib/media';

interface MonogramSProps {
  className?: string;
  size?: number;
  animate?: boolean;
  innerCutColor?: string;
}

/**
 * Official Sijill S-quill logo supplied by the owner.
 * Circular overflow masking + subtle zoom removes the tiny corner download icon
 * while screen blending fuses pure black cleanly into any dark surface.
 */
export const MonogramS: React.FC<MonogramSProps> = ({
  className = '',
  size = 28,
  animate = false,
}) => (
  <span
    style={{ width: size, height: size }}
    className={`blend-screen relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full select-none ${
      animate ? 'animate-fade-soft' : ''
    } ${className}`}
    aria-hidden="true"
  >
    <img
      src={MEDIA.brandLogo}
      alt=""
      draggable={false}
      decoding="async"
      className="h-full w-full scale-[1.24] object-cover object-center contrast-[1.08] brightness-[1.05]"
    />
  </span>
);

export const InkFeatherIcon: React.FC<{ className?: string; size?: number }> = ({
  className = '',
  size = 20,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5l6.74-6.76Z"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M16 8 2 22" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
    <path d="M17.5 15H9" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
  </svg>
);

/**
 * Lightweight GPU-composited void backdrop (zero fixed looping video overhead)
 * so every scroll and transition runs effortlessly at 60fps.
 */
export const WatermarkS: React.FC = () => (
  <div
    aria-hidden="true"
    className="gpu-layer pointer-events-none fixed inset-0 z-0 overflow-hidden select-none bg-[#020203]"
  >
    <img
      src={MEDIA.halftoneStars}
      alt=""
      decoding="async"
      className="blend-screen absolute inset-0 h-full w-full object-cover opacity-[0.055]"
    />
    <div className="absolute inset-0 flex items-center justify-center">
      <img
        src={MEDIA.sigil}
        alt=""
        decoding="async"
        className="blend-screen h-[400px] w-[400px] object-contain opacity-[0.06] sm:h-[500px] sm:w-[500px]"
      />
    </div>
    <div
      className="absolute inset-0"
      style={{
        background:
          'radial-gradient(ellipse at center, rgba(2,2,3,0.3) 0%, rgba(2,2,3,0.78) 68%, rgba(2,2,3,0.97) 100%)',
      }}
    />
  </div>
);

export const BootLoader: React.FC<{ visible: boolean }> = ({ visible }) => {
  if (!visible) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#020203]"
      aria-label="Loading Sijill"
    >
      <div className="relative z-10 flex flex-col items-center gap-3">
        <MonogramS size={72} animate />
        <span className="font-display text-sm tracking-[0.28em] text-[#E8E6E1]/90 uppercase">
          Sijill
        </span>
      </div>
    </div>
  );
};

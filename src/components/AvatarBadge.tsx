import React, { useState } from 'react';
import { User } from 'lucide-react';

interface AvatarBadgeProps {
  presetId?: string | null | undefined;
  customDataUrl: string | null | undefined;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarBadgeProps['size']>, string> = {
  xs: 'h-5 w-5',
  sm: 'h-7 w-7',
  md: 'h-8 w-8',
  lg: 'h-10 w-10',
  xl: 'h-14 w-14',
};

const ICON_SIZES: Record<NonNullable<AvatarBadgeProps['size']>, string> = {
  xs: 'h-3 w-3',
  sm: 'h-3.5 w-3.5',
  md: 'h-4 w-4',
  lg: 'h-5 w-5',
  xl: 'h-7 w-7',
};

export const AvatarBadge: React.FC<AvatarBadgeProps> = ({
  customDataUrl,
  size = 'md',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (customDataUrl && !imgFailed) {
    return (
      <div
        className={`shrink-0 overflow-hidden rounded-full border border-[#E8E6E1]/20 bg-[#0A0B0F] ${SIZE_CLASSES[size]} ${className}`}
      >
        <img
          src={customDataUrl}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-full border border-[#E8E6E1]/14 bg-[#0A0B0F] text-[#98A0AE] select-none ${SIZE_CLASSES[size]} ${className}`}
      aria-hidden="true"
    >
      <User className={ICON_SIZES[size]} />
    </div>
  );
};

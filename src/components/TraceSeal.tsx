import React from 'react';
import { Language } from '../types';
import { MonogramS } from './MonogramS';

export type TraceTier = 0 | 1 | 2 | 3 | 4;

export function getTraceTier(days: number): TraceTier {
  if (days >= 100) return 4;
  if (days >= 50) return 3;
  if (days >= 14) return 2;
  if (days >= 1) return 1;
  return 0;
}

export function getTraceTierLabel(days: number, lang: Language): string {
  const tier = getTraceTier(days);
  if (lang === 'ar') {
    switch (tier) {
      case 4:
        return 'أثر خالد';
      case 3:
        return 'أثر ساطع';
      case 2:
        return 'أثر راسخ';
      case 1:
        return 'بداية الأثر';
      default:
        return 'أثر خامد';
    }
  }
  switch (tier) {
    case 4:
      return 'Eternal Trace';
    case 3:
      return 'Radiant Trace';
    case 2:
      return 'Steady Trace';
    case 1:
      return 'First Trace';
    default:
      return 'Unlit Trace';
  }
}

interface TraceSealProps {
  days: number;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_PX: Record<NonNullable<TraceSealProps['size']>, number> = {
  xs: 15,
  sm: 19,
  md: 24,
  lg: 34,
  xl: 46,
};

/**
 * Sijill Trace Emblem ("الأثَر | Trace"):
 * Uses the exact same gothic S monogram as the site logo with zero glow,
 * zero shimmer, and zero heavy GPU animation for crisp 60fps calm elegance.
 */
export const TraceSeal: React.FC<TraceSealProps> = ({
  days,
  size = 'sm',
  className = '',
}) => {
  const px = SIZE_PX[size];
  const inactive = days <= 0;

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center align-middle select-none ${
        inactive ? 'opacity-35 grayscale' : 'opacity-95'
      } ${className}`}
      aria-hidden="true"
    >
      <MonogramS size={px} />
    </span>
  );
};

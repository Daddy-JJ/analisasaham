'use client';

import React from 'react';
import type { LucideIcon } from 'lucide-react';

export type IconTileTone = 'mint' | 'sky' | 'amber' | 'lavender' | 'rose' | 'neutral';

interface IconTileProps {
  icon: LucideIcon;
  tone?: IconTileTone;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

const TONE_CLASSES: Record<IconTileTone, string> = {
  mint: 'bg-mint text-mint-ink border-ink',
  sky: 'bg-[#9ee0f6] text-[#051a24] border-ink',
  amber: 'bg-[#f6d95e] text-[#1f1502] border-ink',
  lavender: 'bg-[#c5baf8] text-[#140e29] border-ink',
  rose: 'bg-[#f6b4c0] text-[#28070e] border-ink',
  neutral: 'bg-terminal-850 text-terminal-200 border-terminal-700',
};

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md', { box: string; icon: string }> = {
  xs: { box: 'w-6 h-6 rounded-md', icon: 'w-3.5 h-3.5' },
  sm: { box: 'w-7 h-7 rounded-lg', icon: 'w-3.5 h-3.5' },
  md: { box: 'w-8 h-8 rounded-lg', icon: 'w-4 h-4' },
};

/**
 * Tactile squircle icon tile wrapping Lucide bold-stroke icons with strict ink borders.
 */
export default function IconTile({
  icon: Icon,
  tone = 'neutral',
  size = 'sm',
  className = '',
}: IconTileProps) {
  const sizeSpec = SIZE_CLASSES[size];

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 border-[1.5px] shadow-tactile-xs ${sizeSpec.box} ${TONE_CLASSES[tone]} ${className}`}
      aria-hidden="true"
    >
      <Icon className={sizeSpec.icon} strokeWidth={2.3} />
    </span>
  );
}

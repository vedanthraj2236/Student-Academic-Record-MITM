import { useState } from 'react';
import { getAvatarTone, getInitials } from '../lib/utils.ts';

interface AvatarProps {
  name: string;
  photoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

export function Avatar({ name, photoUrl, size = 'md', className = '' }: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(photoUrl && !imgFailed);

  if (showImage) {
    return (
      <img
        src={photoUrl!}
        alt={`${name} portrait`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${SIZE_MAP[size]} rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-700 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={`${name} initials`}
      className={`${SIZE_MAP[size]} ${getAvatarTone(name)} rounded-lg font-medium shrink-0 inline-flex items-center justify-center select-none ${className}`}
    >
      {getInitials(name)}
    </div>
  );
}

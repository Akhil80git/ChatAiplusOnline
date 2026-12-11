import { useState } from 'react';
import { User } from 'lucide-react';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-14 w-14 text-base',
};

export function Avatar({ src, name, size = 'md', className = '' }: AvatarProps) {
  const [hasError, setHasError] = useState(false);

  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  if (!src || hasError) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} ${className} flex shrink-0 items-center justify-center rounded-full bg-teal-700/12 font-display font-semibold text-teal-800 dark:bg-teal-400/15 dark:text-teal-200`}
        aria-label={name}
      >
        {initials || <User className="h-4 w-4" />}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`${SIZE_CLASSES[size]} ${className} shrink-0 rounded-full object-cover border border-slate-200/80 dark:border-slate-700/80`}
    />
  );
}

import { cn } from '../lib/utils';

interface LogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'full' | 'icon';
}

export function Logo({ className, size = 'md', variant = 'full' }: LogoProps) {
  const sizeClasses = {
    sm: 'h-6',
    md: 'h-8',
    lg: 'h-10',
  };

  if (variant === 'icon') {
    // Icon-only version (hexagon with X)
    return (
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn(sizeClasses[size], 'w-auto', className)}
      >
        {/* Hexagon background */}
        <path
          d="M20 2L35 11V29L20 38L5 29V11L20 2Z"
          className="fill-primary"
        />
        {/* X symbol */}
        <path
          d="M14 14L26 26M26 14L14 26"
          className="stroke-primary-foreground"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // Full logo with text
  return (
    <div className={cn('flex items-center gap-2', className)}>
      {/* Icon */}
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn(sizeClasses[size], 'w-auto')}
      >
        {/* Hexagon background */}
        <path
          d="M20 2L35 11V29L20 38L5 29V11L20 2Z"
          className="fill-primary"
        />
        {/* X symbol */}
        <path
          d="M14 14L26 26M26 14L14 26"
          className="stroke-primary-foreground"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
      {/* Text */}
      <span
        className={cn(
          'font-bold tracking-tight text-primary',
          size === 'sm' && 'text-base',
          size === 'md' && 'text-lg',
          size === 'lg' && 'text-xl'
        )}
      >
        XAHEEN
      </span>
    </div>
  );
}

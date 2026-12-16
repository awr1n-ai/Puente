import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline' | 'glass';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const variants: Record<Variant, string> = {
  primary:
    'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-glow border border-blue-500/30 hover:shadow-[0_0_28px_rgba(37,99,235,0.6)]',
  secondary:
    'glass hover:bg-white/[0.1] text-white hover:border-white/[0.2]',
  glass:
    'glass-md hover:bg-white/[0.1] text-white hover:border-white/[0.2] shadow-inner-glow',
  ghost:
    'bg-transparent hover:bg-white/[0.06] text-slate-300 hover:text-white border border-transparent hover:border-white/[0.1]',
  danger:
    'glass text-red-400 border-red-500/30 hover:bg-red-500/[0.15] hover:border-red-500/40',
  outline:
    'bg-transparent hover:bg-white/[0.06] text-white border border-white/[0.15] hover:border-white/[0.3]',
};

const sizes: Record<Size, string> = {
  sm: 'px-3 py-1.5 text-sm h-8 rounded-lg',
  md: 'px-4 py-2 text-sm h-10 rounded-xl',
  lg: 'px-6 py-3 text-base h-12 rounded-xl',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  leftIcon,
  rightIcon,
  children,
  className,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      className={twMerge(
        clsx(
          'inline-flex items-center justify-center gap-2 font-medium',
          'transition-all duration-150 cursor-pointer',
          'disabled:opacity-40 disabled:cursor-not-allowed',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50',
          variants[variant],
          sizes[size],
          className
        )
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : (
        leftIcon
      )}
      {children}
      {!loading && rightIcon}
    </button>
  );
}

import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

type BadgeVariant =
  | 'active'
  | 'pending'
  | 'completed'
  | 'expired'
  | 'error'
  | 'info'
  | 'free'
  | 'locked'
  | 'approval';

const styles: Record<BadgeVariant, string> = {
  active: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20',
  pending: 'bg-amber-500/15 text-amber-400 border-amber-500/20',
  completed: 'bg-blue-500/15 text-blue-400 border-blue-500/20',
  expired: 'bg-slate-500/15 text-slate-400 border-slate-500/20',
  error: 'bg-red-500/15 text-red-400 border-red-500/20',
  info: 'bg-blue-500/10 text-blue-300 border-blue-500/20',
  free: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20',
  locked: 'bg-orange-500/15 text-orange-400 border-orange-500/20',
  approval: 'bg-purple-500/15 text-purple-400 border-purple-500/20',
};

interface BadgeProps {
  variant?: BadgeVariant;
  children: React.ReactNode;
  className?: string;
  dot?: boolean;
}

export function Badge({ variant = 'info', children, className, dot }: BadgeProps) {
  return (
    <span
      className={twMerge(
        clsx(
          'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border',
          styles[variant],
          className
        )
      )}
    >
      {dot && (
        <span className={clsx('h-1.5 w-1.5 rounded-full bg-current opacity-80')} />
      )}
      {children}
    </span>
  );
}

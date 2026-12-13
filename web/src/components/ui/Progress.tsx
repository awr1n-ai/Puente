import { twMerge } from 'tailwind-merge';

interface ProgressProps {
  value: number;
  max?: number;
  className?: string;
  color?: 'blue' | 'emerald' | 'amber' | 'red';
  showLabel?: boolean;
  size?: 'sm' | 'md';
}

const colors = {
  blue: 'bg-blue-500',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  red: 'bg-red-500',
};

const sizes = {
  sm: 'h-1.5',
  md: 'h-2.5',
};

export function Progress({
  value,
  max = 100,
  className,
  color = 'blue',
  showLabel,
  size = 'md',
}: ProgressProps) {
  const pct = max === 0 ? 0 : Math.min(100, Math.round((value / max) * 100));

  return (
    <div className={twMerge('w-full', className)}>
      <div className={twMerge('w-full rounded-full bg-white/[0.06] overflow-hidden', sizes[size])}>
        <div
          className={twMerge('h-full rounded-full transition-all duration-500', colors[color])}
          style={{ width: `${pct}%` }}
        />
      </div>
      {showLabel && (
        <p className="mt-1 text-xs text-slate-500 text-right">{pct}%</p>
      )}
    </div>
  );
}

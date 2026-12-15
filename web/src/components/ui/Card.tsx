import React from 'react';
import { twMerge } from 'tailwind-merge';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  hover?: boolean;
  onClick?: () => void;
  as?: React.ElementType;
}

export function Card({ children, className, hover, onClick, as: Tag = 'div' }: CardProps) {
  return (
    <Tag
      className={twMerge(
        'rounded-2xl border border-white/[0.07] bg-surface-1 shadow-card',
        hover && 'transition-all duration-200 hover:border-white/[0.12] hover:shadow-card-hover hover:bg-surface-2',
        onClick && 'cursor-pointer',
        className
      )}
      onClick={onClick}
    >
      {children}
    </Tag>
  );
}

export function CardHeader({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={twMerge('px-6 py-5 border-b border-white/[0.06]', className)}>
      {children}
    </div>
  );
}

export function CardBody({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={twMerge('p-6', className)}>{children}</div>;
}

export function CardFooter({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={twMerge('px-6 py-4 border-t border-white/[0.06]', className)}>
      {children}
    </div>
  );
}

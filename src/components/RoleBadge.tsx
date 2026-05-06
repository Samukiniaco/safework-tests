import React from 'react';
import { Shield, ShieldCheck } from 'lucide-react';
import { useUserRoles } from '@/hooks/useUserRole';
import { cn } from '@/lib/utils';

interface RoleBadgeProps {
  userId: string;
  size?: 'sm' | 'md';
  className?: string;
}

const RoleBadge: React.FC<RoleBadgeProps> = ({ userId, size = 'sm', className }) => {
  const { isAdmin, isModerator } = useUserRoles(userId);
  if (!isAdmin && !isModerator) return null;
  const Icon = isAdmin ? ShieldCheck : Shield;
  const label = isAdmin ? 'ADM' : 'MOD';
  const colorClass = isAdmin
    ? 'bg-primary/10 text-primary border-primary/30'
    : 'bg-accent/10 text-accent border-accent/30';
  const sizeClass = size === 'sm' ? 'text-[10px] px-1.5 py-0 gap-0.5' : 'text-xs px-2 py-0.5 gap-1';
  const iconClass = size === 'sm' ? 'w-2.5 h-2.5' : 'w-3 h-3';
  return (
    <span className={cn('inline-flex items-center rounded-full border font-semibold leading-none', colorClass, sizeClass, className)}>
      <Icon className={iconClass} />
      {label}
    </span>
  );
};

export default RoleBadge;

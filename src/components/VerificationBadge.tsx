import React from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  Clock,
  MailCheck,
  ShieldCheck,
} from 'lucide-react';
import type { AccountTrustProfile } from '../lib/verificationService';

interface VerificationBadgeProps {
  profile: AccountTrustProfile;
  compact?: boolean;
  showUnverifiedEmail?: boolean;
}

export const VerificationBadge: React.FC<VerificationBadgeProps> = ({
  profile,
  compact = false,
  showUnverifiedEmail = true,
}) => {
  const { effectiveLevel, verificationStatus, label, shortLabel } = profile;

  if (effectiveLevel === 'unverified-email' && !showUnverifiedEmail && verificationStatus !== 'pending') {
    return null;
  }

  let Icon = MailCheck;
  let styleClass =
    'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623] text-slate-700 dark:text-slate-300';

  if (effectiveLevel === 'verified-official') {
    Icon = BadgeCheck;
    styleClass =
      'border-blue-300 dark:border-blue-800 bg-blue-50/90 dark:bg-blue-950/45 text-blue-800 dark:text-blue-300';
  } else if (effectiveLevel === 'staff') {
    Icon = ShieldCheck;
    styleClass =
      'border-indigo-300 dark:border-indigo-800 bg-indigo-50/90 dark:bg-indigo-950/45 text-indigo-800 dark:text-indigo-300';
  } else if (effectiveLevel === 'verified-trusted') {
    Icon = BadgeCheck;
    styleClass =
      'border-emerald-300 dark:border-emerald-800 bg-emerald-50/90 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300';
  } else if (effectiveLevel === 'autoconfirmed') {
    Icon = CheckCircle2;
    styleClass =
      'border-teal-300 dark:border-teal-800 bg-teal-50/80 dark:bg-teal-950/35 text-teal-800 dark:text-teal-300';
  } else if (effectiveLevel === 'unverified-email') {
    Icon = AlertTriangle;
    styleClass =
      'border-amber-300 dark:border-amber-800 bg-amber-50/90 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300';
  }

  const text = compact ? shortLabel : label;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium rounded-md border whitespace-nowrap shrink-0 ${styleClass}`}
      title={`${label}${verificationStatus === 'pending' ? ' (Verification request pending)' : ''}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{text}</span>
      {verificationStatus === 'pending' && effectiveLevel !== 'verified-official' && (
        <Clock className="w-3 h-3 shrink-0 opacity-80" aria-label="Pending review" />
      )}
    </span>
  );
};

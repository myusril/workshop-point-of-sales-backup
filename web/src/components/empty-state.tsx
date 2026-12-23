import { cn } from "@/lib/utils";

export function EmptyIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 88"
      fill="none"
      className={cn("h-20 w-auto", className)}
      aria-hidden="true"
      focusable="false"
    >
      <rect x="20" y="16" width="80" height="56" rx="10" fill="var(--accent-soft)" />
      <rect x="32" y="30" width="56" height="5" rx="2.5" fill="var(--accent)" opacity="0.35" />
      <rect x="32" y="42" width="38" height="5" rx="2.5" fill="var(--accent)" opacity="0.25" />
      <rect x="32" y="54" width="46" height="5" rx="2.5" fill="var(--accent)" opacity="0.15" />
      <circle cx="92" cy="60" r="14" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2" />
      <path d="M86 60h12M92 54v12" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({ title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-4 py-10 text-center", className)}>
      <EmptyIllustration />
      <p className="mt-3 text-[14px] font-medium">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-[12.5px] text-[var(--text-muted)]">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={cn("h-7 w-7", className)}
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M16 2.8 27.6 9.4v13.2L16 29.2 4.4 22.6V9.4L16 2.8Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M18.9 11.1a3.4 3.4 0 0 0-4.6 4.3l-4.9 4.9a1.3 1.3 0 0 0 1.8 1.8l4.9-4.9a3.4 3.4 0 0 0 4.3-4.6l-2.1 2.1-2.2-.5-.5-2.2 2.1-2.1Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-[var(--text)]", className)}>
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center bg-[var(--accent)] text-[var(--accent-contrast)]",
          compact ? "h-8 w-8 rounded-[9px]" : "h-9 w-9 rounded-[11px]",
        )}
      >
        <LogoMark className={compact ? "h-4 w-4" : "h-5 w-5"} />
      </span>
      {!compact ? (
        <span className="text-[19px] font-semibold leading-none tracking-[-0.02em]">AutoPOS</span>
      ) : null}
    </span>
  );
}

import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: "default" | "accent" | "warn";
  className?: string;
}

export function StatCard({ label, value, hint, icon, tone = "default", className }: StatCardProps) {
  return (
    <div
      className={cn(
        "rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-card transition-[border-color,box-shadow,transform] duration-150 hover:border-[var(--border-strong)] hover:shadow-card-hover",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12.5px] font-medium text-[var(--text-muted)]">{label}</p>
        {icon ? (
          <span
            className={cn(
              "inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px]",
              tone === "warn"
                ? "bg-[var(--warn-soft)] text-[var(--warn)]"
                : tone === "accent"
                  ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "bg-[var(--surface-2)] text-[var(--text-muted)]",
            )}
            aria-hidden="true"
          >
            {icon}
          </span>
        ) : null}
      </div>
      <p className="mt-3.5 text-[26px] font-bold leading-[1.2] tracking-[-0.02em] tabular-nums">{value}</p>
      {hint ? (
        <p
          className={cn(
            "mt-1.5 flex items-center gap-1.5 text-[12px] text-[var(--text-muted)]",
            tone === "warn" && "text-[var(--text-muted)]",
          )}
        >
          {(tone === "accent" || tone === "warn") && (
            <span
              className={cn(
                "h-1.5 w-1.5 shrink-0 rounded-full",
                tone === "warn" ? "bg-[var(--warn)]" : "bg-[var(--accent)]",
              )}
              aria-hidden="true"
            />
          )}
          {hint}
        </p>
      ) : null}
    </div>
  );
}

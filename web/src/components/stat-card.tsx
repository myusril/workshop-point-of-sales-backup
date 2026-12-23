import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: "default" | "warn";
  className?: string;
}

export function StatCard({ label, value, hint, icon, tone = "default", className }: StatCardProps) {
  return (
    <div className={cn("rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-card dark:shadow-none", className)}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12.5px] font-medium text-[var(--text-muted)]">{label}</p>
        {icon ? (
          <span
            className={cn(
              "inline-flex h-8 w-8 items-center justify-center rounded-[10px]",
              tone === "warn"
                ? "bg-[var(--warn-soft)] text-[var(--warn)]"
                : "bg-[var(--surface-2)] text-[var(--text-muted)]",
            )}
            aria-hidden="true"
          >
            {icon}
          </span>
        ) : null}
      </div>
      <p className="mt-3 text-[26px] font-bold leading-[1.2] tracking-[-0.02em] tabular-nums">{value}</p>
      {hint ? <p className="mt-1 text-[12px] text-[var(--text-muted)]">{hint}</p> : null}
    </div>
  );
}

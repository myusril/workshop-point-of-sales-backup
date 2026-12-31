import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold leading-[18px]",
  {
    variants: {
      variant: {
        default: "bg-[var(--accent-soft)] text-[var(--accent)]",
        info: "bg-[var(--accent-soft)] text-[var(--accent)]",
        success: "border border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)]",
        warn: "border border-[var(--warn-border)] bg-[var(--warn-soft)] text-[var(--warn)]",
        danger: "border border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)]",
        muted: "bg-[var(--surface-2)] text-[var(--text-muted)]",
        outline: "border border-[var(--border)] text-[var(--text-muted)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  dot?: boolean;
}

export function Badge({ className, variant, dot = false, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

export { badgeVariants };

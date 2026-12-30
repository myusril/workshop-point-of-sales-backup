import { cn } from "@/lib/utils";

export type EmptyIllustrationName = "empty-data" | "empty-cart" | "no-access-error";

const ILLUSTRATION_SRC: Record<EmptyIllustrationName, string> = {
  "empty-data": "/illustrations/empty-data.svg",
  "empty-cart": "/illustrations/empty-cart.svg",
  "no-access-error": "/illustrations/no-access-error.svg",
};

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  illustration?: EmptyIllustrationName;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASS: Record<NonNullable<EmptyStateProps["size"]>, string> = {
  sm: "w-24",
  md: "w-28",
  lg: "w-[120px]",
};

export function EmptyIllustration({
  name = "empty-data",
  className,
}: {
  name?: EmptyIllustrationName;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={ILLUSTRATION_SRC[name]}
      alt=""
      aria-hidden="true"
      width={240}
      height={180}
      className={cn("h-auto w-28 select-none", className)}
    />
  );
}

export function EmptyState({
  title,
  description,
  action,
  illustration = "empty-data",
  size = "md",
  className,
}: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-4 py-10 text-center", className)}>
      <EmptyIllustration name={illustration} className={SIZE_CLASS[size]} />
      <p className="mt-3 text-[14px] font-medium">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-[12.5px] text-[var(--text-muted)]">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

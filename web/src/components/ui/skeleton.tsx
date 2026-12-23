import * as React from "react";
import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-pulse rounded-[10px] bg-[var(--surface-2)]", className)}
      aria-hidden="true"
      {...props}
    />
  );
}

export { Skeleton };

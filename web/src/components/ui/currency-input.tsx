"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { cn, formatCurrencyInput } from "@/lib/utils";

export interface CurrencyInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> {
  value: number | null | undefined;
  onValueChange: (value: number | null) => void;
}

export const CurrencyInput = React.forwardRef<HTMLInputElement, CurrencyInputProps>(
  ({ className, value, onValueChange, placeholder = "0", ...props }, ref) => {
    const display = value === null || value === undefined ? "" : formatCurrencyInput(value);

    return (
      <div className="relative">
        <span
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] font-medium text-[var(--text-muted)]"
          aria-hidden="true"
        >
          Rp
        </span>
        <Input
          ref={ref}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={display}
          placeholder={placeholder}
          onChange={(event) => {
            const digits = event.target.value.replace(/[^\d]/g, "");
            onValueChange(digits ? Number(digits) : null);
          }}
          className={cn("h-9 pl-9 pr-3 text-left text-sm tabular-nums", className)}
          {...props}
        />
      </div>
    );
  },
);
CurrencyInput.displayName = "CurrencyInput";

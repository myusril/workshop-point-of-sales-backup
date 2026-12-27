import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CurrencyInput } from "@/components/ui/currency-input";

function Harness({ onChange }: { onChange?: (value: number | null) => void }) {
  const [value, setValue] = useState<number | null>(null);
  return (
    <CurrencyInput
      aria-label="Nominal"
      value={value}
      onValueChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
}

describe("CurrencyInput", () => {
  it("memformat Rupiah secara live dan mengosongkan nilai menjadi null", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const input = screen.getByLabelText("Nominal");

    fireEvent.change(input, { target: { value: "1234567" } });
    expect(input).toHaveValue("1.234.567");
    expect(onChange).toHaveBeenLastCalledWith(1234567);

    fireEvent.change(input, { target: { value: "" } });
    expect(input).toHaveValue("");
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});

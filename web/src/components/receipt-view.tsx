import type { ReactNode } from "react";
import type { TransactionDetail } from "@/lib/api/types";
import { cn, formatCurrency, formatDateTime, formatNumber } from "@/lib/utils";

const METHOD_LABEL: Record<TransactionDetail["payment_method"], string> = {
  cash: "Tunai",
  qris: "QRIS",
  transfer: "Transfer",
  card: "Kartu",
};

function MetaRow({
  label,
  children,
  valueClassName,
}: {
  label: string;
  children: ReactNode;
  valueClassName?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="shrink-0">{label}</span>
      <span className={cn("min-w-0 break-words text-right", valueClassName)}>{children}</span>
    </div>
  );
}

function AmountRow({
  label,
  value,
  className,
  valueClassName,
}: {
  label: ReactNode;
  value: ReactNode;
  className?: string;
  valueClassName?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-3", className)}>
      <span className="min-w-0 break-words">{label}</span>
      <span className={cn("shrink-0 whitespace-nowrap text-right tabular-nums", valueClassName)}>{value}</span>
    </div>
  );
}

export function Receipt({ transaction }: { transaction: TransactionDetail }) {
  const workshop = transaction.workshop;
  const cashier = transaction.cashier?.name ?? "—";
  const paperSize = workshop.receipt_paper_size === "58mm" ? "58mm" : "80mm";
  const is58 = paperSize === "58mm";
  const vehicle = transaction.vehicle;
  const vehicleSummary = vehicle ? `${vehicle.plate_number} · ${vehicle.brand} ${vehicle.model}` : null;
  const vehicleTwoLine = vehicle ? is58 || (vehicleSummary?.length ?? 0) > 26 : false;

  return (
    <div
      data-testid="receipt-paper"
      data-paper-size={paperSize}
      className={cn(
        "receipt-print mx-auto rounded-[10px] border border-dashed border-[var(--border-strong)] bg-[var(--surface-2)] font-mono leading-relaxed text-[var(--text)]",
        is58
          ? "receipt-print--58 w-full max-w-[58mm] px-[5mm] py-3 text-[9.5px]"
          : "receipt-print--80 w-full max-w-[80mm] px-[4mm] py-4 text-[11.5px]",
      )}
    >
      <div className="text-center">
        <p className={cn("break-words font-semibold uppercase", is58 ? "text-[11px]" : "text-[13px]")}>
          {workshop.workshop_name}
        </p>
        <p className="break-words">{workshop.workshop_address}</p>
        <p className="break-words">Telp. {workshop.workshop_phone}</p>
        {workshop.receipt_header ? <p className="mt-1 break-words">{workshop.receipt_header}</p> : null}
      </div>

      <div className="my-3 border-t border-dashed border-[var(--border-strong)]" />

      <div className="space-y-0.5">
        <MetaRow label="No. Nota" valueClassName="font-semibold">
          {transaction.invoice_number}
        </MetaRow>
        <MetaRow label="Waktu">{formatDateTime(transaction.transacted_at)}</MetaRow>
        <MetaRow label="Kasir">{cashier}</MetaRow>
        <MetaRow label="Pelanggan">{transaction.customer?.name ?? "Tanpa Pelanggan"}</MetaRow>
        <MetaRow label="Kendaraan">
          {vehicle ? (
            vehicleTwoLine ? (
              <>
                <span className="block font-semibold">{vehicle.plate_number}</span>
                <span className="block break-words">
                  {vehicle.brand} {vehicle.model}
                </span>
              </>
            ) : (
              vehicleSummary
            )
          ) : (
            "Tanpa Kendaraan"
          )}
        </MetaRow>
        {transaction.odometer_km !== null ? (
          <MetaRow label="KM Servis">
            <span className="tabular-nums">{formatNumber(transaction.odometer_km)} km</span>
          </MetaRow>
        ) : null}
      </div>

      <div className="my-3 border-t border-dashed border-[var(--border-strong)]" />

      <ul className="space-y-2">
        {transaction.items.map((item, index) => (
          <li key={`${transaction.id}-receipt-${index}`}>
            <p className="break-words font-medium">{item.item_name}</p>
            <div className="flex items-start justify-between gap-2">
              <span
                className={cn(
                  "min-w-0 flex-1 break-words opacity-80",
                  is58 ? "text-[8.5px]" : "text-[10.5px]",
                )}
              >
                {item.quantity} {item.item_unit} × {formatCurrency(item.unit_price)}
              </span>
              <span className="shrink-0 whitespace-nowrap text-right tabular-nums">
                {formatCurrency(item.line_total)}
              </span>
            </div>
          </li>
        ))}
      </ul>

      <div className="my-3 border-t border-dashed border-[var(--border-strong)]" />

      <div className="space-y-0.5">
        <AmountRow label="Subtotal" value={formatCurrency(transaction.subtotal)} />
        {transaction.discount_amount > 0 ? (
          <AmountRow label="Diskon" value={`−${formatCurrency(transaction.discount_amount)}`} />
        ) : null}
        {transaction.tax_amount > 0 ? (
          <AmountRow label="Pajak" value={formatCurrency(transaction.tax_amount)} />
        ) : null}
        <AmountRow
          label="Total"
          value={formatCurrency(transaction.total_amount)}
          className="mt-1"
          valueClassName={cn("font-semibold", is58 ? "text-[11.5px]" : "text-[13px]")}
        />
        {transaction.payment_method === "cash" && transaction.rounding_adjustment !== 0 ? (
          <>
            <AmountRow
              label="Pembulatan Tunai"
              value={`${transaction.rounding_adjustment > 0 ? "+" : "−"}${formatCurrency(
                Math.abs(transaction.rounding_adjustment),
              )}`}
            />
            <AmountRow
              label="Total Bayar"
              value={formatCurrency(transaction.total_amount + transaction.rounding_adjustment)}
              valueClassName={cn("font-semibold", is58 ? "text-[11.5px]" : "text-[13px]")}
            />
          </>
        ) : null}
        <AmountRow label="Metode" value={METHOD_LABEL[transaction.payment_method]} />
        <AmountRow label="Dibayar" value={formatCurrency(transaction.paid_amount)} />
        {transaction.payment_method === "cash" ? (
          <AmountRow label="Kembalian" value={formatCurrency(transaction.change_amount)} />
        ) : null}
      </div>

      {transaction.notes ? (
        <>
          <div className="my-3 border-t border-dashed border-[var(--border-strong)]" />
          <p className="break-words">
            <span className="font-semibold">Catatan:</span> {transaction.notes}
          </p>
        </>
      ) : null}

      {transaction.status === "voided" ? (
        <>
          <div className="my-3 border-t border-dashed border-[var(--border-strong)]" />
          <p className="text-center font-semibold uppercase">Transaksi Dibatalkan</p>
          {transaction.void_reason ? <p className="break-words text-center">{transaction.void_reason}</p> : null}
        </>
      ) : null}

      <div className="my-3 border-t border-dashed border-[var(--border-strong)]" />
      <p className="break-words text-center">{workshop.receipt_footer || "Terima kasih."}</p>
    </div>
  );
}

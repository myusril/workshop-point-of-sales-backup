import type { TransactionDetail } from "@/lib/api/types";
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/utils";

const METHOD_LABEL: Record<TransactionDetail["payment_method"], string> = {
  cash: "Tunai",
  qris: "QRIS",
  transfer: "Transfer",
  card: "Kartu",
};

export function Receipt({ transaction }: { transaction: TransactionDetail }) {
  const workshop = transaction.workshop;
  const cashier = transaction.cashier?.name ?? "—";
  return (
    <div className="receipt-print mx-auto max-w-[360px] rounded-[10px] border border-dashed border-[var(--border-strong)] bg-[var(--surface-2)] p-4 font-mono text-[11.5px] leading-relaxed text-[var(--text)]">
      <div className="text-center">
        <p className="text-[13px] font-semibold uppercase">{workshop.workshop_name}</p>
        <p>{workshop.workshop_address}</p>
        <p>Telp. {workshop.workshop_phone}</p>
        {workshop.receipt_header ? <p className="mt-1">{workshop.receipt_header}</p> : null}
      </div>

      <div className="my-3 border-t border-dashed border-[var(--border-strong)]" />

      <div className="flex justify-between gap-2">
        <span>No. Nota</span>
        <span className="font-semibold">{transaction.invoice_number}</span>
      </div>
      <div className="flex justify-between gap-2">
        <span>Waktu</span>
        <span>{formatDateTime(transaction.transacted_at)}</span>
      </div>
      <div className="flex justify-between gap-2">
        <span>Kasir</span>
        <span>{cashier}</span>
      </div>
      <div className="flex justify-between gap-2">
        <span>Pelanggan</span>
        <span>{transaction.customer?.name ?? "Tanpa Pelanggan"}</span>
      </div>
      <div className="flex justify-between gap-2">
        <span>Kendaraan</span>
        <span>
          {transaction.vehicle
            ? `${transaction.vehicle.plate_number} · ${transaction.vehicle.brand} ${transaction.vehicle.model}`
            : "—"}
        </span>
      </div>
      {transaction.odometer_km !== null ? (
        <div className="flex justify-between gap-2">
          <span>KM Servis</span>
          <span>{formatNumber(transaction.odometer_km)} km</span>
        </div>
      ) : null}

      <div className="my-3 border-t border-dashed border-[var(--border-strong)]" />

      <ul className="space-y-1.5">
        {transaction.items.map((item, index) => (
          <li key={`${transaction.id}-receipt-${index}`}>
            <div className="flex justify-between gap-2">
              <span>{item.item_name}</span>
              <span>{formatCurrency(item.line_total)}</span>
            </div>
            <p className="text-[10.5px] opacity-80">
              {item.quantity} {item.item_unit} × {formatCurrency(item.unit_price)}
            </p>
          </li>
        ))}
      </ul>

      <div className="my-3 border-t border-dashed border-[var(--border-strong)]" />

      <div className="flex justify-between gap-2">
        <span>Subtotal</span>
        <span>{formatCurrency(transaction.subtotal)}</span>
      </div>
      {transaction.discount_amount > 0 ? (
        <div className="flex justify-between gap-2">
          <span>Diskon</span>
          <span>−{formatCurrency(transaction.discount_amount)}</span>
        </div>
      ) : null}
      {transaction.tax_amount > 0 ? (
        <div className="flex justify-between gap-2">
          <span>Pajak</span>
          <span>{formatCurrency(transaction.tax_amount)}</span>
        </div>
      ) : null}
      <div className="mt-1 flex justify-between gap-2 text-[13px] font-semibold">
        <span>Total</span>
        <span>{formatCurrency(transaction.total_amount)}</span>
      </div>
      {transaction.payment_method === "cash" && transaction.rounding_adjustment !== 0 ? (
        <>
          <div className="flex justify-between gap-2">
            <span>Pembulatan Tunai</span>
            <span>
              {transaction.rounding_adjustment > 0 ? "+" : "−"}
              {formatCurrency(Math.abs(transaction.rounding_adjustment))}
            </span>
          </div>
          <div className="flex justify-between gap-2 text-[13px] font-semibold">
            <span>Total Bayar</span>
            <span>{formatCurrency(transaction.total_amount + transaction.rounding_adjustment)}</span>
          </div>
        </>
      ) : null}
      <div className="flex justify-between gap-2">
        <span>Metode</span>
        <span>{METHOD_LABEL[transaction.payment_method]}</span>
      </div>
      <div className="flex justify-between gap-2">
        <span>Dibayar</span>
        <span>{formatCurrency(transaction.paid_amount)}</span>
      </div>
      {transaction.payment_method === "cash" ? (
        <div className="flex justify-between gap-2">
          <span>Kembalian</span>
          <span>{formatCurrency(transaction.change_amount)}</span>
        </div>
      ) : null}

      {transaction.notes ? (
        <>
          <div className="my-3 border-t border-dashed border-[var(--border-strong)]" />
          <p>
            <span className="font-semibold">Catatan:</span> {transaction.notes}
          </p>
        </>
      ) : null}

      {transaction.status === "voided" ? (
        <>
          <div className="my-3 border-t border-dashed border-[var(--border-strong)]" />
          <p className="text-center font-semibold uppercase">Transaksi Dibatalkan</p>
          {transaction.void_reason ? <p className="text-center">{transaction.void_reason}</p> : null}
        </>
      ) : null}

      <div className="my-3 border-t border-dashed border-[var(--border-strong)]" />
      <p className="text-center">{workshop.receipt_footer || "Terima kasih."}</p>
    </div>
  );
}

"use client";

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCurrency, formatDate, formatNumber } from "@/lib/utils";

interface SalesTrendChartProps {
  data: Array<{ date: string; transactions: number; revenue: number }>;
  highlightDate?: string;
}

export function SalesTrendChart({ data, highlightDate }: SalesTrendChartProps) {
  return (
    <div className="h-[240px] w-full" aria-label="Grafik tren penjualan harian" role="img">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--text-muted)", fontSize: 11 }}
            tickFormatter={(value: string) => formatDate(`${value}T12:00:00+07:00`).replace(/ \d{4}$/, "")}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={64}
            tick={{ fill: "var(--text-muted)", fontSize: 11 }}
            tickFormatter={(value: number) => (value >= 1_000_000 ? `${value / 1_000_000}jt` : `${Math.round(value / 1000)}rb`)}
          />
          <Tooltip
            cursor={{ fill: "var(--surface-2)" }}
            contentStyle={{
              background: "var(--surface)",
              border: "1px solid var(--border)",
              borderRadius: 10,
              fontSize: 12,
              color: "var(--text)",
            }}
            labelFormatter={(label) => formatDate(`${String(label)}T12:00:00+07:00`)}
            formatter={(value) => [formatCurrency(Number(value)), "Penjualan"]}
          />
          <Bar dataKey="revenue" radius={[4, 4, 0, 0]} maxBarSize={48}>
            {data.map((entry) => (
              <Cell
                key={entry.date}
                fill={entry.date === highlightDate ? "var(--accent)" : "var(--border-strong)"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <p className="mt-2 text-[12px] text-[var(--text-muted)]">
        Total {formatNumber(data.reduce((sum, row) => sum + row.transactions, 0))} transaksi pada periode ini.
      </p>
    </div>
  );
}

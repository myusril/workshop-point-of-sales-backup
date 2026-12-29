import type { CatalogItemType } from "./format";

export interface CartLine {
  catalog_item_id: string;
  name: string;
  type: CatalogItemType;
  unit: string;
  unit_price: number;
  quantity: number;
  stock_qty?: number | null;
}

export function addToCart(lines: CartLine[], item: CartLine): CartLine[] {
  const existing = lines.find((line) => line.catalog_item_id === item.catalog_item_id);
  if (existing) {
    const nextQty = clampQuantity(existing.quantity + item.quantity, existing.type === "part" ? existing.stock_qty ?? 99 : 99);
    if (nextQty === existing.quantity) return lines;
    return lines.map((line) =>
      line.catalog_item_id === item.catalog_item_id ? { ...line, quantity: nextQty } : line,
    );
  }
  const max = item.type === "part" ? Math.min(item.stock_qty ?? 99, 99) : 99;
  if (max <= 0) return lines;
  return [...lines, { ...item, quantity: clampQuantity(item.quantity, max) }];
}

export function clampQuantity(quantity: number, max = 99): number {
  if (!Number.isFinite(quantity)) return 1;
  return Math.max(1, Math.min(Math.floor(quantity), Math.max(1, max)));
}

export function setLineQuantity(lines: CartLine[], catalogItemId: string, quantity: number): CartLine[] {
  return lines.map((line) => {
    if (line.catalog_item_id !== catalogItemId) return line;
    const max = line.type === "part" ? Math.min(line.stock_qty ?? 99, 99) : 99;
    return { ...line, quantity: clampQuantity(quantity, max) };
  });
}

export function removeLine(lines: CartLine[], catalogItemId: string): CartLine[] {
  return lines.filter((line) => line.catalog_item_id !== catalogItemId);
}

export function cartItemCount(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.quantity, 0);
}

export function cartSubtotal(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.unit_price * line.quantity, 0);
}

export function clampDiscount(discount: number, subtotal: number): number {
  if (!Number.isFinite(discount) || discount < 0) return 0;
  return Math.min(Math.floor(discount), Math.max(0, subtotal));
}

export function cartTax(lines: CartLine[], discount: number, taxRatePercent = 0): number {
  if (!Number.isFinite(taxRatePercent) || taxRatePercent <= 0) return 0;
  const subtotal = cartSubtotal(lines);
  const taxable = Math.max(0, subtotal - clampDiscount(discount, subtotal));
  return Math.round((taxable * taxRatePercent) / 100);
}

export function cartTotal(lines: CartLine[], discount: number, taxRatePercent = 0): number {
  const subtotal = cartSubtotal(lines);
  const base = Math.max(0, subtotal - clampDiscount(discount, subtotal));
  return base + cartTax(lines, discount, taxRatePercent);
}

export function quantityInCart(lines: CartLine[], catalogItemId: string): number {
  return lines.find((line) => line.catalog_item_id === catalogItemId)?.quantity ?? 0;
}

export function isStockAvailable(item: { type: CatalogItemType; stock_qty: number | null }): boolean {
  if (item.type === "service") return true;
  return (item.stock_qty ?? 0) > 0;
}

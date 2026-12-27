import { describe, expect, it } from "vitest";
import type { CatalogItem } from "@/lib/api/types";
import {
  addCartLine,
  cartItemCount,
  cartSubtotal,
  clampDiscount,
  isStockAvailable,
  quantityInCart,
  removeCartLine,
  setCartQuantity,
} from "@/lib/pos-cart";

const service: CatalogItem = {
  id: "svc-oli",
  category_id: "cat-servis-rutin",
  category_name: "Servis Rutin",
  sku: "JSA-OLI",
  name: "Ganti Oli Mesin",
  type: "service",
  unit: "jasa",
  sell_price: 75000,
  cost_price: null,
  stock_qty: null,
  min_stock: null,
  is_low_stock: false,
  is_active: true,
};

const part: CatalogItem = {
  ...service,
  id: "part-oli",
  sku: "OLI-1L",
  name: "Oli Mesin 10W-40 1L",
  type: "part",
  unit: "liter",
  sell_price: 65000,
  cost_price: 45000,
  stock_qty: 2,
  min_stock: 1,
};

describe("pos-cart", () => {
  it("menambah, menambah qty, dan menghitung subtotal", () => {
    let lines = addCartLine([], service);
    lines = addCartLine(lines, part);
    lines = addCartLine(lines, part);
    expect(quantityInCart(lines, "part-oli")).toBe(2);
    expect(cartItemCount(lines)).toBe(3);
    expect(cartSubtotal(lines)).toBe(75000 + 65000 * 2);
  });

  it("membatasi qty sparepart sesuai stok dan menghapus baris", () => {
    let lines = addCartLine([], part);
    lines = setCartQuantity(lines, "part-oli", 99);
    expect(quantityInCart(lines, "part-oli")).toBe(2);
    lines = setCartQuantity(lines, "part-oli", 0);
    expect(quantityInCart(lines, "part-oli")).toBe(1);
    lines = removeCartLine(lines, "part-oli");
    expect(lines).toHaveLength(0);
  });

  it("menandai stok habis dan membatasi diskon", () => {
    expect(isStockAvailable({ type: "part", stock_qty: 0 })).toBe(false);
    expect(isStockAvailable({ type: "part", stock_qty: 1 })).toBe(true);
    expect(isStockAvailable({ type: "service", stock_qty: null })).toBe(true);
    expect(clampDiscount(120000, 100000)).toBe(100000);
    expect(clampDiscount(-5, 100000)).toBe(0);
  });
});

import {
  addToCart,
  cartItemCount,
  cartSubtotal,
  cartTax,
  cartTotal,
  clampDiscount,
  isStockAvailable,
  quantityInCart,
  removeLine,
  setLineQuantity,
  type CartLine,
} from "../lib/cart";

const service: CartLine = {
  catalog_item_id: "svc-oli",
  name: "Ganti Oli Mesin",
  type: "service",
  unit: "jasa",
  unit_price: 75000,
  quantity: 1,
  stock_qty: null,
};

const part: CartLine = {
  catalog_item_id: "part-kampas",
  name: "Kampas Rem Depan",
  type: "part",
  unit: "pcs",
  unit_price: 145000,
  quantity: 1,
  stock_qty: 2,
};

describe("cart helper", () => {
  it("menambah item dan menaikkan qty item yang sama", () => {
    let lines = addToCart([], service);
    lines = addToCart(lines, service);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.quantity).toBe(2);
    expect(cartItemCount(lines)).toBe(2);
    expect(cartSubtotal(lines)).toBe(150000);
  });

  it("membatasi qty sparepart sesuai stok", () => {
    let lines = addToCart([], part);
    lines = addToCart(lines, part);
    lines = addToCart(lines, part);
    expect(quantityInCart(lines, "part-kampas")).toBe(2);
    expect(setLineQuantity(lines, "part-kampas", 10)[0]?.quantity).toBe(2);
    expect(setLineQuantity(lines, "part-kampas", 0)[0]?.quantity).toBe(1);
  });

  it("menolak sparepart dengan stok habis", () => {
    expect(isStockAvailable({ type: "part", stock_qty: 0 })).toBe(false);
    expect(isStockAvailable({ type: "service", stock_qty: null })).toBe(true);
    const lines = addToCart([], { ...part, stock_qty: 0 });
    expect(lines).toHaveLength(0);
  });

  it("menghapus baris dan menghitung total setelah diskon", () => {
    const lines = addToCart(addToCart([], service), part);
    expect(cartSubtotal(lines)).toBe(220000);
    expect(clampDiscount(15000, 220000)).toBe(15000);
    expect(clampDiscount(999999, 220000)).toBe(220000);
    expect(clampDiscount(-5, 220000)).toBe(0);
    expect(cartTax(lines, 15000, 10)).toBe(20500);
    expect(cartTotal(lines, 15000)).toBe(205000);
    expect(cartTotal(lines, 15000, 10)).toBe(225500);
    expect(cartTax(lines, 15000, 0)).toBe(0);
    expect(removeLine(lines, "svc-oli")).toHaveLength(1);
  });
});

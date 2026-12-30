import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { RowActionsMenu, type RowActionEntry } from "@/components/row-actions-menu";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: { href: string; children: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

async function openMenu() {
  const trigger = screen.getByRole("button", { name: "Buka menu aksi" });
  fireEvent.keyDown(trigger, { key: "ArrowDown" });
  return screen.findByRole("menu");
}

describe("RowActionsMenu", () => {
  it("tidak merender dropdown kosong", () => {
    const { container } = render(<RowActionsMenu actions={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("merender menu dengan item, tautan, pemisah, danger, disabled, dan aksi terpanggil", async () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    const actions: RowActionEntry[] = [
      { label: "Edit", icon: <Pencil />, onSelect: onEdit },
      { label: "Hak Akses", href: "/roles/1" },
      { type: "separator" },
      { label: "Hapus", icon: <Trash2 />, destructive: true, onSelect: onDelete },
      { label: "Terkunci", disabled: true, title: "Tidak tersedia" },
    ];
    render(<RowActionsMenu actions={actions} />);

    const trigger = screen.getByRole("button", { name: "Buka menu aksi" });
    expect(trigger).toHaveAttribute("aria-label", "Buka menu aksi");
    expect(trigger).toHaveClass("h-8", "w-8");

    const menu = await openMenu();
    expect(within(menu).getByRole("separator")).toBeInTheDocument();

    const editItem = within(menu).getByRole("menuitem", { name: "Edit" });
    fireEvent.click(editItem);
    expect(onEdit).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    const reopened = await screen.findByRole("menu");
    const link = within(reopened).getByRole("menuitem", { name: "Hak Akses" });
    expect(link).toHaveAttribute("href", "/roles/1");

    const deleteItem = within(reopened).getByRole("menuitem", { name: "Hapus" });
    expect(deleteItem.className).toContain("text-[var(--danger)]");
    fireEvent.click(deleteItem);
    expect(onDelete).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    const third = await screen.findByRole("menu");
    const locked = within(third).getByRole("menuitem", { name: "Terkunci" });
    expect(locked).toHaveAttribute("aria-disabled", "true");
    expect(locked).toHaveAttribute("title", "Tidak tersedia");
  });

  it("membuang pemisah di awal, akhir, dan berurutan", async () => {
    render(
      <RowActionsMenu
        actions={[
          { type: "separator" },
          { label: "Detail", href: "/detail" },
          { type: "separator" },
          { type: "separator" },
          { label: "Edit", onSelect: vi.fn() },
          { type: "separator" },
        ]}
      />,
    );
    const menu = await openMenu();
    expect(within(menu).getAllByRole("separator")).toHaveLength(1);
    expect(within(menu).getAllByRole("menuitem")).toHaveLength(2);
  });
});

import { beforeEach, describe, expect, it } from "vitest";
import { mockAdapter, resetMockDb } from "@/lib/api/mock-adapter";
import { canChangeOwnPassword } from "@/lib/auth/permissions";

describe("change password — mock adapter & aturan visibilitas web", () => {
  beforeEach(() => {
    resetMockDb();
  });

  it("menolak kata sandi saat ini salah, konfirmasi tidak cocok, dan kata sandi baru sama", async () => {
    await mockAdapter.login("rina.kasir", "kasir2026");
    await expect(
      mockAdapter.changePassword({
        current_password: "salah",
        new_password: "PasswordBaru123",
        confirm_password: "PasswordBaru123",
      }),
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR", message: "Kata sandi saat ini tidak sesuai." });

    await expect(
      mockAdapter.changePassword({
        current_password: "kasir2026",
        new_password: "PasswordBaru123",
        confirm_password: "PasswordLain123",
      }),
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR", message: "Konfirmasi kata sandi baru tidak sesuai." });

    await expect(
      mockAdapter.changePassword({
        current_password: "kasir2026",
        new_password: "kasir2026",
        confirm_password: "kasir2026",
      }),
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    await expect(
      mockAdapter.changePassword({
        current_password: "kasir2026",
        new_password: "pendek",
        confirm_password: "pendek",
      }),
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR", message: "Kata sandi baru minimal 8 karakter." });
  });

  it("berhasil mengubah kata sandi, mencabut sesi lokal, dan menerima kata sandi baru saat login", async () => {
    await mockAdapter.login("rina.kasir", "kasir2026");
    await expect(
      mockAdapter.changePassword({
        current_password: "kasir2026",
        new_password: "PasswordBaru123",
        confirm_password: "PasswordBaru123",
      }),
    ).resolves.toEqual({ changed: true });

    await expect(mockAdapter.me()).rejects.toMatchObject({ status: 401, code: "UNAUTHORIZED" });
    await expect(mockAdapter.login("rina.kasir", "kasir2026")).rejects.toMatchObject({ status: 401 });
    const relogin = await mockAdapter.login("rina.kasir", "PasswordBaru123");
    expect(relogin.user.username).toBe("rina.kasir");
  });

  it("hanya mengizinkan menu untuk non-Owner tanpa akses Akun Pengguna", () => {
    expect(
      canChangeOwnPassword({
        role: "kasir",
        role_code: "cashier",
        permissions: [{ module: "users", view: false, create: false, update: false, delete: false }],
      }),
    ).toBe(true);
    expect(
      canChangeOwnPassword({
        role: "kasir",
        role_code: "admin",
        permissions: [{ module: "users", view: true, create: false, update: false, delete: false }],
      }),
    ).toBe(false);
    expect(canChangeOwnPassword({ role: "owner", role_code: "owner" })).toBe(false);
  });
});

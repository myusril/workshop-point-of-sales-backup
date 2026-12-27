import { act, renderHook, waitFor } from "@testing-library/react-native";
import { AuthProvider, useAuth } from "../auth/AuthContext";
import { setApiForTests } from "../api/adapter";
import { createMockAdapter } from "../api/mock-adapter";
import { resetMemoryStorage, storageGet } from "../lib/storage";

const SESSION_KEY = "autopos.mobile.session";

describe("AuthProvider — Ingat Perangkat Ini", () => {
  beforeEach(() => {
    resetMemoryStorage();
    setApiForTests(createMockAdapter({ now: () => new Date("2026-12-27T07:55:00.000Z") }));
  });

  it("tidak menyimpan sesi saat remember=false dan menyimpan saat remember=true", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    await waitFor(() => expect(result.current.status).toBe("unauthenticated"));

    await act(async () => {
      await result.current.login("rina.kasir", "kasir2026", false);
    });
    expect(result.current.status).toBe("authenticated");
    expect(result.current.user?.name).toBe("Rina Marlina");
    expect(await storageGet(SESSION_KEY)).toBeNull();

    await act(async () => {
      await result.current.logout();
    });
    expect(result.current.status).toBe("unauthenticated");

    await act(async () => {
      await result.current.login("rina.kasir", "kasir2026", true);
    });
    expect(await storageGet(SESSION_KEY)).toContain("Rina Marlina");

    await act(async () => {
      await result.current.logout();
    });
    expect(await storageGet(SESSION_KEY)).toBeNull();
  });
});

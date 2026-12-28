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

  afterEach(() => {
    jest.restoreAllMocks();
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

  it("mengirim refresh_token saat logout walau remember=false lalu membersihkan memori", async () => {
    const adapter = createMockAdapter({ now: () => new Date("2026-12-27T07:55:00.000Z") });
    const logoutSpy = jest.spyOn(adapter, "logout");
    setApiForTests(adapter);

    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    await waitFor(() => expect(result.current.status).toBe("unauthenticated"));

    await act(async () => {
      await result.current.login("rina.kasir", "kasir2026", false);
    });
    expect(result.current.status).toBe("authenticated");
    expect(await storageGet(SESSION_KEY)).toBeNull();

    await act(async () => {
      await result.current.logout();
    });
    expect(logoutSpy).toHaveBeenCalledTimes(1);
    expect(logoutSpy).toHaveBeenCalledWith("mock-refresh-usr-kasir");
    expect(result.current.status).toBe("unauthenticated");

    await act(async () => {
      await result.current.logout();
    });
    expect(logoutSpy).toHaveBeenCalledTimes(1);
  });
});

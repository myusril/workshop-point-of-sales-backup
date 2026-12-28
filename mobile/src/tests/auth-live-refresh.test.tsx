import { act, renderHook, waitFor } from "@testing-library/react-native";
import { AuthProvider, useAuth } from "../auth/AuthContext";
import { setApiForTests } from "../api/adapter";
import { createLiveAdapter, setLiveSession } from "../api/live-adapter";
import { resetMemoryStorage, storageGet } from "../lib/storage";

const SESSION_KEY = "autopos.mobile.session";

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

interface RecordedCall {
  url: string;
  method: string;
  body: unknown;
  authorization: string | undefined;
}

function installLiveFetch(): RecordedCall[] {
  const calls: RecordedCall[] = [];
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url, method, body, authorization: headers.Authorization });

    if (url.endsWith("/auth/login")) {
      return jsonResponse({
        data: {
          access_token: "acc-1",
          refresh_token: "ref-1",
          user: { id: "usr-kasir", name: "Rina Marlina", role: "kasir" },
        },
      });
    }
    if (url.endsWith("/auth/refresh")) {
      return jsonResponse({ data: { access_token: "acc-2", refresh_token: "ref-2" } });
    }
    if (url.endsWith("/auth/logout")) {
      return jsonResponse({ data: null });
    }
    if (url.endsWith("/settings")) {
      if (headers.Authorization === "Bearer acc-2") {
        return jsonResponse({ data: { workshop_name: "AutoPOS" } });
      }
      return jsonResponse({ error: { code: "TOKEN_EXPIRED", message: "expired" } }, 401);
    }
    return jsonResponse({ data: null });
  });
  return calls;
}

describe("AuthContext + live adapter — sinkronisasi rotasi refresh_token", () => {
  beforeEach(() => {
    resetMemoryStorage();
    setLiveSession(null);
    setApiForTests(createLiveAdapter());
  });

  afterEach(() => {
    setApiForTests(null);
    setLiveSession(null);
    jest.restoreAllMocks();
  });

  it("login -> auto-refresh -> logout mengirim refresh_token hasil rotasi (remember=true)", async () => {
    const calls = installLiveFetch();
    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    await waitFor(() => expect(result.current.status).toBe("unauthenticated"));

    await act(async () => {
      await result.current.login("rina.kasir", "kasir2026", true);
    });
    expect((await storageGet(SESSION_KEY))).toContain("ref-1");

    await act(async () => {
      await createLiveAdapter().getSettings();
    });

    const refreshCall = calls.find((call) => call.url.endsWith("/auth/refresh"));
    expect(refreshCall?.body).toEqual({ refresh_token: "ref-1" });

    const storedAfterRefresh = JSON.parse(String(await storageGet(SESSION_KEY))) as {
      access_token: string;
      refresh_token: string;
    };
    expect(storedAfterRefresh.access_token).toBe("acc-2");
    expect(storedAfterRefresh.refresh_token).toBe("ref-2");

    await act(async () => {
      await result.current.logout();
    });

    const logoutCall = calls.find((call) => call.url.endsWith("/auth/logout"));
    expect(logoutCall?.body).toEqual({ refresh_token: "ref-2" });
    expect(result.current.status).toBe("unauthenticated");
    expect(await storageGet(SESSION_KEY)).toBeNull();
  });

  it("login -> auto-refresh -> logout mengirim refresh_token hasil rotasi (remember=false)", async () => {
    const calls = installLiveFetch();
    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    await waitFor(() => expect(result.current.status).toBe("unauthenticated"));

    await act(async () => {
      await result.current.login("rina.kasir", "kasir2026", false);
    });
    expect(await storageGet(SESSION_KEY)).toBeNull();

    await act(async () => {
      await createLiveAdapter().getSettings();
    });

    const refreshCall = calls.find((call) => call.url.endsWith("/auth/refresh"));
    expect(refreshCall?.body).toEqual({ refresh_token: "ref-1" });
    const retriedSettings = calls.filter((call) => call.url.endsWith("/settings"));
    expect(retriedSettings[retriedSettings.length - 1]?.authorization).toBe("Bearer acc-2");

    await act(async () => {
      await result.current.logout();
    });

    const logoutCall = calls.find((call) => call.url.endsWith("/auth/logout"));
    expect(logoutCall?.body).toEqual({ refresh_token: "ref-2" });
    expect(await storageGet(SESSION_KEY)).toBeNull();
  });
});

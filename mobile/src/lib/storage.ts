const memoryStore = new Map<string, string>();

type SecureStoreModule = {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
};

let nativeModule: SecureStoreModule | null | undefined;

function getNative(): SecureStoreModule | null {
  if (nativeModule !== undefined) return nativeModule;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("expo-secure-store") as SecureStoreModule;
    if (mod && typeof mod.getItemAsync === "function") {
      nativeModule = mod;
      return nativeModule;
    }
  } catch {
    // Expo Go / Jest fallback: gunakan penyimpanan memori
  }
  nativeModule = null;
  return nativeModule;
}

export async function storageGet(key: string): Promise<string | null> {
  const native = getNative();
  if (native) {
    try {
      const value = await native.getItemAsync(key);
      if (value !== null) return value;
    } catch {
      // lanjut ke fallback
    }
  }
  return memoryStore.get(key) ?? null;
}

export async function storageSet(key: string, value: string): Promise<void> {
  memoryStore.set(key, value);
  const native = getNative();
  if (native) {
    try {
      await native.setItemAsync(key, value);
    } catch {
      // fallback memori sudah menyimpan nilai
    }
  }
}

export async function storageDelete(key: string): Promise<void> {
  memoryStore.delete(key);
  const native = getNative();
  if (native) {
    try {
      await native.deleteItemAsync(key);
    } catch {
      // abaikan
    }
  }
}

export function resetMemoryStorage(): void {
  memoryStore.clear();
}

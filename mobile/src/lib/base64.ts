const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function bytesToBase64(bytes: number[]): string {
  let result = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0;
    const b1 = bytes[i + 1] ?? 0;
    const b2 = bytes[i + 2] ?? 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;
    result += ALPHABET[(triple >> 18) & 0x3f];
    result += ALPHABET[(triple >> 12) & 0x3f];
    result += i + 1 < bytes.length ? ALPHABET[(triple >> 6) & 0x3f] : "=";
    result += i + 2 < bytes.length ? ALPHABET[triple & 0x3f] : "=";
  }
  return result;
}

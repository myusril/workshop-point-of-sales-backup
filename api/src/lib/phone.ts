export function normalizePhone(input: string | null | undefined): string | null {
  if (!input) return null;
  let digits = input.replace(/\D/g, '');
  if (digits.startsWith('62') && digits.length > 10) {
    digits = `0${digits.slice(2)}`;
  }
  if (digits.length === 0) return null;
  return digits.slice(0, 20);
}

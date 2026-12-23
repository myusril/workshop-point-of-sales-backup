export function normalizePlate(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function formatPlate(input: string): string {
  const normalized = normalizePlate(input);
  const standard = /^([A-Z]{1,2})(\d{1,4})([A-Z]{0,3})$/.exec(normalized);
  if (standard) {
    return [standard[1], standard[2], standard[3]].filter((part) => Boolean(part)).join(' ');
  }
  return input.trim().toUpperCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ');
}

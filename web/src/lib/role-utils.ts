export function formatAccountCount(count: number): string {
  return `${count} akun`;
}

export function roleKindLabel(isBuiltin: boolean): string {
  return isBuiltin ? "Role bawaan" : "Role custom";
}

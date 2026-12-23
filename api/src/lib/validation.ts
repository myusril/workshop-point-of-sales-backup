import { z } from 'zod';
import type { ErrorDetail } from './errors';

export const INT4_MAX = 2_147_483_647;

type Issue = { path: ReadonlyArray<PropertyKey>; message: string };

export function formatIssuePath(path: ReadonlyArray<PropertyKey>): string {
  let result = '';
  for (const segment of path) {
    if (typeof segment === 'number') {
      result += `[${segment}]`;
    } else if (typeof segment === 'symbol') {
      result += `.${segment.toString()}`;
    } else if (result.length === 0) {
      result = segment;
    } else {
      result += `.${segment}`;
    }
  }
  return result;
}

export function zodErrorToDetails(error: { issues: Issue[] }): ErrorDetail[] {
  return error.issues.map((issue) => ({
    field: formatIssuePath(issue.path),
    message: issue.message,
  }));
}

export type ValidationFailure = { success: false; error: { issues: Issue[] } };
export type ValidationResult = { success: true } | ValidationFailure;

export function makeDefaultHook() {
  return (
    result: ValidationResult,
    c: { json: (body: unknown, status: 400) => Response },
  ): Response | undefined => {
    if (result.success) return undefined;
    const details = zodErrorToDetails(result.error);
    const first = details[0];
    return c.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: first?.message
            ? `Validasi gagal: ${first.message}`
            : 'Data yang dikirim tidak valid.',
          details,
        },
      },
      400,
    );
  };
}

export function isDateOnlyValue(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export const dateOnlySchema = (field = 'tanggal') =>
  z
    .string()
    .refine(isDateOnlyValue, { message: `${field} harus berformat YYYY-MM-DD yang valid` });

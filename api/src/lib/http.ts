import { z } from 'zod';

export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type Pagination = { page: number; limit: number; offset: number };

export function resolvePagination(input: { page: number; limit: number }): Pagination {
  const page = Math.max(1, Math.trunc(input.page));
  const limit = Math.min(100, Math.max(1, Math.trunc(input.limit)));
  return { page, limit, offset: (page - 1) * limit };
}

export function paginationMeta(pagination: Pagination, total: number) {
  return {
    page: pagination.page,
    limit: pagination.limit,
    total,
    total_pages: total === 0 ? 0 : Math.ceil(total / pagination.limit),
  };
}

export function ok<T>(data: T) {
  return { data };
}

export function isPgUniqueViolation(error: unknown, constraints?: string[]): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { code?: unknown; constraint?: unknown; cause?: unknown };
  if (candidate.cause && candidate.cause !== error) {
    return isPgUniqueViolation(candidate.cause, constraints);
  }
  if (candidate.code !== '23505') return false;
  if (!constraints || constraints.length === 0) return true;
  return typeof candidate.constraint === 'string' && constraints.includes(candidate.constraint);
}

export function isPgForeignKeyViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { code?: unknown; cause?: unknown };
  if (candidate.cause && candidate.cause !== error) {
    return isPgForeignKeyViolation(candidate.cause);
  }
  return candidate.code === '23503';
}

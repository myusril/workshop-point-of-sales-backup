import { z } from '@hono/zod-openapi';
import type { ErrorDetail } from './errors';

export const errorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z
      .array(
        z
          .object({
            field: z.string().optional(),
            message: z.string().optional(),
          })
          .passthrough(),
      )
      .optional(),
  }),
});

export const okResponseSchema = <T extends z.ZodType>(schema: T) =>
  z.object({ data: schema });

export const paginatedResponseSchema = <T extends z.ZodType>(schema: T) =>
  z.object({
    data: z.array(schema),
    meta: z.object({
      page: z.number(),
      limit: z.number(),
      total: z.number(),
      total_pages: z.number(),
    }),
  });

export function jsonBody<T extends z.ZodType>(schema: T) {
  return { 'application/json': { schema } };
}

export function jsonContent<T extends z.ZodType>(schema: T) {
  return { content: jsonBody(schema) };
}

export const errorResponses = {
  400: {
    description: 'VALIDATION_ERROR',
    ...jsonContent(errorResponseSchema),
  },
  401: {
    description: 'UNAUTHORIZED / TOKEN_EXPIRED',
    ...jsonContent(errorResponseSchema),
  },
  403: {
    description: 'FORBIDDEN',
    ...jsonContent(errorResponseSchema),
  },
  404: {
    description: 'NOT_FOUND',
    ...jsonContent(errorResponseSchema),
  },
  409: {
    description: 'CONFLICT',
    ...jsonContent(errorResponseSchema),
  },
  422: {
    description: 'INVALID_PAYMENT_AMOUNT',
    ...jsonContent(errorResponseSchema),
  },
  429: {
    description: 'RATE_LIMITED',
    ...jsonContent(errorResponseSchema),
  },
  500: {
    description: 'INTERNAL_ERROR',
    ...jsonContent(errorResponseSchema),
  },
} as const;

export type ErrorDetailExport = ErrorDetail;

export const security = [{ bearerAuth: [] }];

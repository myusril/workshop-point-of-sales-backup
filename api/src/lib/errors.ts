export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'TOKEN_EXPIRED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'DUPLICATE_PLATE'
  | 'DUPLICATE_USERNAME'
  | 'DUPLICATE_SKU'
  | 'DUPLICATE_CATEGORY'
  | 'DUPLICATE_SUPPLIER'
  | 'DUPLICATE_ROLE'
  | 'ROLE_IN_USE'
  | 'INSUFFICIENT_STOCK'
  | 'ALREADY_VOIDED'
  | 'IDEMPOTENCY_CONFLICT'
  | 'INVALID_PAYMENT_AMOUNT'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export type ErrorDetail = Record<string, unknown> & { field?: string };

export class AppError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details?: ErrorDetail[];

  constructor(status: number, code: ErrorCode, message: string, details?: ErrorDetail[]) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const appError = {
  validation: (message = 'Data yang dikirim tidak valid.', details?: ErrorDetail[]) =>
    new AppError(400, 'VALIDATION_ERROR', message, details ?? []),
  unauthorized: (message = 'Autentikasi diperlukan atau kredensial tidak valid.') =>
    new AppError(401, 'UNAUTHORIZED', message),
  tokenExpired: () => new AppError(401, 'TOKEN_EXPIRED', 'Access token sudah kadaluwarsa.'),
  forbidden: (message = 'Anda tidak memiliki izin untuk mengakses fitur ini.', details?: ErrorDetail[]) =>
    new AppError(403, 'FORBIDDEN', message, details),
  notFound: (message = 'Data tidak ditemukan.') => new AppError(404, 'NOT_FOUND', message),
  duplicatePlate: (message = 'Plat nomor sudah terdaftar.') =>
    new AppError(409, 'DUPLICATE_PLATE', message),
  duplicateUsername: (message = 'Username sudah digunakan.') =>
    new AppError(409, 'DUPLICATE_USERNAME', message),
  duplicateSku: (message = 'SKU sudah digunakan item lain.') =>
    new AppError(409, 'DUPLICATE_SKU', message),
  duplicateCategory: (message = 'Nama kategori sudah terdaftar.') =>
    new AppError(409, 'DUPLICATE_CATEGORY', message),
  duplicateSupplier: (message = 'Nama supplier sudah terdaftar.') =>
    new AppError(409, 'DUPLICATE_SUPPLIER', message),
  duplicateRole: (message = 'Nama peran sudah digunakan.') =>
    new AppError(409, 'DUPLICATE_ROLE', message),
  roleInUse: (message = 'Peran masih dipakai oleh akun pengguna dan tidak dapat dihapus.') =>
    new AppError(409, 'ROLE_IN_USE', message),
  insufficientStock: (message = 'Stok sparepart tidak mencukupi.', details?: ErrorDetail[]) =>
    new AppError(409, 'INSUFFICIENT_STOCK', message, details),
  alreadyVoided: (message = 'Transaksi sudah dibatalkan sebelumnya.') =>
    new AppError(409, 'ALREADY_VOIDED', message),
  idempotencyConflict: (message = 'Idempotency-Key sudah digunakan untuk payload yang berbeda.') =>
    new AppError(409, 'IDEMPOTENCY_CONFLICT', message),
  invalidPaymentAmount: (message = 'Nominal pembayaran tunai kurang dari total transaksi.') =>
    new AppError(422, 'INVALID_PAYMENT_AMOUNT', message),
  rateLimited: (message = 'Terlalu banyak percobaan masuk. Coba lagi beberapa saat lagi.') =>
    new AppError(429, 'RATE_LIMITED', message),
  internal: (message = 'Terjadi kesalahan tak terduga di server.') =>
    new AppError(500, 'INTERNAL_ERROR', message),
};

export function errorEnvelope(err: AppError) {
  return {
    error: {
      code: err.code,
      message: err.message,
      ...(err.details && err.details.length > 0 ? { details: err.details } : {}),
    },
  };
}

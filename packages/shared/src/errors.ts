/**
 * Stable public error codes (docs/file-platform/03-architecture.md, "Failure handling").
 * Messages are safe to show: no paths, parser internals, URLs or file names.
 */
export const ERROR_CODES = {
  UNAUTHORIZED: {
    status: 401,
    retryable: false,
    message: "Your session has expired. Reload the page and try again.",
  },
  FORBIDDEN: { status: 403, retryable: false, message: "You don't have access to this." },
  NOT_FOUND: {
    status: 404,
    retryable: false,
    message: "That file or job doesn't exist, or has already been deleted.",
  },
  GONE: { status: 410, retryable: false, message: "This result has expired and been deleted." },
  CONFLICT: { status: 409, retryable: false, message: "That can't be done in the current state." },
  VALIDATION_FAILED: { status: 422, retryable: false, message: "The request isn't valid." },
  TOOL_DISABLED: {
    status: 403,
    retryable: false,
    message: "This tool is temporarily unavailable.",
  },
  UNSUPPORTED_FORMAT: {
    status: 415,
    retryable: false,
    message: "This file type isn't supported by this tool.",
  },
  INVALID_FILE: {
    status: 422,
    retryable: false,
    message: "The file couldn't be read. It may be damaged.",
  },
  ENCRYPTED_FILE: {
    status: 422,
    retryable: false,
    message: "The file is password-protected, so it can't be processed.",
  },
  MALWARE_DETECTED: {
    status: 422,
    retryable: false,
    message: "The file was rejected by our security scan.",
  },
  LIMIT_EXCEEDED: {
    status: 413,
    retryable: false,
    message: "The file is larger than this tool allows.",
  },
  QUOTA_EXCEEDED: {
    status: 429,
    retryable: false,
    message: "You've reached today's limit. Try again later.",
  },
  RATE_LIMITED: {
    status: 429,
    retryable: true,
    message: "Too many requests. Wait a moment and try again.",
  },
  PROCESSOR_TIMEOUT: {
    status: 500,
    retryable: false,
    message: "Processing took too long and was stopped.",
  },
  PROCESSOR_FAILED: { status: 500, retryable: false, message: "Processing failed." },
  OUTPUT_INVALID: {
    status: 500,
    retryable: false,
    message: "The result failed our checks, so it wasn't kept.",
  },
  STORAGE_UNAVAILABLE: {
    status: 503,
    retryable: true,
    message: "Storage is temporarily unavailable.",
  },
  SCANNER_UNAVAILABLE: {
    status: 503,
    retryable: true,
    message: "Uploads are paused while our security scan is unavailable.",
  },
  INTERNAL: { status: 500, retryable: true, message: "Something went wrong on our side." },
} as const

export type ErrorCode = keyof typeof ERROR_CODES

/** An error with a stable code. Throw it anywhere in the API or workers. */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message?: string,
  ) {
    super(message ?? ERROR_CODES[code].message)
    this.name = "AppError"
  }
  get status() {
    return ERROR_CODES[this.code].status
  }
  get retryable() {
    return ERROR_CODES[this.code].retryable
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError
}

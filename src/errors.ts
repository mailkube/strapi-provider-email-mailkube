/**
 * The provider's error, in the shape Strapi reads.
 *
 * Strapi has no email error hierarchy. Its `send` and `test` controllers read one field: an error
 * whose `statusCode` is 400 becomes an `ApplicationError` carrying the provider's message to the
 * admin panel, and any other error becomes a generic HTTP 500. So the provider's error carries
 * `statusCode: 400` when it is permanent and leaves it unset when a retry may succeed
 * (`.rules/STRAPI_INTEGRATION.md`, The error contract).
 */
import { ApiError, ConflictError, ConnectionError } from "@mailkube/mailkube-node";

/** What an error carries besides its message. */
export interface ProviderErrorFields {
  /** Whether sending the same message again would get the same answer. */
  permanent: boolean;
  /** Strapi's contract: 400 when permanent, unset otherwise. Not the Mailkube HTTP status. */
  statusCode?: number;
  /** The Mailkube API's machine-readable error name, such as `from_domain_not_allowed`. */
  errorName?: string;
  /** Seconds to wait before retrying, when the API said so. */
  retryAfter?: number;
  /** The Mailkube request id, for support. */
  requestId?: string;
  /** The SDK error or the exception behind this one. */
  cause?: unknown;
}

/**
 * The error `send()` and `verify()` reject with.
 *
 * Check `err.permanent` and `err.errorName` in application code, never `instanceof`: the ESM and
 * CommonJS builds each define the class.
 */
export class MailkubeProviderError extends Error {
  /** Whether sending the same message again would get the same answer. */
  readonly permanent: boolean;
  /** 400 when the error is permanent, unset otherwise. */
  readonly statusCode: number | undefined;
  /** The Mailkube API's machine-readable error name. */
  readonly errorName: string | undefined;
  /** Seconds to wait before retrying, when the API said so. */
  readonly retryAfter: number | undefined;
  /** The Mailkube request id. */
  readonly requestId: string | undefined;

  /**
   * Create the error.
   * @param message - What Strapi shows.
   * @param fields - What the error carries besides its message.
   */
  constructor(message: string, fields: ProviderErrorFields) {
    super(message, fields.cause === undefined ? undefined : { cause: fields.cause });
    this.name = "MailkubeProviderError";
    this.permanent = fields.permanent;
    this.statusCode = fields.statusCode;
    this.errorName = fields.errorName;
    this.retryAfter = fields.retryAfter;
    this.requestId = fields.requestId;
  }
}

/**
 * The error for an input the provider refuses: permanent, `statusCode` 400, naming the key.
 * @param key - The option's path, such as `attachments[0].path`.
 * @param reason - Why it is refused, and what to do instead.
 * @returns The error to throw.
 */
export function refusal(key: string, reason: string): MailkubeProviderError {
  return new MailkubeProviderError(`${key}: ${reason}`, { permanent: true, statusCode: 400 });
}

/**
 * Whether sending the same message again may succeed: a rate limit, a server error, or a
 * concurrent request with the same idempotency key. Anything else the API said is final.
 * @param error - The API error.
 * @returns True when a retry may get a different answer.
 */
function isTransient(error: ApiError): boolean {
  return (
    error.statusCode === 429 ||
    error.statusCode >= 500 ||
    (error instanceof ConflictError && error.errorName === "concurrent_idempotent_requests")
  );
}

/**
 * Translate an API error: the API's reason, its name and the request id in the message, so the
 * admin panel shows something a user can act on.
 * @param error - The API error.
 * @returns The provider error.
 */
function fromApiError(error: ApiError): MailkubeProviderError {
  const permanent = !isTransient(error);
  const detail = [error.errorName, error.requestId && `request ${error.requestId}`]
    .filter(Boolean)
    .join(", ");
  const lead = permanent ? "Mailkube refused the message" : "Mailkube could not send the message";
  return new MailkubeProviderError(`${lead}: ${error.message} (${detail})`, {
    permanent,
    statusCode: permanent ? 400 : undefined,
    errorName: error.errorName,
    retryAfter: error.retryAfter,
    requestId: error.requestId,
    cause: error,
  });
}

/**
 * Translate whatever `send()` or `verify()` raised into the provider's error.
 *
 * An SDK refusal made before any request, a malformed value that raised a `TypeError` and every
 * other exception are permanent: sending the same message again raises the same exception.
 * @param error - The raised value.
 * @returns The error to reject with.
 */
export function toProviderError(error: unknown): MailkubeProviderError {
  if (error instanceof MailkubeProviderError) {
    return error;
  }
  if (error instanceof ApiError) {
    return fromApiError(error);
  }
  if (error instanceof ConnectionError) {
    return new MailkubeProviderError(`Mailkube could not be reached: ${error.message}`, {
      permanent: false,
      cause: error,
    });
  }
  const message = error instanceof Error ? error.message : String(error);
  return new MailkubeProviderError(message, {
    permanent: true,
    statusCode: 400,
    cause: error,
  });
}

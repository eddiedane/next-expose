/**
 * @file This module defines a set of custom error classes and a type guard for standardized,
 * exception-based error handling within the `expose` API layer. By throwing these structured
 * errors from services and middleware, we can centralize the final HTTP response formatting
 * in a single, intelligent error handler.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ErrorPayload = Record<string, any> | null;

/**
 * Base class for all custom API errors.
 * It encapsulates a specific HTTP status code and an optional payload,
 * allowing for structured error data to be sent back to the client.
 */
export class ApiError extends Error {
  /** The HTTP status code appropriate for this error. */
  public readonly statusCode: number;
  /** An optional payload containing structured error details (e.g., field validation errors). */
  public readonly payload: ErrorPayload;

  /**
   * Constructs an ApiError instance.
   * @param {number} statusCode - The HTTP status code.
   * @param {string} message - A user-friendly error message.
   * @param {ErrorPayload} [payload=null] - Optional structured data about the error.
   */
  constructor(statusCode: number, message: string, payload: ErrorPayload = null) {
    super(message);
    this.statusCode = statusCode;
    this.payload = payload;

    // This ensures the class name is set correctly in the error stack.
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * A type guard to determine if an unknown error is an instance of our custom ApiError.
 * This is crucial for safely handling different types of errors in a central catch block.
 *
 * @param {unknown} error - The caught error to be checked.
 * @returns {boolean} - True if the error is an instance of ApiError, false otherwise.
 */
export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

// --- Specific HTTP Error Implementations ---

/**
 * Represents a 400 Bad Request error due to failed schema validation.
 * It is specifically designed to carry a payload of field-specific errors.
 */
export class ValidationError extends ApiError {
  constructor(payload: ErrorPayload, message = 'Validation failed') {
    super(400, message, payload);
  }
}

/**
 * Represents a generic 400 Bad Request error. Used for requests that are syntactically
 * correct but fail business logic checks (e.g., a payment confirmed as 'failed' by a provider).
 */
export class BadRequestError extends ApiError {
  constructor(message = 'The request could not be understood or processed.') {
    super(400, message);
  }
}

/**
 * Represents a 401 Unauthorized error. Used when authentication is required
 * but has failed or has not yet been provided.
 */
export class AuthenticationError extends ApiError {
  constructor(message = 'Authentication is required for this resource.') {
    super(401, message);
  }
}

/**
 * Represents a 403 Forbidden error. Used when the user is authenticated but
 * lacks the necessary permissions to perform an action.
 */
export class AuthorizationError extends ApiError {
  constructor(message = 'You are not authorized to perform this action.') {
    super(403, message);
  }
}

/**
 * Represents a 404 Not Found error. Used when a requested resource
 * could not be found.
 */
export class NotFoundError extends ApiError {
  constructor(message = 'The requested resource was not found.') {
    super(404, message);
  }
}

/**
 * Represents a 409 Conflict error. Used for state conflicts, such as attempting
 * to create a resource that already exists (e.g., duplicate unique field).
 */
export class ConflictError extends ApiError {
  constructor(message = 'A conflict occurred with the current state of the resource.') {
    super(409, message);
  }
}

/**
 * Represents a 500 Internal Server Error. This should be used for unexpected
 * server-side failures.
 */
export class InternalServerError extends ApiError {
  constructor(message = 'An unexpected internal server error occurred.') {
    super(500, message);
  }
}

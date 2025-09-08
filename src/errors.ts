/**
 * @file Public entry point for error utilities.
 * @module next-expose/errors
 */
export {
  ApiError,
  AuthenticationError,
  AuthorizationError,
  BadRequestError,
  ConflictError,
  InternalServerError,
  NotFoundError,
  ValidationError,
  isApiError,
} from './lib/errors';

/**
 * @file Public entry point for built-in middleware.
 * @module next-expose/middlewares
 */
export {
  validate,
  type ValidatedBodyContext,
  validateQuery,
  type ValidatedQueryContext,
  ipAddress,
} from './lib/middlewares';

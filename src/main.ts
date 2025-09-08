/**
 * @file The main entry point for the 'next-expose' library.
 * This barrel file exports the core routing functionality.
 * @module next-expose
 */

export {
  route,
  type ExposeContext,
  type ExposeFinalHandler,
  type ExposeMiddleware,
  type NextFunction,
  type NextJsRouteHandler,
  type HttpMethod,
} from './core';

/**
 * @file This middleware provides robust, type-safe validation of incoming request bodies
 * using Zod. It integrates with the `expose` pipeline's exception-based error handling.
 */
import { z, ZodTypeAny } from 'zod';

import { ExposeContext, ExposeMiddleware } from '../../core';
import { ValidationError } from '../errors';

/**
 * Defines the shape of the context after the `validate` middleware has successfully run.
 * It adds a `validatedBody` property containing the parsed and typed data.
 */
export interface ValidatedBodyContext<T> {
  validatedBody: T;
}

/**
 * Creates a middleware that parses and validates the JSON request body against a provided Zod schema.
 * On success, it adds the typed `validatedBody` to the context for subsequent middleware and handlers.
 * On failure, it throws a `ValidationError` with a structured payload of field errors, which is
 * caught and formatted into a 400 Bad Request response by the central `expose` error handler.
 *
 * @template S The Zod schema type for validation.
 * @param {S} schema The Zod schema to validate the request body against.
 * @returns {ExposeMiddleware} A middleware function for the `expose` pipeline.
 */
export const validate = <S extends ZodTypeAny>(
  schema: S,
): ExposeMiddleware<ExposeContext, ValidatedBodyContext<z.infer<S>>> => {
  return async (req, __context, next) => {
    let bodyJson: unknown;
    try {
      // The request body can only be consumed once. We clone it in case other middleware
      // might need to inspect it, though this is generally discouraged.
      const reqClone = req.clone();
      bodyJson = await reqClone.json();
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (error) {
      // If the body is not valid JSON, it's a structural error, not a validation error.
      // We throw a ValidationError to ensure a consistent 400 response format.
      throw new ValidationError(null, 'Request body is not valid JSON.');
    }

    const result = schema.safeParse(bodyJson);

    if (!result.success) {
      // On validation failure, throw a structured ValidationError.
      // The central error handler in `buildHandlerPipeline` will catch this
      // and format the final 400 Bad Request response.
      throw new ValidationError(
        { errors: result.error.flatten().fieldErrors },
        'Validation failed',
      );
    }

    // On success, augment the context with the validated data and proceed.
    const augmentedContextAddition = { validatedBody: result.data as z.infer<S> };
    return next(augmentedContextAddition);
  };
};

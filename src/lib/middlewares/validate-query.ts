import { z, ZodTypeAny } from 'zod';
import { ExposeMiddleware, ExposeContext } from '../../core';
import { BadRequest } from '../response';

export interface ValidatedQueryContext<T> {
  query: T;
}

export const validateQuery = <S extends ZodTypeAny>(
  schema: S,
): ExposeMiddleware<ExposeContext, ValidatedQueryContext<z.infer<S>>> => {
  return async (req, _context, next) => {
    const url = new URL(req.url);
    const queryParams: Record<string, string | string[]> = {};

    url.searchParams.forEach((value, key) => {
      // Handle multi-value params if your schema expects arrays
      const existing = queryParams[key];
      if (existing) {
        if (Array.isArray(existing)) {
          existing.push(value);
        } else {
          queryParams[key] = [existing, value];
        }
      } else {
        queryParams[key] = value;
      }
    });

    const result = schema.safeParse(queryParams);

    if (!result.success) {
      // Format errors similarly to how Zod does for fieldErrors
      const fieldErrors: Record<string, string[]> = {};
      result.error.issues.forEach((issue) => {
        const path = issue.path.join('.');
        if (!fieldErrors[path]) fieldErrors[path] = [];
        fieldErrors[path].push(issue.message);
      });
      return BadRequest({ errors: fieldErrors }, 'Invalid query parameters');
    }

    const augmentedContextAddition = { query: result.data as z.infer<S> };
    return next(augmentedContextAddition);
  };
};

/**
 * @file This file implements the core logic for the `expose` library, a custom, fluent,
 * and type-safe routing and middleware layer built on top of the Next.js App Router API Route Handlers.
 *
 * @architecture
 * The library provides a chainable interface (`route().get().use(...).handle(...)`) to define API endpoints.
 * Key components are:
 * 1.  `route()`: The main factory function that creates a new `ExposeRouter`.
 * 2.  `ExposeRouter`: A class that holds handlers for different HTTP methods.
 * 3.  `RouteMethodBuilder`: A builder class for a specific HTTP method, which collects middleware.
 * 4.  `ExposeMiddleware`: Functions that process requests, can modify a shared `context` object,
 *     and decide whether to pass control to the next middleware or terminate the request.
 * 5.  `ExposeFinalHandler`: The final function in the pipeline that sends the response.
 * 6.  `buildHandlerPipeline`: An internal function that compiles the middleware chain and the final handler
 *     into a standard Next.js `NextJsRouteHandler`. It now includes a robust, centralized error handler.
 *
 * The central concept is the `ExposeContext` object, which is progressively enriched with type-safe
 * data as it passes through the middleware chain, providing a robust developer experience.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  BadRequest,
  Conflict,
  Forbidden,
  InternalServerError,
  NotFound,
  Unauthorized,
} from './lib/response';
import { isApiError } from './lib/errors';

/**
 * Defines the supported HTTP methods for the router.
 */
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'OPTIONS' | 'HEAD';

/**
 * The core context object passed through the middleware pipeline.
 * It is progressively augmented by middleware functions.
 * @template TParams - The expected shape of the route's URL parameters (e.g., `{ id: string }`).
 */
export interface ExposeContext<
  TParams extends Record<string, any> = Record<string, string | string[] | undefined>,
> {
  /** The resolved URL parameters from the dynamic route, such as `[id]`. */
  params: TParams;
}

/**
 * The `next` function passed to a middleware. It must be called to continue the request pipeline.
 * @template CtxAdditions - The type of the properties that the current middleware will add to the context for the next step.
 */
export type NextFunction<CtxAdditions = void> = (
  contextAdditions?: CtxAdditions,
) => Promise<Response>;

/**
 * Represents a middleware function in the `expose` pipeline.
 * A middleware must either call `next()` to pass control down the chain or return a `Response` to end the request.
 * @template CtxIn - The shape of the context object this middleware receives.
 * @template CtxAdditions - The shape of the properties this middleware adds to the context for the next middleware or handler.
 */
export interface ExposeMiddleware<
  CtxIn extends ExposeContext<any> = ExposeContext,
  CtxAdditions = void,
> {
  (req: Request, context: CtxIn, next: NextFunction<CtxAdditions>): Promise<Response>;
}

/**
 * Represents the final handler function in the `expose` pipeline. It receives the fully augmented context
 * from all preceding middleware and is responsible for returning the final `Response`.
 * @template CtxIn - The final shape of the context object after all middleware have run.
 */
export interface ExposeFinalHandler<CtxIn extends ExposeContext<any> = ExposeContext> {
  (req: Request, context: CtxIn): Promise<Response> | Response;
}

/**
 * The standard type for a Next.js App Router API Route Handler.
 * This is the ultimate output of the `expose` pipeline builder, making it compatible with Next.js.
 */
export type NextJsRouteHandler = (
  req: Request,
  context: { params?: Record<string, string | string[]> },
) => Promise<Response>;

/**
 * A utility type to compute the new context shape after a middleware runs.
 * It merges the current context with the additions from the middleware, ensuring type safety.
 * @template CurrentCtx - The context type before the middleware.
 * @template HandlerCtxAdditions - The type of the data being added by the middleware.
 * @private
 */
type EvolvedContext<
  CurrentCtx extends ExposeContext<any>,
  HandlerCtxAdditions,
> = HandlerCtxAdditions extends void
  ? CurrentCtx
  : HandlerCtxAdditions extends object
  ? ExposeContext<CurrentCtx['params']> &
      Omit<CurrentCtx, keyof HandlerCtxAdditions | 'params'> &
      HandlerCtxAdditions
  : CurrentCtx;

/**
 * A private function that builds the final Next.js route handler from a chain of middleware and a final handler.
 * It orchestrates the flow of control and context through the pipeline.
 * It now includes a centralized error handler that catches custom `ApiError` instances.
 *
 * @param middlewares - An array of `ExposeMiddleware` functions.
 * @param finalHandler - The `ExposeFinalHandler` to be executed at the end.
 * @returns A standard `NextJsRouteHandler`.
 * @private
 */
function buildHandlerPipeline<TParams extends Record<string, any>>(
  middlewares: ExposeMiddleware<ExposeContext<TParams> & any, any>[],
  finalHandler: ExposeFinalHandler<ExposeContext<TParams> & any>,
): NextJsRouteHandler {
  return async (
    req: Request,
    nextJsRouteContext: {
      params?:
        | TParams
        | Promise<TParams>
        | Record<string, string | string[] | Promise<string | string[]>>;
    },
  ): Promise<Response> => {
    let resolvedParams: TParams;

    try {
      // Awaits and resolves route parameters, which may be promises in Next.js.
      // This ensures `ctx.params` is always a ready-to-use object.
      if (nextJsRouteContext.params) {
        if (typeof (nextJsRouteContext.params as any).then === 'function') {
          resolvedParams = await (nextJsRouteContext.params as Promise<TParams>);
        } else {
          const tempParams = { ...nextJsRouteContext.params };
          const awaitedEntries = await Promise.all(
            Object.entries(tempParams).map(async ([key, value]) => {
              if (value && typeof (value as any).then === 'function') {
                return [key, await value];
              }
              return [key, value];
            }),
          );
          resolvedParams = Object.fromEntries(awaitedEntries) as TParams;
        }
      } else {
        resolvedParams = {} as TParams;
      }
    } catch (error) {
      console.error('Error resolving route parameters:', error);
      return InternalServerError('Failed to resolve route parameters');
    }

    const initialContext: ExposeContext<TParams> & Record<string, any> = { params: resolvedParams };

    /**
     * Recursively calls the next middleware in the chain, passing along the augmented context.
     * @param index The index of the current middleware to execute.
     * @param contextForCurrentCall The context object for the current step.
     */
    const dispatch = async (
      index: number,
      contextForCurrentCall: ExposeContext<TParams> & Record<string, any>,
    ): Promise<Response> => {
      if (index < middlewares.length) {
        const currentMiddleware = middlewares[index];
        const nextFn: NextFunction<any> = (contextAdditionsFromCurrentMiddleware?: any) => {
          const newContext = {
            ...contextForCurrentCall,
            ...contextAdditionsFromCurrentMiddleware,
            params: contextForCurrentCall.params,
          };
          return dispatch(index + 1, newContext);
        };
        return currentMiddleware(req, contextForCurrentCall, nextFn);
      }
      return finalHandler(req, contextForCurrentCall);
    };

    try {
      return await dispatch(0, initialContext);
    } catch (error) {
      // --- Centralized Error Handling Logic ---
      if (isApiError(error)) {
        // Handle known, structured API errors thrown from the pipeline.
        console.warn(`[API] Handled Error (${error.statusCode}): ${error.message}`);
        switch (error.statusCode) {
          case 400:
            return BadRequest(error.payload, error.message);
          case 401:
            return Unauthorized(error.message);
          case 403:
            return Forbidden(error.message);
          case 404:
            return NotFound(error.message);
          case 409:
            return Conflict(error.message);
          default:
            return InternalServerError(error.message);
        }
      }

      // Handle unexpected, uncaught errors.
      console.error('Unhandled error in Expose pipeline:', error);

      // In production, return a generic message to avoid leaking implementation details.
      if (process.env.NODE_ENV === 'production') {
        return InternalServerError('An unexpected error occurred on the server.');
      }

      // In development, return the specific error message for easier debugging.
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
      return InternalServerError(errorMessage);
    }
  };
}

/**
 * Builds the middleware chain for a specific HTTP method.
 * This class is internal to the `expose` library's fluency.
 * @template BuilderMethod - The HTTP method being built (e.g., 'GET').
 * @template TParams - The shape of the route's URL parameters.
 * @template CurrentPipelineContext - The current, evolving shape of the context object.
 * @template ParentRouterMethods - The methods already configured on the parent router.
 * @private
 */
class RouteMethodBuilder<
  BuilderMethod extends HttpMethod,
  TParams extends Record<string, any>,
  CurrentPipelineContext extends ExposeContext<TParams>,
  ParentRouterMethods extends HttpMethod,
> {
  private readonly collectedMiddlewares: ExposeMiddleware<any, any>[] = [];

  constructor(
    private parentRouter: ExposeRouter<TParams, ParentRouterMethods>,
    private httpMethod: BuilderMethod,
  ) {}

  /**
   * Adds a middleware function to the request-handling pipeline for this specific HTTP method.
   * @param middleware The `ExposeMiddleware` function to add.
   * @returns The `RouteMethodBuilder` instance for further chaining, with an evolved context type.
   */
  public use<MiddlewareCtxAdditions>(
    middleware: ExposeMiddleware<CurrentPipelineContext, MiddlewareCtxAdditions>,
  ): RouteMethodBuilder<
    BuilderMethod,
    TParams,
    EvolvedContext<CurrentPipelineContext, MiddlewareCtxAdditions>,
    ParentRouterMethods
  > {
    this.collectedMiddlewares.push(middleware as ExposeMiddleware<any, any>);
    return this as any;
  }

  /**
   * Defines the final handler for the request pipeline. This terminates the chain for this method.
   * @param finalHandler The `ExposeFinalHandler` that will process the request after all middleware have run.
   * @returns The parent `ExposeRouter` instance, now configured with the new method handler.
   */
  public handle(
    finalHandler: ExposeFinalHandler<CurrentPipelineContext>,
  ): ExposeRouter<TParams, ParentRouterMethods | BuilderMethod> {
    const pipeline = buildHandlerPipeline<TParams>(
      this.collectedMiddlewares as ExposeMiddleware<ExposeContext<TParams> & any, any>[],
      finalHandler as ExposeFinalHandler<ExposeContext<TParams> & any>,
    );
    return this.parentRouter._registerMethod(this.httpMethod, pipeline);
  }
}

/**
 * The main router class that collects handlers for different HTTP methods for a single API endpoint.
 * @template TParams - The expected shape of the URL parameters for all routes defined on this instance.
 * @template ConfiguredMethods - A union of HTTP methods that have been configured on this instance.
 */
class ExposeRouter<
  TParams extends Record<string, any> = Record<string, string | string[] | undefined>,
  ConfiguredMethods extends HttpMethod = never,
> {
  private methodPipelines: Map<HttpMethod, NextJsRouteHandler> = new Map();

  /**
   * Registers a fully built method handler pipeline with the router instance.
   * @param method - The HTTP method.
   * @param pipeline - The compiled `NextJsRouteHandler`.
   * @returns The `ExposeRouter` instance.
   * @internal
   */
  public _registerMethod<M extends HttpMethod>(
    method: M,
    pipeline: NextJsRouteHandler,
  ): ExposeRouter<TParams, ConfiguredMethods | M> {
    this.methodPipelines.set(method, pipeline);
    return this as ExposeRouter<TParams, ConfiguredMethods | M>;
  }

  /** Starts building a pipeline for the GET HTTP method. */
  public get(): RouteMethodBuilder<'GET', TParams, ExposeContext<TParams>, ConfiguredMethods> {
    return new RouteMethodBuilder(this, 'GET');
  }

  /** Starts building a pipeline for the POST HTTP method. */
  public post(): RouteMethodBuilder<'POST', TParams, ExposeContext<TParams>, ConfiguredMethods> {
    return new RouteMethodBuilder(this, 'POST');
  }

  /** Starts building a pipeline for the PUT HTTP method. */
  public put(): RouteMethodBuilder<'PUT', TParams, ExposeContext<TParams>, ConfiguredMethods> {
    return new RouteMethodBuilder(this, 'PUT');
  }

  /** Starts building a pipeline for the DELETE HTTP method. */
  public delete(): RouteMethodBuilder<
    'DELETE',
    TParams,
    ExposeContext<TParams>,
    ConfiguredMethods
  > {
    return new RouteMethodBuilder(this, 'DELETE');
  }

  /** Starts building a pipeline for the PATCH HTTP method. */
  public patch(): RouteMethodBuilder<'PATCH', TParams, ExposeContext<TParams>, ConfiguredMethods> {
    return new RouteMethodBuilder(this, 'PATCH');
  }

  /** Starts building a pipeline for the OPTIONS HTTP method. */
  public options(): RouteMethodBuilder<
    'OPTIONS',
    TParams,
    ExposeContext<TParams>,
    ConfiguredMethods
  > {
    return new RouteMethodBuilder(this, 'OPTIONS');
  }

  /** Starts building a pipeline for the HEAD HTTP method. */
  public head(): RouteMethodBuilder<'HEAD', TParams, ExposeContext<TParams>, ConfiguredMethods> {
    return new RouteMethodBuilder(this, 'HEAD');
  }

  /**
   * Finalizes the router configuration and returns an object containing the compiled route handlers,
   * ready to be exported from a Next.js `route.ts` file.
   * @example
   * export const { GET, POST } = route().get(...).post(...).expose();
   */
  public expose(): { [P in ConfiguredMethods]: NextJsRouteHandler } {
    const exposed: Partial<Record<ConfiguredMethods, NextJsRouteHandler>> = {};
    for (const [method, pipeline] of this.methodPipelines.entries()) {
      exposed[method as ConfiguredMethods] = pipeline;
    }
    return exposed as { [P in ConfiguredMethods]: NextJsRouteHandler };
  }
}

/**
 * The main factory function to create a new `ExposeRouter` instance for defining an API endpoint.
 * This is the entry point for building all API routes.
 * @template TParams - The expected shape of the route's URL parameters (e.g., `{ id: string }`).
 * @returns A new `ExposeRouter` instance.
 */
export function route<
  TParams extends Record<string, any> = Record<string, string | string[] | undefined>,
>(): ExposeRouter<TParams> {
  return new ExposeRouter<TParams>();
}

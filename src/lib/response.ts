// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResponseBody = Record<string, any> | null;

type ResponseParams = {
  body: ResponseBody;
  error?: string;
  message?: string;
  config?: ResponseInit;
};

type Config = Omit<ResponseInit, 'status'>;

function res(params: ResponseParams) {
  let resBody: ResponseBody | null = params.body || {};

  if (params.body) {
    resBody.error = resBody.error || params.error;
    resBody.message = resBody.message || params.message;
  } else if (params.error || params.message) {
    resBody.error = params.error;
    resBody.message = params.message;
  } else {
    resBody = null;
  }

  if (params.config?.status === 204) {
    return new Response(null, params.config);
  }

  return Response.json(resBody, params.config);
}

export function Ok(body: ResponseBody, config?: Config) {
  return res({ body, config: { ...config, status: 200 } });
}

export function Created(body: ResponseBody, config?: Config) {
  return res({ body, config: { ...config, status: 201 } });
}

export function NoContent(config?: Config) {
  return res({ body: null, config: { ...config, status: 204 } });
}

export function BadRequest(
  body: ResponseBody,
  message: string = 'invalid or malformed request data',
  config?: Config,
) {
  return res({ error: 'Bad Request', message, body, config: { ...config, status: 400 } });
}

export function Unauthorized(message: string = 'authorization failed', config?: Config) {
  return res({ error: 'Unauthorized', message, body: null, config: { ...config, status: 401 } });
}

export function Forbidden(message: string = 'action or request is not permitted', config?: Config) {
  return res({ error: 'Forbidden', message, body: null, config: { ...config, status: 403 } });
}

export function NotFound(message: string = 'resource not found', config?: Config) {
  return res({ error: 'Not Found', message, body: null, config: { ...config, status: 404 } });
}

export function UnprocessableEntity(message: string = 'request is unprocessable', config?: Config) {
  return res({
    error: 'Unprocessable Entity',
    message,
    body: null,
    config: { ...config, status: 422 },
  });
}

export function InternalServerError(
  message: string = 'something unexpected went wrong',
  config?: Config,
) {
  return res({
    error: 'Internal Server Error',
    message,
    body: null,
    config: { ...config, status: 500 },
  });
}

export function Conflict(message: string = 'resource conflict', config?: Config) {
  return res({ error: 'Conflict', message, body: null, config: { ...config, status: 409 } });
}

export const HTTP_METHODS = { GET: 'GET', POST: 'POST', PUT: 'PUT', PATCH: 'PATCH', DELETE: 'DELETE', OPTIONS: 'OPTIONS' };

export const STATUS = {
  OK: 200,
  NO_CONTENT: 204,
  MOVED: 301,
  REDIRECT: 302,
  TEMP_REDIRECT: 307,
  PERM_REDIRECT: 308,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  METHOD_NOT_ALLOWED: 405,
  NOT_ACCEPTABLE: 406,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA: 415,
  UNPROCESSABLE: 422,
  TOO_MANY_REQUESTS: 429,
  SERVER_ERROR: 500,
};

export const CONTENT_TYPES = {
  json: 'application/json',
  jsonUtf8: 'application/json; charset=utf-8',
  text: 'text/plain',
  xml: 'text/xml',
};

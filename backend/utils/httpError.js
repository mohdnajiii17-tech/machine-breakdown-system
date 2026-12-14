export function httpError(status, error, message, extra = {}) {
  const err = new Error(message);
  err.status = status;
  err.error = error;
  err.extra = extra;
  return err;
}

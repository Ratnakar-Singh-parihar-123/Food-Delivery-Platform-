export class ApiError extends Error {
  constructor(
    statusCode,
    message = "Something went wrong",
    errors = [],
    errorCode = null,
  ) {
    super(message);

    this.statusCode = statusCode;
    this.success = false;
    this.errors = errors;
    this.errorCode = errorCode;

    Error.captureStackTrace(this, this.constructor);
  }
}

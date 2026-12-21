import multer from "multer";

export const notFound = (req, res, next) => {
  const error = new Error(`Route not found: ${req.originalUrl}`);

  res.status(404);

  next(error);
};

export const errorHandler = (err, req, res, next) => {
  let statusCode =
    err.statusCode || res.statusCode !== 200 ? res.statusCode : 500;

  /*
    Operator precedence safe version
  */

  statusCode =
    err.statusCode || (res.statusCode !== 200 ? res.statusCode : 500);

  let message = err.message || "Internal Server Error";

  /* Multer errors */

  if (err instanceof multer.MulterError) {
    statusCode = 400;

    if (err.code === "LIMIT_FILE_SIZE") {
      message = "Image is too large";
    }
  }

  /* Mongo duplicate key */

  if (err.code === 11000) {
    statusCode = 409;

    const field = Object.keys(err.keyValue || {})[0];

    message = `${field || "Value"} already exists`;
  }

  /* Mongoose validation */

  if (err.name === "ValidationError") {
    statusCode = 400;

    message = Object.values(err.errors)
      .map((item) => item.message)
      .join(", ");
  }

  /* Invalid mongo id */

  if (err.name === "CastError") {
    statusCode = 400;

    message = "Invalid resource ID";
  }

  /* JWT errors */

  if (err.name === "JsonWebTokenError") {
    statusCode = 401;
    message = "Invalid authentication token";
  }

  if (err.name === "TokenExpiredError") {
    statusCode = 401;
    message = "Authentication token has expired";
  }

  if (statusCode >= 500) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "http_request_failed",
        requestId: req.requestId || null,
        method: req.method,
        path: req.originalUrl?.split("?")[0],
        statusCode,
        errorName: err.name || "Error",
        errorCode: err.errorCode || err.code || null,
        message: err.message || "Internal Server Error",
        stack: err.stack || null,
      }),
    );
  }

  res.status(statusCode).json({
    success: false,

    message:
      statusCode >= 500 && !err.statusCode
        ? "Internal Server Error"
        : message,

    errors: statusCode >= 500 ? [] : err.errors || [],
    ...(err.errorCode ? { errorCode: err.errorCode } : {}),
    ...(err.diagnostics ? { diagnostics: err.diagnostics } : {}),
    ...(req.requestId ? { requestId: req.requestId } : {}),
  });
};

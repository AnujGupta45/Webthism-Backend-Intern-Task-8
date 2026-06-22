import { Request, Response, NextFunction } from 'express';
import logger from '../config/logger';

/**
 * Express error handler middleware to catch uncaught runtime exceptions and format them nicely.
 */
export function errorHandler(
  err: any,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction
): void {
  const statusCode = err.statusCode || err.status || 500;
  const message = err.message || 'Internal Server Error';

  // Log error using Winston logger
  logger.error(`[HTTP Error] ${req.method} ${req.path} - Status: ${statusCode} - Message: ${message}`, {
    stack: err.stack,
    ip: req.ip,
  });

  // Reference next parameter to satisfy typescript compiler rules while preserving express error handler signature
  void next;

  res.status(statusCode).json({
    error: message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
}

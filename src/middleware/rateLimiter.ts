import rateLimit from 'express-rate-limit';

const windowMs = parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000'); // Default 15 minutes
const maxRequests = parseInt(process.env.RATE_LIMIT_MAX || '100'); // Default 100 requests

/**
 * Global rate limiter applied to all API requests
 */
export const globalLimiter = rateLimit({
  windowMs,
  max: maxRequests,
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false,  // Disable the `X-RateLimit-*` headers
  message: {
    error: 'Too many requests from this IP address. Please try again later.',
  },
});

/**
 * Stricter rate limiter for authentication routes (login / register) to prevent brute-force attacks
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 15, // limit each IP to 15 authentication requests per windowMs
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many login or registration attempts. Please try again after 15 minutes.',
  },
});

/**
 * Stricter rate limiter for lead submission (public form entry point) to prevent spam
 */
export const leadSubmissionLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10, // Limit each IP to 10 lead submissions per hour
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Lead submission limit reached for this IP. Please try again in an hour.',
  },
});

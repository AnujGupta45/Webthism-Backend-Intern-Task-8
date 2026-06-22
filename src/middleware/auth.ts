import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AuthRequest } from '../models/types';
import logger from '../config/logger';

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_change_me_in_production';

/**
 * Middleware to authenticate JWT tokens
 */
export function authenticateToken(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer <token>

  if (!token) {
    res.status(401).json({ error: 'Access token required. Please authenticate.' });
    return;
  }

  jwt.verify(token, JWT_SECRET, (err, decoded: any) => {
    if (err) {
      logger.warn(`Failed token verification attempt: ${err.message}`);
      res.status(403).json({ error: 'Invalid or expired token.' });
      return;
    }

    req.user = {
      id: decoded.id,
      email: decoded.email,
      role: decoded.role,
    };
    
    next();
  });
}

/**
 * Middleware to enforce admin role
 */
export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'User is not authenticated.' });
    return;
  }

  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Access denied. Administrator privileges required.' });
    return;
  }

  next();
}

/**
 * Middleware to enforce business role
 */
export function requireBusiness(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'User is not authenticated.' });
    return;
  }

  if (req.user.role !== 'business' && req.user.role !== 'admin') {
    res.status(403).json({ error: 'Access denied. Business account required.' });
    return;
  }

  next();
}

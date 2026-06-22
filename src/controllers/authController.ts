import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getDb } from '../config/db';
import { User } from '../models/types';
import logger from '../config/logger';

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_change_me_in_production';

/**
 * Register a new user (Admin or Business)
 */
export async function register(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { email, password, role } = req.body;

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const selectedRole = role === 'admin' ? 'admin' : 'business';

  try {
    const db = getDb();
    
    // Check if user already exists
    const existingUser = await db.get('SELECT id FROM users WHERE email = ?', [email]);
    if (existingUser) {
      res.status(409).json({ error: 'A user with this email already exists.' });
      return;
    }

    // Hash the password
    const passwordHash = await bcrypt.hash(password, 10);

    // Insert user
    const result = await db.run(
      'INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)',
      [email, passwordHash, selectedRole]
    );

    const userId = result.lastID!;
    logger.info(`User registered successfully: ID=${userId}, Email=${email}, Role=${selectedRole}`);

    // Generate JWT token
    const token = jwt.sign(
      { id: userId, email, role: selectedRole },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.status(201).json({
      message: 'Registration successful.',
      token,
      user: {
        id: userId,
        email,
        role: selectedRole,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Login user and return JWT token
 */
export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { email, password } = req.body;

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  try {
    const db = getDb();
    
    // Find user
    const user = await db.get<User>('SELECT * FROM users WHERE email = ?', [email]);
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    // Verify password
    const passwordMatch = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatch) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    logger.info(`User logged in successfully: ID=${user.id}, Email=${email}`);

    // Check if business profile exists to return in payload
    const business = await db.get('SELECT id FROM businesses WHERE user_id = ?', [user.id]);

    // Generate JWT token
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.status(200).json({
      message: 'Login successful.',
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        ...(business && { businessId: business.id }),
      },
    });
  } catch (error) {
    next(error);
  }
}

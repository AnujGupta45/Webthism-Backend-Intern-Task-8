import { open, Database } from 'sqlite';
import sqlite3 from 'sqlite3';
import bcrypt from 'bcryptjs';
import logger from './logger';

let db: Database<sqlite3.Database, sqlite3.Statement>;

export async function initDb(dbPath: string = './database.sqlite'): Promise<Database<sqlite3.Database, sqlite3.Statement>> {
  logger.info(`Initializing SQLite database at: ${dbPath}`);
  
  db = await open({
    filename: dbPath,
    driver: sqlite3.Database
  });

  // Enable foreign keys
  await db.run('PRAGMA foreign_keys = ON;');

  // Create Users table
  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'business',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Create Businesses table
  await db.exec(`
    CREATE TABLE IF NOT EXISTS businesses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT,
      categories TEXT NOT NULL, -- JSON array of strings
      tags TEXT NOT NULL,       -- JSON array of strings
      location TEXT NOT NULL,
      email TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  // Create Leads table
  await db.exec(`
    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      description TEXT NOT NULL,
      location TEXT NOT NULL,
      budget REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending', -- pending, categorized, matched, closed
      category TEXT,
      tags TEXT, -- JSON array of strings
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Create Lead Matches table
  await db.exec(`
    CREATE TABLE IF NOT EXISTS lead_matches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL,
      business_id INTEGER NOT NULL,
      match_score REAL NOT NULL,
      sent_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(lead_id) REFERENCES leads(id) ON DELETE CASCADE,
      FOREIGN KEY(business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );
  `);

  // Create Jobs table for the background worker
  await db.exec(`
    CREATE TABLE IF NOT EXISTS jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      payload TEXT NOT NULL, -- JSON string
      status TEXT NOT NULL DEFAULT 'pending', -- pending, processing, completed, failed
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 3,
      error_message TEXT,
      run_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Seed default admin user
  const adminEmail = 'admin@leadgen.com';
  const existingAdmin = await db.get('SELECT id FROM users WHERE email = ?', [adminEmail]);
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash('adminpassword', 10);
    await db.run(
      'INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)',
      [adminEmail, passwordHash, 'admin']
    );
    logger.info(`Seeded default admin user: email=${adminEmail}, password=adminpassword`);
  }

  logger.info('Database tables initialized successfully.');
  return db;
}

export function getDb(): Database<sqlite3.Database, sqlite3.Statement> {
  if (!db) {
    throw new Error('Database not initialized. Please call initDb() first.');
  }
  return db;
}

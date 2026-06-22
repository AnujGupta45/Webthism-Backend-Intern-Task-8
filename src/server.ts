import dotenv from 'dotenv';
// Load environment variables first
dotenv.config();

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import { initDb } from './config/db';
import { jobQueue } from './services/jobProcessor';
import apiRouter from './routes/api';
import { globalLimiter } from './middleware/rateLimiter';
import { errorHandler } from './middleware/errorHandler';
import logger from './config/logger';

const app = express();

// ==========================================
// Middleware Registration
// ==========================================
app.use(helmet()); // Sets security-related HTTP headers
app.use(cors());   // Enables CORS

// Custom HTTP request logger via Morgan and Winston
const morganFormat = process.env.NODE_ENV === 'production' ? 'combined' : 'dev';
app.use(
  morgan(morganFormat, {
    stream: {
      write: (message: string) => logger.http(message.trim()),
    },
  })
);

app.use(express.json()); // Parses incoming requests with JSON payloads

// Apply rate limiting to all requests
app.use(globalLimiter);

// ==========================================
// Endpoint Routes
// ==========================================
app.use('/api', apiRouter);

// Health check endpoint
app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Centralized error handling middleware (must be registered last)
app.use(errorHandler);

// ==========================================
if (process.env.NODE_ENV !== 'test') {
  const port = process.env.PORT || 3000;
  const dbPath = process.env.DATABASE_PATH || './database.sqlite';
  
  initDb(dbPath)
    .then(() => {
      // Start the database-backed job runner polling loop
      jobQueue.startWorker();
      
      app.listen(port, () => {
        logger.info(`Lead Generation Service API listening on port ${port} in ${process.env.NODE_ENV || 'development'} mode.`);
        logger.info(`Database and Background Job worker initialized successfully.`);
      });
    })
    .catch((err) => {
      logger.error('Failed to bootstrap server due to database error:', err);
      process.exit(1);
    });

  // Graceful shutdown
  const shutdown = async () => {
    logger.info('Shutting down server gracefully...');
    jobQueue.stopWorker();
    // Wait a brief moment for any active job to finalize and exit
    setTimeout(() => {
      logger.info('Process terminated.');
      process.exit(0);
    }, 1000);
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

export default app;
export { app };

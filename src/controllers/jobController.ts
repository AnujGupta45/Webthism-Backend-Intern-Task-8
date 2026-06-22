import { Request, Response, NextFunction } from 'express';
import { getDb } from '../config/db';
import { jobQueue } from '../services/jobProcessor';

/**
 * Get status of the background job queue [Admin Only]
 */
export async function getQueueStatus(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const db = getDb();

    // 1. Get aggregate queue counts
    const queueStats = await jobQueue.getQueueStats();

    // 2. Fetch the 15 most recent jobs (all statuses)
    const recentJobs = await db.all(
      `SELECT id, type, status, attempts, max_attempts, error_message, run_at, created_at, updated_at
       FROM jobs 
       ORDER BY created_at DESC 
       LIMIT 15`
    );

    // 3. Count failures that need attention
    const activeFailuresRes = await db.get<{ count: number }>(
      "SELECT COUNT(*) as count FROM jobs WHERE status = 'failed'"
    );
    const failedJobsCount = activeFailuresRes?.count || 0;

    res.status(200).json({
      workerStatus: 'running',
      queueStats,
      failedJobsCount,
      recentJobs: recentJobs.map(job => ({
        ...job,
        payload: undefined, // Hide raw JSON payloads to keep output concise
      })),
    });
  } catch (error) {
    next(error);
  }
}

import { getDb } from '../config/db';
import logger from '../config/logger';
import { Lead, Business, Job } from '../models/types';
import { autoCategorizeLead } from './categorizationService';
import { sendLeadAlertEmail } from './emailService';

export class JobQueueManager {
  private timer: NodeJS.Timeout | null = null;
  private isProcessing = false;
  private intervalMs: number;

  constructor(intervalMs = 3000) {
    this.intervalMs = intervalMs;
  }

  /**
   * Add a new job to the queue
   */
  async addJob(type: string, payload: object, delaySeconds = 0): Promise<number> {
    const db = getDb();
    const payloadStr = JSON.stringify(payload);
    const runAt = new Date();
    runAt.setSeconds(runAt.getSeconds() + delaySeconds);

    const result = await db.run(
      `INSERT INTO jobs (type, payload, status, run_at, created_at, updated_at) 
       VALUES (?, ?, 'pending', ?, datetime('now'), datetime('now'))`,
      [type, payloadStr, runAt.toISOString()]
    );

    logger.debug(`Queued job #${result.lastID}: type=${type}, run_at=${runAt.toISOString()}`);
    return result.lastID!;
  }

  /**
   * Start the background worker polling
   */
  startWorker(): void {
    if (this.timer) {
      logger.warn('Job worker is already running.');
      return;
    }

    logger.info(`Starting background job worker (polling every ${this.intervalMs}ms)`);
    this.timer = setInterval(() => this.processNextJob(), this.intervalMs);
  }

  /**
   * Stop the background worker
   */
  stopWorker(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
      logger.info('Background job worker stopped.');
    }
  }

  /**
   * Get queue statistics for monitoring
   */
  async getQueueStats() {
    const db = getDb();
    const stats = await db.all(`
      SELECT status, COUNT(*) as count 
      FROM jobs 
      GROUP BY status
    `);
    
    const result: Record<string, number> = {
      pending: 0,
      processing: 0,
      completed: 0,
      failed: 0
    };

    stats.forEach(row => {
      result[row.status] = row.count;
    });

    return result;
  }

  /**
   * Poll and execute the next pending job
   */
  private async processNextJob(): Promise<void> {
    if (this.isProcessing) return; // Prevent concurrent overlap on same tick
    this.isProcessing = true;

    try {
      const db = getDb();

      // Find first pending job that is ready to run
      const job = await db.get<Job>(
        `SELECT * FROM jobs 
         WHERE status = 'pending' AND run_at <= ? 
         ORDER BY run_at ASC LIMIT 1`,
        [new Date().toISOString()]
      );

      if (!job) {
        this.isProcessing = false;
        return;
      }

      // Claim the job atomically using a status update
      const claimResult = await db.run(
        `UPDATE jobs 
         SET status = 'processing', attempts = attempts + 1, updated_at = ? 
         WHERE id = ? AND status = 'pending'`,
        [new Date().toISOString(), job.id]
      );

      if (claimResult.changes === 0) {
        // Job was claimed by another thread/process in the meantime
        this.isProcessing = false;
        return;
      }

      logger.info(`[Job Queue] Processing job #${job.id} (${job.type})`);

      try {
        const payload = JSON.parse(job.payload);
        
        // Execute the handler based on job type
        await this.executeJobHandler(job.type, payload);

        // Mark as completed
        await db.run(
          `UPDATE jobs SET status = 'completed', updated_at = ? WHERE id = ?`,
          [new Date().toISOString(), job.id]
        );
        logger.info(`[Job Queue] Job #${job.id} (${job.type}) completed successfully.`);
      } catch (err: any) {
        logger.error(`[Job Queue] Error executing job #${job.id}: ${err.message}`, err);

        const nextAttempt = job.attempts + 1;
        if (nextAttempt > job.max_attempts) {
          // Permanently failed
          await db.run(
            `UPDATE jobs 
             SET status = 'failed', error_message = ?, updated_at = ? 
             WHERE id = ?`,
            [err.message, new Date().toISOString(), job.id]
          );
          logger.error(`[Job Queue] Job #${job.id} reached max attempts. Marked as failed.`);
        } else {
          // Retry later (exponential backoff: retry in attempts * 10 seconds)
          const retryDelaySeconds = job.attempts * 10;
          const retryTime = new Date();
          retryTime.setSeconds(retryTime.getSeconds() + retryDelaySeconds);

          await db.run(
            `UPDATE jobs 
             SET status = 'pending', error_message = ?, run_at = ?, updated_at = ? 
             WHERE id = ?`,
            [err.message, retryTime.toISOString(), new Date().toISOString(), job.id]
          );
          logger.info(`[Job Queue] Job #${job.id} rescheduled for retry at ${retryTime.toISOString()} (Attempt ${job.attempts}/${job.max_attempts})`);
        }
      }
    } catch (dbErr: any) {
      logger.error(`[Job Queue] Database error during polling: ${dbErr.message}`);
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Router for job executors
   */
  private async executeJobHandler(type: string, payload: any): Promise<void> {
    switch (type) {
      case 'auto_categorize':
        await this.handleAutoCategorize(payload.leadId);
        break;
      case 'match_and_notify':
        await this.handleMatchAndNotify(payload.leadId);
        break;
      case 'send_lead_alert':
        await this.handleSendLeadAlert(payload.matchId);
        break;
      default:
        throw new Error(`Unknown job type: ${type}`);
    }
  }

  /**
   * Job 1: Auto-categorize and tag a newly submitted lead
   */
  private async handleAutoCategorize(leadId: number): Promise<void> {
    const db = getDb();
    const lead = await db.get<Lead>('SELECT * FROM leads WHERE id = ?', [leadId]);
    if (!lead) {
      throw new Error(`Lead with ID ${leadId} not found.`);
    }

    logger.info(`[Job auto_categorize] Processing lead description for ID ${leadId}`);
    
    // Categorize
    const classification = autoCategorizeLead(lead.description);
    
    // Update Lead in DB
    await db.run(
      `UPDATE leads 
       SET category = ?, tags = ?, status = 'categorized' 
       WHERE id = ?`,
      [classification.category, JSON.stringify(classification.tags), leadId]
    );

    logger.info(`[Job auto_categorize] Lead #${leadId} categorized as "${classification.category}" with tags: ${classification.tags.join(', ')}`);

    // Queue next step: Match and Notify
    await this.addJob('match_and_notify', { leadId });
  }

  /**
   * Job 2: Find compatible businesses and queue alert jobs
   */
  private async handleMatchAndNotify(leadId: number): Promise<void> {
    const db = getDb();
    
    // Fetch categorized lead details
    const lead = await db.get<Lead>('SELECT * FROM leads WHERE id = ?', [leadId]);
    if (!lead) {
      throw new Error(`Lead with ID ${leadId} not found.`);
    }

    if (lead.status !== 'categorized') {
      logger.warn(`[Job match_and_notify] Lead #${leadId} has status "${lead.status}", expected "categorized". Proceeding anyway.`);
    }

    // Get all active businesses
    const businesses = await db.all<Business[]>('SELECT * FROM businesses WHERE status = "active"');
    
    let matchCount = 0;

    for (const biz of businesses) {
      // 1. Check category compatibility
      const bizCategories: string[] = JSON.parse(biz.categories);
      if (!bizCategories.includes(lead.category || '')) {
        continue; // No category match
      }

      // 2. Score the match
      let score = 50; // Base score for matching category

      // Location matching (Case insensitive, remote friendly)
      const bizLocation = biz.location.toLowerCase();
      const leadLocation = lead.location.toLowerCase();
      
      if (bizLocation === leadLocation || bizLocation === 'remote' || bizLocation === 'national') {
        score += 30; // Strong location match
      } else if (bizLocation.includes(leadLocation) || leadLocation.includes(bizLocation)) {
        score += 15; // Partial location match
      }

      // Tags matching
      const bizTags: string[] = JSON.parse(biz.tags);
      const leadTags: string[] = lead.tags ? JSON.parse(lead.tags) : [];
      
      let tagMatches = 0;
      for (const tag of leadTags) {
        if (bizTags.includes(tag)) {
          tagMatches++;
          score += 10; // +10 for each matching tag
        }
      }

      // Cap tag matches score at 30 points
      const tagBonus = Math.min(tagMatches * 10, 30);
      score = score - (tagMatches * 10) + tagBonus;

      // 3. Keep matches that meet a quality threshold (e.g. >= 60 points)
      if (score >= 60) {
        // Record match
        const result = await db.run(
          `INSERT INTO lead_matches (lead_id, business_id, match_score, created_at)
           VALUES (?, ?, ?, datetime('now'))`,
          [leadId, biz.id, score]
        );

        const matchId = result.lastID!;
        
        // Queue email notification job for this business match
        await this.addJob('send_lead_alert', { matchId });
        matchCount++;
      }
    }

    // Update lead status to matched (if matches found) or remains categorized
    const finalStatus = matchCount > 0 ? 'matched' : 'categorized';
    await db.run('UPDATE leads SET status = ? WHERE id = ?', [finalStatus, leadId]);
    
    logger.info(`[Job match_and_notify] Created ${matchCount} matches for Lead #${leadId}. Status updated to "${finalStatus}".`);
  }

  /**
   * Job 3: Send email notification to a business about a matched lead
   */
  private async handleSendLeadAlert(matchId: number): Promise<void> {
    const db = getDb();
    
    // Fetch match details along with Lead and Business info
    const matchDetails = await db.get<{
      lead_id: number;
      business_id: number;
      business_email: string;
      business_name: string;
      lead_name: string;
      lead_email: string;
      lead_phone: string;
      lead_description: string;
      lead_location: string;
      lead_budget: number;
      lead_category: string;
      lead_tags: string;
    }>(
      `SELECT 
        lm.lead_id, lm.business_id,
        b.email as business_email, b.name as business_name,
        l.name as lead_name, l.email as lead_email, l.phone as lead_phone,
        l.description as lead_description, l.location as lead_location,
        l.budget as lead_budget, l.category as lead_category, l.tags as lead_tags
       FROM lead_matches lm
       JOIN businesses b ON lm.business_id = b.id
       JOIN leads l ON lm.lead_id = l.id
       WHERE lm.id = ?`,
      [matchId]
    );

    if (!matchDetails) {
      throw new Error(`Match record with ID ${matchId} not found.`);
    }

    // Assemble a Lead object for the email sender helper
    const lead: Lead = {
      id: matchDetails.lead_id,
      name: matchDetails.lead_name,
      email: matchDetails.lead_email,
      phone: matchDetails.lead_phone,
      description: matchDetails.lead_description,
      location: matchDetails.lead_location,
      budget: matchDetails.lead_budget,
      status: 'matched',
      category: matchDetails.lead_category,
      tags: matchDetails.lead_tags,
      created_at: '',
    };

    logger.info(`[Job send_lead_alert] Dispatching email alert for Match #${matchId} to ${matchDetails.business_email}`);
    
    // Trigger the email transmission
    const success = await sendLeadAlertEmail(
      matchDetails.business_email,
      matchDetails.business_name,
      lead
    );

    if (!success) {
      throw new Error(`Failed to send email to ${matchDetails.business_email}`);
    }

    // Update match record with sent timestamp
    await db.run(
      `UPDATE lead_matches SET sent_at = datetime('now') WHERE id = ?`,
      [matchId]
    );
    
    logger.info(`[Job send_lead_alert] Email alert recorded successfully for Match #${matchId}.`);
  }
}

// Export a singleton instance of the manager
export const jobQueue = new JobQueueManager();
export default jobQueue;

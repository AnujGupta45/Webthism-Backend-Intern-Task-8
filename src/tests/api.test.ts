import supertest from 'supertest';
import { app } from '../server';
import { initDb, getDb } from '../config/db';
import { jobQueue } from '../services/jobProcessor';
import fs from 'fs';
import path from 'path';

const testDbPath = path.join(__dirname, 'database.test.sqlite');

describe('Lead Generation Service API Integration Tests', () => {
  let token: string;
  let adminToken: string;
  let businessId: number;
  let leadId: number;

  beforeAll(async () => {
    // Ensure clean environment
    if (fs.existsSync(testDbPath)) {
      try {
        fs.unlinkSync(testDbPath);
      } catch (e) {}
    }
    
    // Initialize DB to test path
    await initDb(testDbPath);
  });

  afterAll(async () => {
    // Close db instance
    const db = getDb();
    await db.close();
    
    // Clean up test file
    if (fs.existsSync(testDbPath)) {
      try {
        fs.unlinkSync(testDbPath);
      } catch (e) {}
    }
  });

  // ==========================================
  // Authentication Tests
  // ==========================================
  describe('Auth Operations', () => {
    it('should register a new business user account', async () => {
      const res = await supertest(app)
        .post('/api/auth/register')
        .send({
          email: 'testbusiness@leadgen.com',
          password: 'securepassword123',
          role: 'business',
        });

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('token');
      expect(res.body.user.role).toBe('business');
    });

    it('should login and return a valid JWT token', async () => {
      const res = await supertest(app)
        .post('/api/auth/login')
        .send({
          email: 'testbusiness@leadgen.com',
          password: 'securepassword123',
        });

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('token');
      token = res.body.token; // Save for authenticated requests
    });

    it('should log in as seed admin user using default credentials', async () => {
      const res = await supertest(app)
        .post('/api/auth/login')
        .send({
          email: 'admin@leadgen.com',
          password: 'adminpassword',
        });

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('token');
      adminToken = res.body.token; // Save for admin endpoints
    });
  });

  // ==========================================
  // Business Profile Operations
  // ==========================================
  describe('Business Profile Operations', () => {
    it('should create a business profile with target categories and locations', async () => {
      const res = await supertest(app)
        .post('/api/businesses')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Apex Web agency',
          description: 'Custom React & Node.js software developers',
          categories: ['Web Development'],
          tags: ['web-development', 'react', 'coding', 'app'],
          location: 'New York',
          email: 'contact@apexweb.com',
        });

      expect(res.status).toBe(201);
      expect(res.body.business).toHaveProperty('id');
      businessId = res.body.business.id;
    });

    it('should retrieve business profile details by ID', async () => {
      const res = await supertest(app)
        .get(`/api/businesses/${businessId}`)
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.name).toBe('Apex Web agency');
      expect(res.body.categories).toContain('Web Development');
    });
  });

  // ==========================================
  // Lead Submission & Management Operations
  // ==========================================
  describe('Lead Operations', () => {
    it('should accept lead submissions publicly and return status 202', async () => {
      const res = await supertest(app)
        .post('/api/leads')
        .send({
          name: 'Jane Doe',
          email: 'jane@startup.com',
          phone: '+1-555-0199',
          description: 'Need a custom responsive website built in React with standard SEO integration',
          location: 'New York',
          budget: 4500,
        });

      expect(res.status).toBe(202);
      expect(res.body.lead.status).toBe('pending');
      leadId = res.body.lead.id;
    });

    it('should fetch lead details and confirm it is initially pending', async () => {
      const res = await supertest(app)
        .get(`/api/leads/${leadId}`)
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('pending');
      expect(res.body.category).toBeNull();
    });

    it('should execute queued background categorization and matching tasks', async () => {
      const db = getDb();
      
      // Wait for the scheduled 1-second delay to elapse so the job becomes ready to run
      await new Promise((resolve) => setTimeout(resolve, 1100));
      
      // 1. Trigger the auto_categorize job manually from the database queue
      const categorizeJob = await db.get(
        "SELECT * FROM jobs WHERE type = 'auto_categorize' AND status = 'pending'"
      );
      expect(categorizeJob).toBeDefined();

      // Trigger queue processing tick
      // @ts-ignore (Accessing private method for test verification)
      await jobQueue.processNextJob();

      // Verify lead is categorized as Web Development
      const leadAfter = await db.get('SELECT * FROM leads WHERE id = ?', [leadId]);
      expect(leadAfter.status).toBe('categorized');
      expect(leadAfter.category).toBe('Web Development');

      // 2. Trigger the match_and_notify job created by the categorization job
      // Trigger queue processing tick
      // @ts-ignore
      await jobQueue.processNextJob();

      // Verify matching was performed and lead status is updated to 'matched'
      const leadAfterMatch = await db.get('SELECT * FROM leads WHERE id = ?', [leadId]);
      expect(leadAfterMatch.status).toBe('matched');

      // 3. Trigger the email alert job created by the matcher
      // Trigger queue processing tick
      // @ts-ignore
      await jobQueue.processNextJob();

      // Verify email job is completed
      const alertJob = await db.get(
        "SELECT status FROM jobs WHERE type = 'send_lead_alert' ORDER BY id DESC LIMIT 1"
      );
      expect(alertJob.status).toBe('completed');
    }, 15000);

    it('should allow business to view their lead matches with matching scores', async () => {
      const res = await supertest(app)
        .get('/api/businesses/matches')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBeGreaterThan(0);
      expect(res.body[0].lead_id).toBe(leadId);
      expect(res.body[0].match_score).toBeGreaterThanOrEqual(60);
      expect(res.body[0].sent_at).not.toBeNull();
    });

    it('should query lists of leads with filters', async () => {
      const res = await supertest(app)
        .get('/api/leads?category=Web+Development')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.leads.length).toBeGreaterThan(0);
      expect(res.body.leads[0].category).toBe('Web Development');
    });
  });

  // ==========================================
  // Administration & Monitoring Operations
  // ==========================================
  describe('Admin Operations', () => {
    it('should block non-admin accounts from calling analytics summary', async () => {
      const res = await supertest(app)
        .get('/api/analytics/summary')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(403);
    });

    it('should return analytics metrics for admin user', async () => {
      const res = await supertest(app)
        .get('/api/analytics/summary')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.summary.totalLeads).toBe(1);
      expect(res.body.summary.totalBusinesses).toBe(1);
      expect(res.body.budgetAnalytics.averageBudget).toBe(4500);
    });

    it('should return job queue monitoring status for admin user', async () => {
      const res = await supertest(app)
        .get('/api/jobs/status')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.workerStatus).toBe('running');
      expect(res.body.queueStats.completed).toBe(3); // auto_categorize, match_and_notify, send_lead_alert
    });
  });
});

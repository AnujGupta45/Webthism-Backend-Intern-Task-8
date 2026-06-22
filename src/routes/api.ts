import { Router } from 'express';
import { authenticateToken, requireAdmin, requireBusiness } from '../middleware/auth';
import { authLimiter, leadSubmissionLimiter } from '../middleware/rateLimiter';
import * as authController from '../controllers/authController';
import * as leadController from '../controllers/leadController';
import * as businessController from '../controllers/businessController';
import * as analyticsController from '../controllers/analyticsController';
import * as jobController from '../controllers/jobController';

const router = Router();

// ==========================================
// Authentication Routes (Rate-Limited)
// ==========================================
router.post('/auth/register', authLimiter, authController.register);
router.post('/auth/login', authLimiter, authController.login);

// ==========================================
// Lead Capture & Management Routes
// ==========================================
// Public lead submission
router.post('/leads', leadSubmissionLimiter, leadController.createLead);

// Authenticated Lead management
router.get('/leads', authenticateToken, requireBusiness, leadController.listLeads);
router.get('/leads/:id', authenticateToken, requireBusiness, leadController.getLead);
router.patch('/leads/:id', authenticateToken, requireAdmin, leadController.updateLead);
router.delete('/leads/:id', authenticateToken, requireAdmin, leadController.deleteLead);
router.post('/leads/:id/categorize', authenticateToken, requireAdmin, leadController.categorizeLead);

// ==========================================
// Business Profile Routes
// ==========================================
// Matches endpoint (must be BEFORE /businesses/:id to avoid parameter hijacking)
router.get('/businesses/matches', authenticateToken, requireBusiness, businessController.getLeadMatches);

// Profile management
router.post('/businesses', authenticateToken, requireBusiness, businessController.createProfile);
router.get('/businesses/:id', authenticateToken, businessController.getProfile);
router.put('/businesses/:id', authenticateToken, requireBusiness, businessController.updateProfile);

// ==========================================
// Administrative & Monitoring Routes
// ==========================================
router.get('/analytics/summary', authenticateToken, requireAdmin, analyticsController.getSummary);
router.get('/jobs/status', authenticateToken, requireAdmin, jobController.getQueueStatus);

export default router;

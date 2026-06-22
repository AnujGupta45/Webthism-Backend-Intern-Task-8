import { Request, Response, NextFunction } from 'express';
import { getDb } from '../config/db';

/**
 * Get service analytics summary [Admin Only]
 */
export async function getSummary(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const db = getDb();

    // 1. Total leads count
    const totalLeadsRes = await db.get<{ count: number }>('SELECT COUNT(*) as count FROM leads');
    const totalLeads = totalLeadsRes?.count || 0;

    // 2. Leads by status
    const leadsByStatus = await db.all<{ status: string; count: number }[]>(
      'SELECT status, COUNT(*) as count FROM leads GROUP BY status'
    );

    // 3. Leads by category
    const leadsByCategory = await db.all<{ category: string; count: number }[]>(
      'SELECT category, COUNT(*) as count FROM leads WHERE category IS NOT NULL GROUP BY category'
    );

    // 4. Total business accounts
    const totalBusinessesRes = await db.get<{ count: number }>(
      "SELECT COUNT(*) as count FROM users WHERE role = 'business'"
    );
    const totalBusinesses = totalBusinessesRes?.count || 0;

    // 5. Active business profiles
    const activeProfilesRes = await db.get<{ count: number }>(
      "SELECT COUNT(*) as count FROM businesses WHERE status = 'active'"
    );
    const activeProfiles = activeProfilesRes?.count || 0;

    // 6. Match metrics
    const totalMatchesRes = await db.get<{ count: number }>('SELECT COUNT(*) as count FROM lead_matches');
    const totalMatches = totalMatchesRes?.count || 0;

    const sentAlertsRes = await db.get<{ count: number }>(
      'SELECT COUNT(*) as count FROM lead_matches WHERE sent_at IS NOT NULL'
    );
    const sentAlerts = sentAlertsRes?.count || 0;

    // 7. Budget summary stats
    const budgetStatsRes = await db.get<{ avg_budget: number; max_budget: number; min_budget: number }>(
      'SELECT AVG(budget) as avg_budget, MAX(budget) as max_budget, MIN(budget) as min_budget FROM leads'
    );

    // 8. Recent 5 leads
    const recentLeads = await db.all(
      'SELECT id, name, category, budget, status, created_at FROM leads ORDER BY created_at DESC LIMIT 5'
    );

    // Format metrics into response
    res.status(200).json({
      summary: {
        totalLeads,
        totalBusinesses,
        activeBusinessProfiles: activeProfiles,
        totalMatchesCreated: totalMatches,
        emailAlertsDispatched: sentAlerts,
        matchRatePercentage: totalLeads > 0 ? ((totalMatches / totalLeads) * 100).toFixed(1) : '0.0',
      },
      budgetAnalytics: {
        averageBudget: budgetStatsRes?.avg_budget ? parseFloat(budgetStatsRes.avg_budget.toFixed(2)) : 0,
        maxBudget: budgetStatsRes?.max_budget || 0,
        minBudget: budgetStatsRes?.min_budget || 0,
      },
      statusDistribution: leadsByStatus,
      categoryDistribution: leadsByCategory,
      recentLeads,
    });
  } catch (error) {
    next(error);
  }
}

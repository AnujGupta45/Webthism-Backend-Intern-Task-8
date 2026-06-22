import { Request, Response, NextFunction } from 'express';
import { getDb } from '../config/db';
import { Lead } from '../models/types';
import { jobQueue } from '../services/jobProcessor';
import logger from '../config/logger';
import { autoCategorizeLead } from '../services/categorizationService';

/**
 * Submit a new lead [Public Endpoint]
 */
export async function createLead(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { name, email, phone, description, location, budget } = req.body;

  if (!name || !email || !phone || !description || !location || budget === undefined) {
    res.status(400).json({ error: 'Name, email, phone, description, location, and budget are required.' });
    return;
  }

  const parsedBudget = parseFloat(budget);
  if (isNaN(parsedBudget) || parsedBudget <= 0) {
    res.status(400).json({ error: 'Budget must be a positive number.' });
    return;
  }

  try {
    const db = getDb();
    
    // Insert new lead (initially pending)
    const result = await db.run(
      `INSERT INTO leads (name, email, phone, description, location, budget, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', datetime('now'))`,
      [name, email, phone, description, location, parsedBudget]
    );

    const leadId = result.lastID!;
    logger.info(`Lead submitted: ID=${leadId}, Name=${name}, Location=${location}, Budget=$${parsedBudget}`);

    // Queue asynchronous background job to auto-categorize, match, and notify businesses
    // Delaying by 1 second to showcase queueing in action
    await jobQueue.addJob('auto_categorize', { leadId }, 1);

    res.status(202).json({
      message: 'Lead received and queued for categorization and matching.',
      lead: {
        id: leadId,
        name,
        email,
        phone,
        description,
        location,
        budget: parsedBudget,
        status: 'pending',
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * List leads with filtering, search, and pagination [Authenticated]
 */
export async function listLeads(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { category, status, location, limit = '20', offset = '0' } = req.query;

  const parsedLimit = parseInt(limit as string);
  const parsedOffset = parseInt(offset as string);

  try {
    const db = getDb();
    
    let query = 'SELECT * FROM leads WHERE 1=1';
    const params: any[] = [];

    if (category) {
      query += ' AND category = ?';
      params.push(category);
    }
    if (status) {
      query += ' AND status = ?';
      params.push(status);
    }
    if (location) {
      query += ' AND location LIKE ?';
      params.push(`%${location}%`);
    }

    // Count total matches for pagination metadata
    const countQuery = query.replace('SELECT *', 'SELECT COUNT(*) as total');
    const totalResult = await db.get<{ total: number }>(countQuery, params);
    const total = totalResult?.total || 0;

    // Fetch matching rows
    query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(parsedLimit, parsedOffset);

    const leads = await db.all<Lead[]>(query, params);
    
    // Parse tags JSON string
    const formattedLeads = leads.map(lead => ({
      ...lead,
      tags: lead.tags ? JSON.parse(lead.tags) : [],
    }));

    res.status(200).json({
      leads: formattedLeads,
      pagination: {
        total,
        limit: parsedLimit,
        offset: parsedOffset,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get lead details by ID [Authenticated]
 */
export async function getLead(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { id } = req.params;

  try {
    const db = getDb();
    const lead = await db.get<Lead>('SELECT * FROM leads WHERE id = ?', [id]);

    if (!lead) {
      res.status(404).json({ error: 'Lead not found.' });
      return;
    }

    res.status(200).json({
      ...lead,
      tags: lead.tags ? JSON.parse(lead.tags) : [],
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Update lead details/status [Admin Only]
 */
export async function updateLead(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { id } = req.params;
  const { name, email, phone, description, location, budget, status, category, tags } = req.body;

  try {
    const db = getDb();
    const lead = await db.get<Lead>('SELECT * FROM leads WHERE id = ?', [id]);

    if (!lead) {
      res.status(404).json({ error: 'Lead not found.' });
      return;
    }

    const updatedName = name || lead.name;
    const updatedEmail = email || lead.email;
    const updatedPhone = phone || lead.phone;
    const updatedDesc = description || lead.description;
    const updatedLoc = location || lead.location;
    const updatedBudget = budget !== undefined ? parseFloat(budget) : lead.budget;
    const updatedStatus = status || lead.status;
    const updatedCategory = category !== undefined ? category : lead.category;
    const updatedTags = tags !== undefined ? JSON.stringify(tags) : lead.tags;

    await db.run(
      `UPDATE leads 
       SET name = ?, email = ?, phone = ?, description = ?, location = ?, budget = ?, status = ?, category = ?, tags = ?
       WHERE id = ?`,
      [
        updatedName,
        updatedEmail,
        updatedPhone,
        updatedDesc,
        updatedLoc,
        updatedBudget,
        updatedStatus,
        updatedCategory,
        updatedTags,
        id,
      ]
    );

    logger.info(`Lead updated: ID=${id}`);

    res.status(200).json({
      message: 'Lead updated successfully.',
      lead: {
        id: parseInt(id),
        name: updatedName,
        email: updatedEmail,
        phone: updatedPhone,
        description: updatedDesc,
        location: updatedLoc,
        budget: updatedBudget,
        status: updatedStatus,
        category: updatedCategory,
        tags: tags || (lead.tags ? JSON.parse(lead.tags) : []),
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete a lead from the system [Admin Only]
 */
export async function deleteLead(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { id } = req.params;

  try {
    const db = getDb();
    const result = await db.run('DELETE FROM leads WHERE id = ?', [id]);

    if (result.changes === 0) {
      res.status(404).json({ error: 'Lead not found.' });
      return;
    }

    logger.info(`Lead deleted: ID=${id}`);
    res.status(200).json({ message: 'Lead deleted successfully.' });
  } catch (error) {
    next(error);
  }
}

/**
 * Manually trigger lead categorization and matching [Admin Only]
 */
export async function categorizeLead(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { id } = req.params;
  const { category, tags } = req.body; // Optional manual overrides

  try {
    const db = getDb();
    const lead = await db.get<Lead>('SELECT * FROM leads WHERE id = ?', [id]);

    if (!lead) {
      res.status(404).json({ error: 'Lead not found.' });
      return;
    }

    let finalCategory = category;
    let finalTags = tags;

    if (!category) {
      // Run automatic classification
      const result = autoCategorizeLead(lead.description);
      finalCategory = result.category;
      finalTags = result.tags;
    }

    // Save categorization back to Lead
    await db.run(
      `UPDATE leads 
       SET category = ?, tags = ?, status = 'categorized' 
       WHERE id = ?`,
      [finalCategory, JSON.stringify(finalTags), id]
    );

    // Queue matchmaking immediately
    await jobQueue.addJob('match_and_notify', { leadId: parseInt(id) });
    
    logger.info(`Lead manually categorized: ID=${id}, Category=${finalCategory}`);

    res.status(200).json({
      message: 'Lead categorization completed and matchmaking job queued.',
      lead: {
        id: lead.id,
        category: finalCategory,
        tags: finalTags,
        status: 'categorized',
      },
    });
  } catch (error) {
    next(error);
  }
}

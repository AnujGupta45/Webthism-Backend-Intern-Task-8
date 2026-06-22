import { Response, NextFunction } from 'express';
import { getDb } from '../config/db';
import { AuthRequest, Business } from '../models/types';
import logger from '../config/logger';

/**
 * Create a business profile for the authenticated user
 */
export async function createProfile(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const userId = req.user?.id;
  const { name, description, categories, tags, location, email } = req.body;

  if (!userId) {
    res.status(401).json({ error: 'Unauthorized.' });
    return;
  }

  if (!name || !categories || !location || !email) {
    res.status(400).json({ error: 'Name, categories, location, and contact email are required.' });
    return;
  }

  if (!Array.isArray(categories) || !Array.isArray(tags)) {
    res.status(400).json({ error: 'Categories and tags must be arrays.' });
    return;
  }

  try {
    const db = getDb();
    
    // Check if user already has a business profile
    const existingProfile = await db.get('SELECT id FROM businesses WHERE user_id = ?', [userId]);
    if (existingProfile) {
      res.status(409).json({ error: 'Business profile already exists for this account.' });
      return;
    }

    const categoriesStr = JSON.stringify(categories);
    const tagsStr = JSON.stringify(tags);

    const result = await db.run(
      `INSERT INTO businesses (user_id, name, description, categories, tags, location, email, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active', datetime('now'))`,
      [userId, name, description || '', categoriesStr, tagsStr, location, email]
    );

    const bizId = result.lastID!;
    logger.info(`Business profile created: ID=${bizId}, Name=${name}, UserID=${userId}`);

    res.status(201).json({
      message: 'Business profile created successfully.',
      business: {
        id: bizId,
        user_id: userId,
        name,
        description,
        categories,
        tags,
        location,
        email,
        status: 'active',
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get profile details by business ID
 */
export async function getProfile(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const { id } = req.params;

  try {
    const db = getDb();
    const business = await db.get<Business>('SELECT * FROM businesses WHERE id = ?', [id]);
    
    if (!business) {
      res.status(404).json({ error: 'Business profile not found.' });
      return;
    }

    res.status(200).json({
      ...business,
      categories: JSON.parse(business.categories),
      tags: JSON.parse(business.tags),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Update business profile details
 */
export async function updateProfile(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const { id } = req.params;
  const userId = req.user?.id;
  const userRole = req.user?.role;
  const { name, description, categories, tags, location, email, status } = req.body;

  try {
    const db = getDb();
    const business = await db.get<Business>('SELECT * FROM businesses WHERE id = ?', [id]);
    
    if (!business) {
      res.status(404).json({ error: 'Business profile not found.' });
      return;
    }

    // Authorization check: User must own the profile OR be an Admin
    if (business.user_id !== userId && userRole !== 'admin') {
      res.status(403).json({ error: 'Access denied. You do not own this business profile.' });
      return;
    }

    const updatedCategories = categories ? JSON.stringify(categories) : business.categories;
    const updatedTags = tags ? JSON.stringify(tags) : business.tags;
    const updatedName = name || business.name;
    const updatedDesc = description !== undefined ? description : business.description;
    const updatedLoc = location || business.location;
    const updatedEmail = email || business.email;
    const updatedStatus = status || business.status;

    await db.run(
      `UPDATE businesses 
       SET name = ?, description = ?, categories = ?, tags = ?, location = ?, email = ?, status = ?
       WHERE id = ?`,
      [updatedName, updatedDesc, updatedCategories, updatedTags, updatedLoc, updatedEmail, updatedStatus, id]
    );

    logger.info(`Business profile updated: ID=${id}`);

    res.status(200).json({
      message: 'Business profile updated successfully.',
      business: {
        id: parseInt(id),
        user_id: business.user_id,
        name: updatedName,
        description: updatedDesc,
        categories: categories || JSON.parse(business.categories),
        tags: tags || JSON.parse(business.tags),
        location: updatedLoc,
        email: updatedEmail,
        status: updatedStatus,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get lead matches for the authenticated business
 */
export async function getLeadMatches(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const userId = req.user?.id;
  const userRole = req.user?.role;

  try {
    const db = getDb();
    
    let businessId: number;

    if (userRole === 'admin') {
      // If admin, they can pass businessId in query or retrieve all matches
      const queryBizId = req.query.businessId;
      if (!queryBizId) {
        // Retrieve all matches across the system
        const matches = await db.all(`
          SELECT 
            lm.id as match_id, lm.match_score, lm.sent_at, lm.created_at as matched_at,
            b.name as business_name, b.id as business_id,
            l.id as lead_id, l.name as lead_name, l.email as lead_email, l.phone as lead_phone,
            l.description as lead_description, l.location as lead_location, l.budget as lead_budget,
            l.category as lead_category, l.tags as lead_tags, l.status as lead_status
          FROM lead_matches lm
          JOIN businesses b ON lm.business_id = b.id
          JOIN leads l ON lm.lead_id = l.id
          ORDER BY lm.created_at DESC
        `);
        
        const formatted = matches.map(m => ({
          ...m,
          lead_tags: m.lead_tags ? JSON.parse(m.lead_tags) : [],
        }));

        res.status(200).json(formatted);
        return;
      }
      businessId = parseInt(queryBizId as string);
    } else {
      // Find business associated with user_id
      const business = await db.get<Business>('SELECT id FROM businesses WHERE user_id = ?', [userId]);
      if (!business) {
        res.status(404).json({ error: 'Business profile not found. Please create a profile first.' });
        return;
      }
      businessId = business.id;
    }

    // Get matches for specific business
    const matches = await db.all(`
      SELECT 
        lm.id as match_id, lm.match_score, lm.sent_at, lm.created_at as matched_at,
        l.id as lead_id, l.name as lead_name, l.email as lead_email, l.phone as lead_phone,
        l.description as lead_description, l.location as lead_location, l.budget as lead_budget,
        l.category as lead_category, l.tags as lead_tags, l.status as lead_status
      FROM lead_matches lm
      JOIN leads l ON lm.lead_id = l.id
      WHERE lm.business_id = ?
      ORDER BY lm.created_at DESC
    `, [businessId]);

    const formattedMatches = matches.map(m => ({
      ...m,
      lead_tags: m.lead_tags ? JSON.parse(m.lead_tags) : [],
    }));

    res.status(200).json(formattedMatches);
  } catch (error) {
    next(error);
  }
}

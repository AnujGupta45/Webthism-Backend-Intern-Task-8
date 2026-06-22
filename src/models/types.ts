export interface User {
  id: number;
  email: string;
  password_hash: string;
  role: 'admin' | 'business';
  created_at: string;
}

export interface Business {
  id: number;
  user_id: number;
  name: string;
  description: string;
  categories: string; // JSON string of string[]
  tags: string;       // JSON string of string[]
  location: string;
  email: string;
  status: 'active' | 'inactive';
  created_at: string;
}

export interface Lead {
  id: number;
  name: string;
  email: string;
  phone: string;
  description: string;
  location: string;
  budget: number;
  status: 'pending' | 'categorized' | 'matched' | 'closed';
  category: string | null;
  tags: string | null; // JSON string of string[] or null
  created_at: string;
}

export interface LeadMatch {
  id: number;
  lead_id: number;
  business_id: number;
  match_score: number;
  sent_at: string | null;
  created_at: string;
}

export interface Job {
  id: number;
  type: 'auto_categorize' | 'match_and_notify' | 'send_lead_alert';
  payload: string; // JSON string
  status: 'pending' | 'processing' | 'completed' | 'failed';
  attempts: number;
  max_attempts: number;
  error_message: string | null;
  run_at: string;
  created_at: string;
  updated_at: string;
}

// Custom request types
import { Request } from 'express';

export interface AuthRequest extends Request {
  user?: {
    id: number;
    email: string;
    role: 'admin' | 'business';
  };
}

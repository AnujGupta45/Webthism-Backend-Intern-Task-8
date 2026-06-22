# Lead Generation Service API - Documentation

This document describes all API endpoints exposed by the Lead Generation Service.

---

## 🔒 Security & Authentication
Authentication is token-based using JSON Web Tokens (JWT).
- To access protected endpoints, supply the JWT in the HTTP header:
  `Authorization: Bearer <your_jwt_token>`
- Some endpoints require specific user roles: `business` or `admin`.

---

## 🚦 Rate Limits
- **Global**: 100 requests per 15 minutes per IP.
- **Authentication (`/api/auth/*`)**: Stricter limit of 15 attempts per 15 minutes per IP.
- **Lead Submission (`POST /api/leads`)**: Limit of 10 submissions per hour per IP (spam mitigation).

---

## 📖 Endpoint Index

### 🔐 Authentication

#### 1. Register User (`POST /api/auth/register`)
Create a new user account.
- **Rate Limit**: Auth rate limiter.
- **Auth Required**: None (Public).
- **Request Body**:
  ```json
  {
    "email": "business_owner@company.com",
    "password": "strongpassword123",
    "role": "business" // "business" or "admin"
  }
  ```
- **Response** (201 Created):
  ```json
  {
    "message": "Registration successful.",
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": 2,
      "email": "business_owner@company.com",
      "role": "business"
    }
  }
  ```

#### 2. User Login (`POST /api/auth/login`)
Login to receive a JWT access token.
- **Rate Limit**: Auth rate limiter.
- **Auth Required**: None (Public).
- **Request Body**:
  ```json
  {
    "email": "business_owner@company.com",
    "password": "strongpassword123"
  }
  ```
- **Response** (200 OK):
  ```json
  {
    "message": "Login successful.",
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": 2,
      "email": "business_owner@company.com",
      "role": "business",
      "businessId": 1 // (included only if business profile is already created)
    }
  }
  ```

---

### 📝 Lead Capture & Management

#### 3. Submit Lead (`POST /api/leads`)
Submit a customer service request.
- **Rate Limit**: Lead submission rate limiter.
- **Auth Required**: None (Public).
- **Request Body**:
  ```json
  {
    "name": "Jane Miller",
    "email": "jane.miller@startup.co",
    "phone": "+1-202-555-0143",
    "description": "Looking for professional cleaners to deep clean our 2,500 sq ft office space over the weekend.",
    "location": "New York",
    "budget": 600
  }
  ```
- **Response** (202 Accepted):
  ```json
  {
    "message": "Lead received and queued for categorization and matching.",
    "lead": {
      "id": 5,
      "name": "Jane Miller",
      "email": "jane.miller@startup.co",
      "phone": "+1-202-555-0143",
      "description": "Looking for professional cleaners to deep clean our 2,500 sq ft office space over the weekend.",
      "location": "New York",
      "budget": 600,
      "status": "pending"
    }
  }
  ```
  *(Upon receipt, the API dispatches an asynchronous background task to auto-categorize and match this lead to business accounts).*

#### 4. List Leads (`GET /api/leads`)
Query, filter, and paginate leads.
- **Auth Required**: Yes (`business` or `admin`).
- **Query Parameters**:
  - `category` (optional): Filter by name (e.g. `Cleaning`, `Plumbing`)
  - `status` (optional): Filter by state (`pending`, `categorized`, `matched`, `closed`)
  - `location` (optional): Case-insensitive partial string search
  - `limit` (optional): Default 20, max 100
  - `offset` (optional): Default 0 for pagination
- **Response** (200 OK):
  ```json
  {
    "leads": [
      {
        "id": 5,
        "name": "Jane Miller",
        "email": "jane.miller@startup.co",
        "phone": "+1-202-555-0143",
        "description": "Looking for professional cleaners...",
        "location": "New York",
        "budget": 600,
        "status": "matched",
        "category": "Cleaning",
        "tags": ["cleaning", "housekeeping", "janitor"],
        "created_at": "2026-06-22 12:28:43"
      }
    ],
    "pagination": {
      "total": 1,
      "limit": 20,
      "offset": 0
    }
  }
  ```

#### 5. Get Lead by ID (`GET /api/leads/:id`)
Retrieve full details of a specific lead.
- **Auth Required**: Yes (`business` or `admin`).
- **Response** (200 OK):
  ```json
  {
    "id": 5,
    "name": "Jane Miller",
    "email": "jane.miller@startup.co",
    "phone": "+1-202-555-0143",
    "description": "Looking for professional cleaners...",
    "location": "New York",
    "budget": 600,
    "status": "matched",
    "category": "Cleaning",
    "tags": ["cleaning", "housekeeping", "janitor"],
    "created_at": "2026-06-22 12:28:43"
  }
  ```

#### 6. Update Lead (`PATCH /api/leads/:id`)
Modify lead attributes or status.
- **Auth Required**: Yes (`admin` only).
- **Request Body** (All fields optional):
  ```json
  {
    "category": "Cleaning",
    "status": "closed",
    "budget": 650,
    "tags": ["cleaning", "office", "janitorial"]
  }
  ```
- **Response** (200 OK):
  ```json
  {
    "message": "Lead updated successfully.",
    "lead": {
      "id": 5,
      "name": "Jane Miller",
      "email": "jane.miller@startup.co",
      "phone": "+1-202-555-0143",
      "description": "Looking for professional cleaners...",
      "location": "New York",
      "budget": 650,
      "status": "closed",
      "category": "Cleaning",
      "tags": ["cleaning", "office", "janitorial"]
    }
  }
  ```

#### 7. Delete Lead (`DELETE /api/leads/:id`)
Remove a lead from the system.
- **Auth Required**: Yes (`admin` only).
- **Response** (200 OK):
  ```json
  {
    "message": "Lead deleted successfully."
  }
  ```

#### 8. Manually Trigger Categorization (`POST /api/leads/:id/categorize`)
Force-run lead categorization and trigger matching immediately.
- **Auth Required**: Yes (`admin` only).
- **Request Body** (optional manual overrides):
  ```json
  {
    "category": "Cleaning",
    "tags": ["deep-cleaning", "janitor"]
  }
  ```
  *(If the body is empty, it runs the auto-classification text analysis algorithm on the description).*
- **Response** (200 OK):
  ```json
  {
    "message": "Lead categorization completed and matchmaking job queued.",
    "lead": {
      "id": 5,
      "category": "Cleaning",
      "tags": ["deep-cleaning", "janitor"],
      "status": "categorized"
    }
  }
  ```

---

### 💼 Business Accounts & Profile Management

#### 9. Create Business Profile (`POST /api/businesses`)
Initialize a business profile for matching.
- **Auth Required**: Yes (`business` role).
- **Request Body**:
  ```json
  {
    "name": "Sparkle Office Cleaners LLC",
    "description": "Corporate commercial and post-construction cleaning service providers.",
    "categories": ["Cleaning"],
    "tags": ["cleaning", "janitorial", "office", "carpet"],
    "location": "New York",
    "email": "b2b@sparklecleaners.com"
  }
  ```
- **Response** (201 Created):
  ```json
  {
    "message": "Business profile created successfully.",
    "business": {
      "id": 1,
      "user_id": 2,
      "name": "Sparkle Office Cleaners LLC",
      "description": "Corporate commercial...",
      "categories": ["Cleaning"],
      "tags": ["cleaning", "janitorial", "office", "carpet"],
      "location": "New York",
      "email": "b2b@sparklecleaners.com",
      "status": "active"
    }
  }
  ```

#### 10. Update Business Profile (`PUT /api/businesses/:id`)
Update matching preferences, tags, or contact data.
- **Auth Required**: Yes (`business` profile owner or `admin`).
- **Request Body** (All fields optional):
  ```json
  {
    "location": "New York & New Jersey",
    "tags": ["cleaning", "janitorial", "commercial", "carpet", "window"]
  }
  ```
- **Response** (200 OK):
  ```json
  {
    "message": "Business profile updated successfully.",
    "business": {
      "id": 1,
      "user_id": 2,
      "name": "Sparkle Office Cleaners LLC",
      "description": "Corporate commercial...",
      "categories": ["Cleaning"],
      "tags": ["cleaning", "janitorial", "commercial", "carpet", "window"],
      "location": "New York & New Jersey",
      "email": "b2b@sparklecleaners.com",
      "status": "active"
    }
  }
  ```

#### 11. Get Matched Leads (`GET /api/businesses/matches`)
Get all lead requests matched to this business.
- **Auth Required**: Yes (`business` or `admin`).
- **Query Parameters**:
  - `businessId` (Admin only): Query matches for a specific business ID.
- **Response** (200 OK):
  ```json
  [
    {
      "match_id": 1,
      "match_score": 100,
      "sent_at": "2026-06-22 12:28:44",
      "matched_at": "2026-06-22 12:28:44",
      "lead_id": 5,
      "lead_name": "Jane Miller",
      "lead_email": "jane.miller@startup.co",
      "lead_phone": "+1-202-555-0143",
      "lead_description": "Looking for professional cleaners...",
      "lead_location": "New York",
      "lead_budget": 600,
      "lead_category": "Cleaning",
      "lead_tags": ["cleaning", "housekeeping", "janitor"],
      "lead_status": "matched"
    }
  ]
  ```

---

### 📊 Administrative Summary & Monitoring

#### 12. Get Analytics Summary (`GET /api/analytics/summary`)
Retrieve summary charts and KPIs.
- **Auth Required**: Yes (`admin` only).
- **Response** (200 OK):
  ```json
  {
    "summary": {
      "totalLeads": 15,
      "totalBusinesses": 8,
      "activeBusinessProfiles": 7,
      "totalMatchesCreated": 34,
      "emailAlertsDispatched": 34,
      "matchRatePercentage": "86.7"
    },
    "budgetAnalytics": {
      "averageBudget": 1245.5,
      "maxBudget": 5000,
      "minBudget": 150
    },
    "statusDistribution": [
      { "status": "matched", "count": 13 },
      { "status": "categorized", "count": 2 }
    ],
    "categoryDistribution": [
      { "category": "Cleaning", "count": 5 },
      { "category": "Plumbing", "count": 4 },
      { "category": "Web Development", "count": 6 }
    ],
    "recentLeads": [
      {
        "id": 5,
        "name": "Jane Miller",
        "category": "Cleaning",
        "budget": 600,
        "status": "matched",
        "created_at": "2026-06-22 12:28:43"
      }
    ]
  }
  ```

#### 13. Get Background Job Worker Status (`GET /api/jobs/status`)
Auditing endpoint for monitoring background task activities.
- **Auth Required**: Yes (`admin` only).
- **Response** (200 OK):
  ```json
  {
    "workerStatus": "running",
    "queueStats": {
      "pending": 0,
      "processing": 0,
      "completed": 45,
      "failed": 1
    },
    "failedJobsCount": 1,
    "recentJobs": [
      {
        "id": 3,
        "type": "send_lead_alert",
        "status": "completed",
        "attempts": 1,
        "max_attempts": 3,
        "error_message": null,
        "run_at": "2026-06-22T06:56:11.231Z",
        "created_at": "2026-06-22 12:28:44",
        "updated_at": "2026-06-22 12:28:44"
      }
    ]
  }
  ```

# Lead Generation Service API

A high-performance, production-ready backend built with **Node.js**, **Express**, **TypeScript**, and **SQLite** for managing business leads.

The platform automatically captures service requests (leads) from users, auto-categorizes them using keyword-based text analysis, performs intelligent matchmaking against registered business parameters (location, category, tags), and notifies compatible businesses via automated email alerts using background processing.

## 🚀 Key Features

- **Lead Capture & Processing**: Asynchronous public endpoint for lead submissions with spam protection.
- **Intelligent Auto-Categorization**: Natural text-matching engine classifying requests (e.g. *Plumbing, Cleaning, Web Development, Landscaping, Painting, Marketing*) and extracting hashtags.
- **Persistent Job Queue**: Custom, database-backed background worker queue ensuring robust retries, exponential backoffs, and status auditing without requiring a Redis database installation.
- **Advanced Matchmaking**: Scoring engine matching leads with compatible businesses by category, location, and tags.
- **Email Notifications**: Automatic HTML email alerts sent to matched businesses via NodeMailer, with zero-config test account fallbacks.
- **Enterprise Security**: Rate limiting (global and route-specific), Helmet security headers, CORS guards, and password hashing via `bcryptjs`.
- **Winston logging**: Structured console and file-based request and error logging.
- **Admin Dashboard**: Analytics aggregator and background queue auditing endpoints.

---

## 🛠️ Tech Stack

- **Core**: Node.js, Express, TypeScript
- **Database**: SQLite3 (Promise-based client `sqlite`)
- **Security**: jsonwebtoken (JWT), bcryptjs, helmet, express-rate-limit, cors
- **Utilities**: nodemailer (Emails), winston (Logging), morgan (HTTP requests logger)
- **Testing**: Jest, Supertest

---

## 📦 Directory Structure

```text
├── dist/                  # Compiled JavaScript (generated on build)
├── logs/                  # Winston log files (combined.log, error.log)
├── src/
│   ├── config/            # Database init & Logger configuration
│   ├── controllers/       # Controller logic (Auth, Leads, Businesses, Analytics, Jobs)
│   ├── middleware/        # JWT Authentication, Rate Limiting, Error handling
│   ├── models/            # TypeScript schemas and interface models
│   ├── routes/            # Centralized API routing paths
│   ├── services/          # Emailer, Auto-Classifier, Job processor services
│   └── tests/             # Jest integration test suite
├── .env.example           # Example environmental variables template
├── API_DOCUMENTATION.md   # Extensive API endpoint definitions
├── DEPLOYMENT.md          # Guide for Heroku/Railway deployment
├── jest.config.js         # Jest test runner setup
├── Procfile               # Heroku process file
├── railway.json           # Railway process file
└── tsconfig.json          # TypeScript compiler configuration
```

---

## ⚙️ Quick Start

### 1. Prerequisites
Ensure you have **Node.js (>= 18)** and **npm** installed on your system.

### 2. Install Dependencies
```bash
npm install
```

### 3. Environment Setup
Copy the example environment file and configure variables:
```bash
cp .env.example .env
```
*(By default, the `.env` is pre-configured for local execution, using SQLite in-memory or file database and nodemailer's mock Ethereal runner. If you have real SMTP mail credentials, update the `SMTP_*` values in `.env` to send live email alerts).*

### 4. Running Local Development Server
To launch the server locally with auto-reload:
```bash
npm run dev
```
The server will boot on port `3000` (or `PORT` specified in your `.env`) and automatically initialize the `database.sqlite` file, seeding a default administrator account.

**Default Seed Credentials:**
- **Admin User**: `admin@leadgen.com`
- **Password**: `adminpassword`

---

## 🧪 Testing

The API uses **Jest** and **Supertest** for automated integration testing. The test suite operates on a isolated temporary database (`database.test.sqlite`) and disables network dependencies (utilizing a local stream email driver), guaranteeing tests are fast and reliable.

To execute the test suite:
```bash
npm test
```

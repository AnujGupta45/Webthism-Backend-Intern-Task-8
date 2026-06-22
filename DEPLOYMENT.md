# Lead Generation Service API - Deployment Guide

This guide explains how to deploy the Lead Generation Service API to production platforms like **Railway** or **Heroku**.

---

## 📋 Environment Variables Checklist

Ensure these variables are configured in your deployment settings:

| Name | Type | Description | Production Example |
| :--- | :--- | :--- | :--- |
| `NODE_ENV` | String | Environment mode | `production` |
| `PORT` | Number | Port binding | `3000` (automatically set by hosts) |
| `JWT_SECRET` | String | JWT Signing Key (Keep private) | `7c89f5...` (generate a secure random hash) |
| `DATABASE_PATH` | String | Path to SQLite database file | `/app/data/database.sqlite` (For Railway volumes) |
| `SMTP_HOST` | String | SMTP Mail Server Host | `smtp.sendgrid.net` |
| `SMTP_PORT` | Number | SMTP Port | `587` |
| `SMTP_USER` | String | SMTP Username | `apikey` |
| `SMTP_PASS` | String | SMTP Password / Key | `SG.your_sendgrid_api_key` |
| `SMTP_FROM` | String | Sender email header | `LeadGen Alerts <alerts@yourdomain.com>` |
| `RATE_LIMIT_WINDOW_MS` | Number | Rate limit window in ms | `900000` (15 minutes) |
| `RATE_LIMIT_MAX` | Number | Max requests per IP per window | `100` |

---

## 🛤️ Deployment to Railway (Recommended)

Railway supports persistent SSD volumes, which makes it the **best and cheapest platform for deploying SQLite apps** because your database is persisted across deploys and app restarts.

### Step 1: Connect GitHub Repository
1. Push your code to a private or public GitHub repository.
2. Go to the [Railway Dashboard](https://railway.app) and click **New Project** -> **Deploy from GitHub repo**.
3. Choose your repository.

### Step 2: Configure Environment Variables
In the Railway project dashboard:
1. Navigate to the **Variables** tab of your service.
2. Click **New Variable** and configure the required environment variables:
   - `NODE_ENV=production`
   - `JWT_SECRET=YOUR_SECURE_JWT_SECRET`
   - `DATABASE_PATH=/app/data/database.sqlite`
   - (Configure `SMTP_*` variables for email sending).

### Step 3: Attach Persistent Volume
Since SQLite is a file-based database, Railway's ephemeral container filesystem will wipe the database on restarts unless a persistent disk is attached:
1. In the Railway dashboard for your service, go to **Settings**.
2. Scroll down to the **Volumes** section and click **Add Volume**.
3. Set the **Mount Path** to exactly `/app/data` (matching `DATABASE_PATH`).
4. Set the size (e.g. `1 GB` or `5 GB` is plenty for millions of lead entries).
5. Deploy/re-deploy the application. Railway will mount the disk, and your database file will be saved permanently.

---

## 🪓 Deployment to Heroku

### ⚠️ Critical Warning about Heroku Ephemeral Storage
Heroku containers use an **ephemeral filesystem**. Every time your dyno restarts, deploys new code, or sleeps (every 24 hours), any file writes to the local directory (including `database.sqlite`) **will be completely deleted**.

If deploying to Heroku, you should configure a persistent SQL addon:
1. Attach the free/paid **Heroku Postgres** addon to your project.
2. Refactor the database connector in `src/config/db.ts` to connect to PostgreSQL (e.g., using `pg` or `knex` package) using the `DATABASE_URL` environment variable supplied by Heroku.

### Step-by-Step Heroku CLI Deploy (SQLite for Testing Only)
If you only need a temporary deploy for verification:
1. Install the Heroku CLI and login:
   ```bash
   heroku login
   ```
2. Create a Heroku App:
   ```bash
   heroku create lead-generation-service-api
   ```
3. Set environment variables:
   ```bash
   heroku config:set NODE_ENV=production JWT_SECRET=your_secret_key
   ```
4. Push to deploy (Heroku will detect `Procfile` and compile TypeScript on build):
   ```bash
   git push heroku main
   ```
5. Open your live application:
   ```bash
   heroku open
   ```

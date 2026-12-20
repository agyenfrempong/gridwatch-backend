# GridWatch GH – Backend API

**Community Power Outage Log & Backup Planner** — CS3139 Web Technologies, End of Semester Project (Question 1)

Student: Agyen-Frempong Kofi Kodua

## Project Overview

GridWatch GH helps communities across Ghana deal with unplanned power outages ("dumsor"). Users log live power status reports for their neighbourhood, confirm reports from their neighbours to make them more reliable, read an area summary to plan work and study, and learn from a Safety & Energy-Saving Tips library. Admins verify or remove false reports, publish official safety advisories, manage the tips library and view platform metrics.

This repository is the **REST API** built with **Node.js (Express)** and **PostgreSQL**. The frontend (HTML, CSS, JavaScript) is in a separate repository.

## Deployment Links

| Part | Link |
|------|------|
| Frontend (GitHub Pages) | https://agyenfrempong.github.io/gridwatch-frontend/ |
| Backend API (Render) | https://gridwatch-backend-jwfq.onrender.com |
| API health check | https://gridwatch-backend-jwfq.onrender.com/api/health |
| Frontend repository | https://github.com/agyenfrempong/gridwatch-frontend |
| Backend repository | https://github.com/agyenfrempong/gridwatch-backend |


## Login Details

| Role | Username (email) | Password |
|------|------------------|----------|
| Regular user | testuser@example.com | password123 |
| Admin | admin@gridwatch.com | Admin@123 |

You can also register a new account from the Sign up page.

## Feature Checklist

### 1. Accounts & Location Profiles
- ✅ User registration and login (passwords hashed with bcrypt, JWT tokens)
- ✅ Set city/suburb/neighbourhood (e.g. East Legon, Madina, Kumasi)
- ✅ Set preferred backup setup (Inverter, Solar, Power Bank, Generator, None)
- ✅ Edit profile details (name, area, backup setup, password)

### 2. Outage & Power Status Feed
- ✅ Post live power status reports with area, status (Power On / Outage / Low Voltage), estimated duration, notes and automatic timestamp
- ✅ Edit and delete your own reports
- ✅ Search by keyword (area or notes)
- ✅ Filter by area, status and recency (last hour, 6 hours, 24 hours, 7 days)
- ✅ Sort by newest or most confirmed; show verified-only reports

### 3. Community Advisories, Tips & Verification
- ✅ Confirm/upvote recent reports (last 24 hours; cannot confirm your own; one confirmation per user)
- ✅ Safety & Energy-Saving Tips section (surge protection, load management, battery care, generator safety, energy saving)
- ✅ Filter tips by category and search them
- ✅ Bookmark tips and view "My bookmarks"
- ✅ Area summary: current status, last 24h counts by status, latest reports and advisories for the user's chosen area

### 4. Admin Moderation & Insights
- ✅ Admin-only actions protected by role check on the server (`requireAdmin` middleware)
- ✅ Verify / unverify reports
- ✅ Remove false or spam reports
- ✅ Publish, edit and delete official safety advisories
- ✅ Add, edit and delete safety tips
- ✅ Platform metrics: total reports, active outage areas, registered users, plus reports in last 24h, verified reports, confirmations, reports by status and most reported areas
- ✅ View users and change user roles

## API Endpoints

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| POST | /api/auth/register | Public | Create account |
| POST | /api/auth/login | Public | Log in, returns JWT |
| GET | /api/auth/me | User | Get my profile |
| PUT | /api/auth/me | User | Update my profile |
| GET | /api/reports | Public | List reports (`q`, `area`, `status`, `hours`, `sort`, `verified`, `mine`) |
| GET | /api/reports/areas | Public | Areas that have reports |
| GET | /api/reports/summary?area= | Public | Area summary (last 24h) |
| POST | /api/reports | User | Create report |
| PUT | /api/reports/:id | Owner/Admin | Edit report |
| DELETE | /api/reports/:id | Owner/Admin | Delete report |
| POST | /api/reports/:id/confirm | User | Toggle confirmation |
| PATCH | /api/reports/:id/verify | Admin | Verify / unverify |
| GET | /api/tips | Public | List tips (`category`, `q`, `bookmarked`) |
| POST | /api/tips/:id/bookmark | User | Toggle bookmark |
| POST / PUT / DELETE | /api/tips(/:id) | Admin | Manage tips |
| GET | /api/advisories | Public | List advisories (`area`) |
| POST / PUT / DELETE | /api/advisories(/:id) | Admin | Manage advisories |
| GET | /api/admin/metrics | Admin | Platform metrics |
| GET | /api/admin/users | Admin | List users |
| PATCH | /api/admin/users/:id/role | Admin | Change a user's role |

## Database

Tables: `users`, `reports`, `report_confirmations`, `tips`, `bookmarks`, `advisories` (see `db/schema.sql`).
Tables are created automatically when the server starts, and starter data (admin, test user, tips, sample reports, advisories) is added if the database is empty.

## Installation (run locally)

Requirements: Node.js 18+ and PostgreSQL.

```bash
git clone https://github.com/agyenfrempong/gridwatch-backend.git
cd gridwatch-backend
npm install

# create a database
createdb gridwatch            # or: psql -c "CREATE DATABASE gridwatch;"

# set environment variables
cp .env.example .env          # then edit DATABASE_URL and JWT_SECRET

npm start                     # API runs on http://localhost:5000
```

Then run the frontend (see the frontend README). When the frontend is opened on `localhost` it automatically uses `http://localhost:5000/api`.

### Environment variables

| Variable | Example | Purpose |
|----------|---------|---------|
| DATABASE_URL | postgres://postgres:postgres@localhost:5432/gridwatch | PostgreSQL connection |
| JWT_SECRET | any long random string | Signs login tokens |
| PORT | 5000 | Port (Render sets this automatically) |
| CORS_ORIGIN | * or https://agyenfrempong.github.io | Allowed frontend origin(s) |

## Deploying on Render

1. Create a **PostgreSQL** database on Render and copy its **Internal Database URL**.
2. Create a **Web Service** from this repository: build command `npm install`, start command `npm start`.
3. Add environment variables `DATABASE_URL`, `JWT_SECRET` and `CORS_ORIGIN`.
4. Deploy. Tables and starter data are created on first start.

## AI Accountability & Attribution Log

**AI tool used:** Claude (Anthropic)

| What AI was used for | What I modified / verified myself |
|---|---|
| Assisted generation for the backend (Express routes, JWT authentication, role-based access, PostgreSQL schema) | Tested every feature on the live site: registering, logging in, editing my profile, posting/editing/deleting reports, confirmations, bookmarks and the area summary |
| Code generation for the frontend pages (CSS JavaScript API calls) | Wrote HTML ,tested every page on my laptop and on my phone, including the mobile menu, search and all filters (area, status, recency, verified) |
| Seed data (admin account, test user, safety tips, sample reports) | Checked that normal users are blocked from the admin page, then tested every admin action: verifying and removing reports, publishing and editing advisories, adding tips, viewing users and metrics |
| | Set up the Render web service: build/start commands, Node runtime and environment variables (database URL, my own JWT secret, CORS) |
| | Updated `js/config.js` so the frontend points to my actual Render backend URL |
| | Turned on GitHub Pages to publish the frontend |
| | Reviewed and edited the README files |

**Personal reflection:**
When I deployed the backend, Render gave it the address gridwatch-backend-jwfq.onrender.com instead of the gridwatch-backend.onrender.com I expected, so the frontend on GitHub Pages was still calling the old address and the site could not load any data. I fixed it by updating the LIVE_API link in js/config.js to the new Render URL, and after that the reports, tips and advisories loaded straight away. This showed me that the frontend and backend are separate apps that only connect through the API URL, so that link has to be exactly right after every deployment.

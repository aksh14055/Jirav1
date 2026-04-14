# TimeLog — Modern Engineering Timesheet Platform

![TimeLog Banner](https://images.unsplash.com/photo-1506784983877-45594efa4cbe?auto=format&fit=crop&q=80&w=2000)

TimeLog is a high-performance, full-stack timesheet management platform designed specifically for engineering teams. It bridges the gap between logging work and engineering activity by integrating directly with **JIRA** and **Bitbucket**.

## ✨ Key Features

- **🚀 Instant Logging**: Use the **Quick Log** bar for one-tap entry of common developer tasks (Deep Work, Meetings, Code Review).
- **📋 Personnel Directory**: Built-in Admin dashboard for managing organizational structure, roles, and reporting managers.
- **📊 Team Intelligence**: Manager-level reports with category breakdowns, productivity trends, and individual KPIs.
- **🔌 Deep Integrations**:
  - **JIRA**: Automated ticket suggestions and worklog synchronization.
  - **Bitbucket**: Link Pull Requests and Commits directly to your time entries.
- **🧠 Learning Log**: A dedicated workspace for documenting daily engineering insights and searchable technical knowledge.
- **⏰ Smart Notifications**: Automated Friday afternoon email reminders for missing timesheets.

## 🛠️ Tech Stack

- **Frontend**: React 18, Vite, TypeScript, Tailwind CSS, Framer Motion.
- **Backend**: Node.js, Express.
- **Database**: Supabase (PostgreSQL) with Row-Level Security.
- **Auth**: Supabase Auth (Email + PKCE).
- **Infrastructure**: SMTP (Gmail) for notifications, Node-Cron for scheduled jobs.

---

## 🚦 Quick Start

### 1. Database Setup
1. Create a new project at [supabase.com](https://supabase.com).
2. Go to **SQL Editor** → **New Query**.
3. Copy the contents of `supabase/migrations/001_init.sql` and run it. This initializes the schema and RLS policies.

### 2. Backend Configuration
```bash
cd backend
cp .env.example .env
# Fill in your SUPABASE_URL, ANON_KEY, and SERVICE_ROLE_KEY
npm install
npm run dev
```

### 3. Frontend Configuration
```bash
cd frontend
cp .env.example .env
# Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm install
npm run dev
```

---

## 📦 Project Structure

```text
├── backend/            # Express.js API & Crons
├── frontend/           # React dashboard & UI
├── supabase/           # SQL migrations & RLS
└── docs/               # Product Requirements & Design Documents
```

## 📜 License

Distributed under the MIT License. See `LICENSE` for more information.

---

*Built with ❤️ for engineering teams who value their time.*

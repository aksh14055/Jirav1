require('dotenv').config();
const express = require('express');
const cors = require('cors');

const entriesRouter = require('./routes/entries');
const weeksRouter = require('./routes/weeks');
const adminRouter = require('./routes/admin');
const learningRouter = require('./routes/learning');
const reportsRouter = require('./routes/reports');
const integrationsRouter = require('./routes/integrations');
const usersRouter = require('./routes/users');
const calendarRouter = require('./routes/calendar');
const todosRouter = require('./routes/todos');
const { startReminderJob } = require('./jobs/reminders');

const app = express();
const PORT = process.env.PORT || 4000;

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json());

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/health', (req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api/users', usersRouter);
app.use('/api/entries', entriesRouter);
app.use('/api/weeks', weeksRouter);
app.use('/api/admin', adminRouter);
app.use('/api/learning', learningRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/integrations', integrationsRouter);
app.use('/api/calendar', calendarRouter);
app.use('/api/todos', todosRouter);

// ── 404 ───────────────────────────────────────────────────────────────────────
app.use((req, res) => res.status(404).json({ error: `Route not found: ${req.method} ${req.path}` }));

// ── Error handler ─────────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('[Error]', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

// ── Start ─────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`🚀 TimeLog API running on http://localhost:${PORT}`);
  if (process.env.RUN_CRON === 'true') {
    startReminderJob();
  } else {
    console.log(`[Cron] Reminders disabled (set RUN_CRON=true to enable)`);
  }
});

module.exports = app;

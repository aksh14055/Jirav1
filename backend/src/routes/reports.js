const express = require('express');
const router = express.Router();
const { supabaseAdmin } = require('../config/supabase');
const { authenticate, requireManager } = require('../middleware/auth');

router.use(authenticate);

// GET /api/reports/individual?weekStart=YYYY-MM-DD
router.get('/individual', async (req, res) => {
  try {
    const userId = req.user.id;
    const { weekStart } = req.query;

    if (!weekStart) return res.status(400).json({ error: 'weekStart required' });

    const weekEnd = addDays(weekStart, 6);

    const [{ data: entries }, { data: submission }] = await Promise.all([
      supabaseAdmin
        .from('time_entries')
        .select('*')
        .eq('user_id', userId)
        .gte('entry_date', weekStart)
        .lte('entry_date', weekEnd),
      supabaseAdmin
        .from('weekly_submissions')
        .select('*')
        .eq('user_id', userId)
        .eq('week_start_date', weekStart)
        .single(),
    ]);

    const totalHours = (entries || []).reduce((s, e) => s + parseFloat(e.hours), 0);
    const byCategory = {};
    const byDay = {};
    let jiraLinked = 0;

    (entries || []).forEach(e => {
      byCategory[e.category] = (byCategory[e.category] || 0) + parseFloat(e.hours);
      byDay[e.entry_date] = (byDay[e.entry_date] || 0) + parseFloat(e.hours);
      if (e.jira_ref || e.bitbucket_ref) jiraLinked++;
    });

    const jiraCoverage = entries?.length ? Math.round((jiraLinked / entries.length) * 100) : 0;
    const devUtilisation = totalHours
      ? Math.round(((byCategory['development'] || 0) + (byCategory['code_review'] || 0)) / totalHours * 100)
      : 0;

    res.json({
      weekStart,
      weekEnd,
      totalHours,
      byCategory,
      byDay,
      jiraCoverage,
      devUtilisation,
      entryCount: entries?.length || 0,
      submission: submission || null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/reports/monthly?userId=&month=YYYY-MM
router.get('/monthly', async (req, res) => {
  try {
    const requesterId = req.user.id;
    const { userId, month } = req.query;
    if (!month) return res.status(400).json({ error: 'month required (YYYY-MM)' });

    const targetUserId = userId || requesterId;

    // Managers can view others; engineers can only view themselves
    if (targetUserId !== requesterId && req.user.profile?.role !== 'manager') {
      return res.status(403).json({ error: 'Access denied' });
    }

    const start = `${month}-01`;
    const end = lastDayOfMonth(month);

    const { data: entries, error } = await supabaseAdmin
      .from('time_entries')
      .select('entry_date, hours, category, jira_ref, bitbucket_ref')
      .eq('user_id', targetUserId)
      .gte('entry_date', start)
      .lte('entry_date', end);

    if (error) throw error;

    const totalHours = (entries || []).reduce((s, e) => s + parseFloat(e.hours), 0);
    const byCategory = {};
    const byWeek = {};

    (entries || []).forEach(e => {
      byCategory[e.category] = (byCategory[e.category] || 0) + parseFloat(e.hours);
      const wk = getWeekStart(e.entry_date);
      byWeek[wk] = (byWeek[wk] || 0) + parseFloat(e.hours);
    });

    res.json({ month, totalHours, byCategory, byWeek, entryCount: entries?.length || 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/reports/team?weekStart=YYYY-MM-DD — manager only
router.get('/team', requireManager, async (req, res) => {
  try {
    const managerId = req.user.id;
    const { weekStart } = req.query;
    if (!weekStart) return res.status(400).json({ error: 'weekStart required' });

    const weekEnd = addDays(weekStart, 6);

    // Get direct reports
    const { data: teamMembers } = await supabaseAdmin
      .from('users')
      .select('id, name, email, daily_target_hours')
      .eq('manager_id', managerId);

    if (!teamMembers?.length) {
      return res.json({ weekStart, team: [] });
    }

    const memberIds = teamMembers.map(m => m.id);

    const [{ data: allEntries }, { data: submissions }] = await Promise.all([
      supabaseAdmin
        .from('time_entries')
        .select('user_id, hours, category, entry_date')
        .in('user_id', memberIds)
        .gte('entry_date', weekStart)
        .lte('entry_date', weekEnd),
      supabaseAdmin
        .from('weekly_submissions')
        .select('user_id, status, total_hours, submitted_at')
        .in('user_id', memberIds)
        .eq('week_start_date', weekStart),
    ]);

    const team = teamMembers.map(member => {
      const entries = (allEntries || []).filter(e => e.user_id === member.id);
      const submission = (submissions || []).find(s => s.user_id === member.id);
      const totalHours = entries.reduce((s, e) => s + parseFloat(e.hours), 0);
      const target = (member.daily_target_hours || 8) * 5;

      let status = 'pending';
      if (submission?.status === 'submitted') status = 'submitted';
      else if (submission?.status === 'approved') status = 'approved';
      else if (totalHours < target * 0.5) status = 'behind';

      return {
        ...member,
        totalHours,
        weeklyTarget: target,
        status,
        submission: submission || null,
      };
    });

    res.json({ weekStart, team });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function addDays(dateStr, days) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split('T')[0];
}

function getWeekStart(dateStr) {
  const d = new Date(dateStr + 'T00:00:00Z');
  const day = d.getUTCDay(); // 0 is Sunday
  const diff = day === 0 ? -6 : 1 - day; // Match Monday week-starts
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().split('T')[0];
}

function lastDayOfMonth(month) {
  const [y, m] = month.split('-').map(Number);
  // Setting the date to 0 gets the last day of the previous month.
  // We use UTC 12:00:00 to completely avoid any edge-case timezone slippage over datelines.
  const d = new Date(Date.UTC(y, m, 0, 12, 0, 0));
  return d.toISOString().split('T')[0];
}

module.exports = router;

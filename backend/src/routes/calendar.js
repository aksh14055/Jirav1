const express = require('express');
const router = express.Router();
const { supabaseAdmin } = require('../config/supabase');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

// GET /api/calendar?month=YYYY-MM
// Returns all time entries for the given month, grouped by date
router.get('/', async (req, res) => {
  try {
    const { month } = req.query; // e.g. "2026-04"
    const userId = req.user.id;

    if (!month || !/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({ error: 'month param required as YYYY-MM' });
    }

    const [year, mon] = month.split('-').map(Number);
    const startDate = `${month}-01`;
    const lastDay = new Date(year, mon, 0).getDate();
    const endDate = `${month}-${String(lastDay).padStart(2, '0')}`;

    const { data: entries, error } = await supabaseAdmin
      .from('time_entries')
      .select('*')
      .eq('user_id', userId)
      .gte('entry_date', startDate)
      .lte('entry_date', endDate)
      .order('entry_date', { ascending: true })
      .order('start_time', { ascending: true, nullsFirst: false });

    if (error) throw error;

    // Group entries by date for easy frontend consumption
    const grouped = {};
    for (const entry of entries) {
      if (!grouped[entry.entry_date]) grouped[entry.entry_date] = [];
      grouped[entry.entry_date].push(entry);
    }

    const totalsByDate = {};
    for (const [date, dayEntries] of Object.entries(grouped)) {
      totalsByDate[date] = dayEntries.reduce((s, e) => s + Number(e.hours), 0);
    }

    res.json({ month, entries, grouped, totalsByDate });
  } catch (err) {
    console.error('[Calendar] GET error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/calendar/sync-jira
// Pulls Jira "In Progress / To Do" tickets and returns them as calendar task suggestions
// The frontend then decides which to log as entries; this endpoint just returns suggestions
router.post('/sync-jira', async (req, res) => {
  try {
    const userId = req.user.id;

    // If mock mode is active, return canned suggestions
    if (process.env.MOCK_INTEGRATIONS === 'true') {
      const today = new Date().toISOString().split('T')[0];
      return res.json({
        synced: true,
        suggestions: [
          {
            key: 'AUTH-203',
            summary: 'Implement OAuth 2.0 Flow',
            status: 'In Progress',
            type: 'Story',
            estimatedHours: 2,
            suggestedDate: today,
          },
          {
            key: 'UI-11',
            summary: 'Fix Header Padding on mobile',
            status: 'In Review',
            type: 'Bug',
            estimatedHours: 1,
            suggestedDate: today,
          },
          {
            key: 'DB-100',
            summary: 'Setup Supabase Schemas',
            status: 'In Progress',
            type: 'Task',
            estimatedHours: 3.5,
            suggestedDate: today,
          },
        ],
      });
    }

    // Real Jira sync: fetch token
    const { data: tokenRow } = await supabaseAdmin
      .from('integration_tokens')
      .select('*')
      .eq('user_id', userId)
      .eq('provider', 'jira')
      .single();

    if (!tokenRow) {
      return res.status(400).json({ error: 'Jira not connected. Connect it in Settings first.' });
    }

    const axios = require('axios');
    let accessToken = tokenRow.access_token;

    if (new Date(tokenRow.expires_at) < new Date()) {
      const refreshRes = await axios.post('https://auth.atlassian.com/oauth/token', {
        grant_type: 'refresh_token',
        client_id: process.env.JIRA_CLIENT_ID,
        client_secret: process.env.JIRA_CLIENT_SECRET,
        refresh_token: tokenRow.refresh_token,
      });
      accessToken = refreshRes.data.access_token;
      await supabaseAdmin.from('integration_tokens').upsert({
        user_id: userId,
        provider: 'jira',
        access_token: accessToken,
        expires_at: new Date(Date.now() + refreshRes.data.expires_in * 1000).toISOString(),
        updated_at: new Date().toISOString(),
      });
    }

    const resourcesRes = await axios.get('https://api.atlassian.com/oauth/token/accessible-resources', {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    });
    const cloudId = resourcesRes.data[0]?.id;
    if (!cloudId) return res.json({ synced: true, suggestions: [] });

    const jqlQuery = 'assignee = currentUser() AND status in ("In Progress", "To Do", "In Review") ORDER BY priority DESC';
    const jiraRes = await axios.get(
      `https://api.atlassian.com/ex/jira/${cloudId}/rest/api/3/search`,
      {
        params: { jql: jqlQuery, maxResults: 20, fields: 'summary,status,issuetype,priority' },
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      }
    );

    const today = new Date().toISOString().split('T')[0];
    const suggestions = jiraRes.data.issues.map(issue => ({
      key: issue.key,
      summary: issue.fields.summary,
      status: issue.fields.status.name,
      type: issue.fields.issuetype.name,
      estimatedHours: 1,
      suggestedDate: today,
    }));

    res.json({ synced: true, suggestions });
  } catch (err) {
    console.error('[Calendar] Jira sync error:', err.response?.data || err.message);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

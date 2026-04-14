const express = require('express');
const router = express.Router();
const { supabaseAdmin } = require('../config/supabase');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

// GET /api/users/me
router.get('/me', async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('id', req.user.id)
      .single();

    if (error) throw error;
    res.json(data || { id: req.user.id, email: req.user.email });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/users/me
router.patch('/me', async (req, res) => {
  try {
    const { name, daily_target_hours, jira_worklog_enabled } = req.body;
    const updates = {};
    if (name !== undefined) updates.name = name;
    if (daily_target_hours !== undefined) updates.daily_target_hours = parseFloat(daily_target_hours);
    if (jira_worklog_enabled !== undefined) updates.jira_worklog_enabled = jira_worklog_enabled;

    const { data, error } = await supabaseAdmin
      .from('users')
      .update(updates)
      .eq('id', req.user.id)
      .select()
      .single();

    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/users/onboard — called after first login to insert user profile
router.post('/onboard', async (req, res) => {
  try {
    const { role, jobType } = req.body;
    const userId = req.user.id;

    // 1) Check if the user already has a profile (e.g. seeded by admin)
    const { data: existing } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('id', userId)
      .single();

    // 2) If profile exists, return it unchanged — never overwrite a seeded role
    if (existing) {
      return res.status(200).json(existing);
    }

    // 3) Net-new user: create profile with provided role (defaults to 'engineer')
    const dbRole = (role === 'employee' || !role) ? 'engineer' : role;
    const { data, error } = await supabaseAdmin
      .from('users')
      .insert({
        id: userId,
        name: req.user.user_metadata?.full_name || req.user.email.split('@')[0],
        email: req.user.email,
        role: dbRole,
        job_type: jobType || 'general'
      })
      .select()
      .single();

    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

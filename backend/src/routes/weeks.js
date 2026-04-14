const express = require('express');
const router = express.Router();
const { supabaseAdmin } = require('../config/supabase');
const { authenticate, requireManager } = require('../middleware/auth');
const { sendSubmissionNotification, sendRevisionNotification, sendApprovalNotification } = require('../services/emailService');

router.use(authenticate);

// GET /api/weeks/:weekStart — get week summary
router.get('/:weekStart', async (req, res) => {
  try {
    const userId = req.user.id;
    const { weekStart } = req.params;

    const [{ data: entries }, { data: submission }] = await Promise.all([
      supabaseAdmin
        .from('time_entries')
        .select('*')
        .eq('user_id', userId)
        .gte('entry_date', weekStart)
        .lte('entry_date', addDays(weekStart, 6)),
      supabaseAdmin
        .from('weekly_submissions')
        .select('*')
        .eq('user_id', userId)
        .eq('week_start_date', weekStart)
        .single()
    ]);

    const totalHours = (entries || []).reduce((sum, e) => sum + parseFloat(e.hours), 0);
    const byCategory = {};
    (entries || []).forEach(e => {
      byCategory[e.category] = (byCategory[e.category] || 0) + parseFloat(e.hours);
    });

    // Build day-by-day breakdown
    const days = {};
    for (let i = 0; i < 7; i++) {
      const d = addDays(weekStart, i);
      days[d] = (entries || []).filter(e => e.entry_date === d);
    }

    res.json({ weekStart, submission: submission || null, totalHours, byCategory, days });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/weeks/:weekStart/submit
router.post('/:weekStart/submit', async (req, res) => {
  try {
    const userId = req.user.id;
    const { weekStart } = req.params;

    // Check if already submitted
    const { data: existing } = await supabaseAdmin
      .from('weekly_submissions')
      .select('status')
      .eq('user_id', userId)
      .eq('week_start_date', weekStart)
      .single();

    if (existing?.status === 'submitted' || existing?.status === 'approved') {
      return res.status(400).json({ error: 'Week already submitted' });
    }

    // Get total hours
    const { data: entries } = await supabaseAdmin
      .from('time_entries')
      .select('hours')
      .eq('user_id', userId)
      .gte('entry_date', weekStart)
      .lte('entry_date', addDays(weekStart, 6));

    const totalHours = (entries || []).reduce((sum, e) => sum + parseFloat(e.hours), 0);

    const { data, error } = await supabaseAdmin
      .from('weekly_submissions')
      .upsert({
        user_id: userId,
        week_start_date: weekStart,
        status: 'submitted',
        submitted_at: new Date().toISOString(),
        total_hours: totalHours,
      })
      .select()
      .single();

    if (error) throw error;

    // Notify manager
    try {
      const { data: profile } = await supabaseAdmin
        .from('users')
        .select('name, email, manager_id')
        .eq('id', userId)
        .single();

      if (profile?.manager_id) {
        const { data: manager } = await supabaseAdmin
          .from('users')
          .select('name, email')
          .eq('id', profile.manager_id)
          .single();

        if (manager?.email) {
          await sendSubmissionNotification(manager.email, profile.name, weekStart, totalHours);
        }
      }
    } catch (emailErr) {
      console.error('Email notification failed:', emailErr.message);
    }

    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/weeks/:weekStart/approve — manager only
router.patch('/:weekStart/approve', requireManager, async (req, res) => {
  try {
    const managerId = req.user.id;
    const { weekStart } = req.params;
    const { userId, action } = req.body; // action: 'approved' | 'revision_requested'

    if (!['approved', 'revision_requested'].includes(action)) {
      return res.status(400).json({ error: 'action must be approved or revision_requested' });
    }

    // SECURITY: verify the target engineer actually reports to this manager
    const { data: reportee } = await supabaseAdmin
      .from('users')
      .select('manager_id')
      .eq('id', userId)
      .single();

    if (!reportee || reportee.manager_id !== managerId) {
      return res.status(403).json({ error: 'You are not authorised to review this employee\'s timesheet.' });
    }

    const { data, error } = await supabaseAdmin
      .from('weekly_submissions')
      .update({
        status: action,
        approved_by: action === 'approved' ? managerId : null,
        approved_at: action === 'approved' ? new Date().toISOString() : null,
      })
      .eq('user_id', userId)
      .eq('week_start_date', weekStart)
      .select()
      .single();

    if (error) throw error;

    // Notify engineer
    try {
      const { data: profile } = await supabaseAdmin
        .from('users')
        .select('name, email')
        .eq('id', userId)
        .single();

      if (profile?.email) {
        if (action === 'revision_requested') {
          await sendRevisionNotification(profile.email, profile.name, weekStart);
        } else if (action === 'approved') {
          await sendApprovalNotification(profile.email, profile.name, weekStart);
        }
      }
    } catch (emailErr) {
      console.error('Approval notification failed:', emailErr.message);
    }

    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function addDays(dateStr, days) {
  // Parse natively as UTC and shift using UTC methods to prevent server-timezone leaks
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split('T')[0];
}

module.exports = router;

const { supabaseAdmin } = require('../config/supabase');
const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

// GET /api/entries?date=YYYY-MM-DD
router.get('/', async (req, res) => {
  try {
    const { date } = req.query;
    const userId = req.user.id;

    let query = supabaseAdmin
      .from('time_entries')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: true });

    if (date) {
      query = query.eq('entry_date', date);
    } else {
      // Safety cap: without a date filter, never return more than 500 rows
      query = query.limit(500);
    }

    const { data, error } = await query;
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/entries
router.post('/', async (req, res) => {
  try {
    const userId = req.user.id;
    const { description, category, hours, entry_date, jira_ref, bitbucket_ref, source, notes, start_time } = req.body;

    if (!description || !category || !hours || !entry_date) {
      return res.status(400).json({ error: 'description, category, hours, entry_date are required' });
    }

    const parsedHours = parseFloat(hours);
    if (parsedHours <= 0 || parsedHours > 24) {
      return res.status(400).json({ error: 'Hours must be between 0 and 24' });
    }

    // Check daily limit (max 24h per day)
    const { data: dayEntries } = await supabaseAdmin
      .from('time_entries')
      .select('hours')
      .eq('user_id', userId)
      .eq('entry_date', entry_date);
    
    const currentTotal = (dayEntries || []).reduce((sum, e) => sum + Number(e.hours), 0);
    if (currentTotal + parsedHours > 24) {
      return res.status(400).json({ error: `Daily limit exceeded. You currently have ${currentTotal}h logged. Cannot add ${parsedHours}h.` });
    }

    // Check if week is already submitted/locked
    const weekStart = getWeekStart(entry_date);
    const { data: week } = await supabaseAdmin
      .from('weekly_submissions')
      .select('status')
      .eq('user_id', userId)
      .eq('week_start_date', weekStart)
      .single();

    if (week?.status === 'submitted' || week?.status === 'approved') {
      return res.status(403).json({ error: 'Week is locked. Cannot add entries to a submitted week.' });
    }

    const { data, error } = await supabaseAdmin
      .from('time_entries')
      .insert({
        user_id: userId,
        description,
        category,
        hours: parsedHours,
        entry_date,
        jira_ref: jira_ref || null,
        bitbucket_ref: bitbucket_ref || null,
        source: source || 'manual',
        notes: notes || null,
        start_time: start_time || null,
      })
      .select()
      .single();

    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/entries/clone
router.post('/clone', async (req, res) => {
  try {
    const userId = req.user.id;
    const { from_date, to_date } = req.body;

    if (!from_date || !to_date) {
      return res.status(400).json({ error: 'from_date and to_date are required' });
    }

    // Check if target week is locked
    const targetWeekStart = getWeekStart(to_date);
    const { data: week } = await supabaseAdmin
      .from('weekly_submissions')
      .select('status')
      .eq('user_id', userId)
      .eq('week_start_date', targetWeekStart)
      .single();

    if (week?.status === 'submitted' || week?.status === 'approved') {
      return res.status(403).json({ error: 'Target week is locked.' });
    }

    // Fetch entries to clone
    const { data: sourceEntries, error: fetchErr } = await supabaseAdmin
      .from('time_entries')
      .select('*')
      .eq('user_id', userId)
      .eq('entry_date', from_date);

    if (fetchErr) throw fetchErr;
    if (!sourceEntries || sourceEntries.length === 0) {
      return res.status(404).json({ error: 'No entries found to clone on the source date.' });
    }

    // Prepare for insertion (omit IDs and update dates)
    const newEntries = sourceEntries.map(e => ({
      ...e,
      id: undefined,
      entry_date: to_date,
      created_at: undefined,
      updated_at: undefined,
      source: 'clone',
    }));

    // Check daily limit for target date
    const { data: targetEntries } = await supabaseAdmin
      .from('time_entries')
      .select('hours')
      .eq('user_id', userId)
      .eq('entry_date', to_date);
    
    const existingTotal = (targetEntries || []).reduce((sum, e) => sum + Number(e.hours), 0);
    const cloneTotal = newEntries.reduce((sum, e) => sum + Number(e.hours), 0);
    
    if (existingTotal + cloneTotal > 24) {
      return res.status(400).json({ error: `Cloning these entries would exceed the 24h limit for the target day. (Existing: ${existingTotal}h, New: ${cloneTotal}h)` });
    }

    const { data, error: insertErr } = await supabaseAdmin
      .from('time_entries')
      .insert(newEntries.map(e => {
        const { id, created_at, updated_at, ...rest } = e;
        return rest;
      }))
      .select();

    if (insertErr) throw insertErr;
    res.status(201).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/entries/recent
router.get('/recent', async (req, res) => {
  try {
    const userId = req.user.id;
    const { data, error } = await supabaseAdmin
      .from('time_entries')
      .select('description, category')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20);

    if (error) throw error;

    // Unique by description
    const unique = [];
    const seen = new Set();
    for (const item of (data || [])) {
      if (!seen.has(item.description.trim().toLowerCase())) {
        seen.add(item.description.trim().toLowerCase());
        unique.push(item);
      }
      if (unique.length >= 5) break;
    }

    res.json(unique);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/entries/:id
router.patch('/:id', async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;
    const updates = req.body;

    // Verify ownership and check week lock
    const { data: entry } = await supabaseAdmin
      .from('time_entries')
      .select('user_id, entry_date')
      .eq('id', id)
      .eq('user_id', userId)
      .single();

    if (!entry || entry.user_id !== userId) {
      return res.status(403).json({ error: 'Not authorised to edit this entry' });
    }

    const weekStart = getWeekStart(entry.entry_date);
    const { data: week } = await supabaseAdmin
      .from('weekly_submissions')
      .select('status')
      .eq('user_id', userId)
      .eq('week_start_date', weekStart)
      .single();

    if (week?.status === 'submitted' || week?.status === 'approved') {
      return res.status(403).json({ error: 'Week is locked.' });
    }

    const allowedFields = ['description', 'category', 'hours', 'jira_ref', 'bitbucket_ref', 'notes', 'start_time'];
    const filtered = Object.fromEntries(
      Object.entries(updates).filter(([k]) => allowedFields.includes(k))
    );

    if (filtered.hours !== undefined) {
      const parsedHours = parseFloat(filtered.hours);
      if (parsedHours <= 0 || parsedHours > 24) {
        return res.status(400).json({ error: 'Hours must be between 0 and 24' });
      }

      // Check daily limit (max 24h per day)
      const { data: dayEntries } = await supabaseAdmin
        .from('time_entries')
        .select('id, hours')
        .eq('user_id', userId)
        .eq('entry_date', entry.entry_date);
      
      const currentTotal = (dayEntries || [])
        .filter(e => e.id !== id) // exclude current entry being updated
        .reduce((sum, e) => sum + Number(e.hours), 0);

      if (currentTotal + parsedHours > 24) {
        return res.status(400).json({ error: `Daily limit exceeded. Other entries sum to ${currentTotal}h. Cannot update to ${parsedHours}h.` });
      }
      filtered.hours = parsedHours;
    }

    const { data, error } = await supabaseAdmin
      .from('time_entries')
      .update({ ...filtered, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/entries/:id
router.delete('/:id', async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    const { data: entry } = await supabaseAdmin
      .from('time_entries')
      .select('user_id, entry_date')
      .eq('id', id)
      .eq('user_id', userId)
      .single();

    if (!entry || entry.user_id !== userId) {
      return res.status(403).json({ error: 'Not authorised' });
    }

    const weekStart = getWeekStart(entry.entry_date);
    const { data: week } = await supabaseAdmin
      .from('weekly_submissions')
      .select('status')
      .eq('user_id', userId)
      .eq('week_start_date', weekStart)
      .single();

    if (week?.status === 'submitted' || week?.status === 'approved') {
      return res.status(403).json({ error: 'Week is locked.' });
    }

    const { error } = await supabaseAdmin
      .from('time_entries')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);

    if (error) throw error;
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function getWeekStart(dateStr) {
  // Parse dateStr (YYYY-MM-DD) natively as UTC and use UTC methods to avoid server timezone shifts
  const d = new Date(dateStr + 'T00:00:00Z');
  const day = d.getUTCDay(); // 0=Sun, 1=Mon...
  const diff = day === 0 ? -6 : 1 - day; // adjust to Monday
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().split('T')[0];
}

module.exports = router;

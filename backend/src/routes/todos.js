const express = require('express');
const router = express.Router();
const { supabaseAdmin } = require('../config/supabase');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

// GET /api/todos?status=pending&date=YYYY-MM-DD
router.get('/', async (req, res) => {
  try {
    const { status, date } = req.query;
    const userId = req.user.id;

    let query = supabaseAdmin
      .from('todos')
      .select('*')
      .eq('user_id', userId)
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false });

    if (status) query = query.eq('status', status);
    if (date)   query = query.eq('due_date', date);

    const { data, error } = await query;
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/todos
router.post('/', async (req, res) => {
  try {
    const { title, notes, due_date, priority, category, jira_ref, tags } = req.body;
    if (!title?.trim()) return res.status(400).json({ error: 'title is required' });

    const { data, error } = await supabaseAdmin
      .from('todos')
      .insert({
        user_id:  req.user.id,
        title:    title.trim(),
        notes:    notes    || null,
        due_date: due_date || null,
        priority: priority || 'medium',
        category: category || 'development',
        jira_ref: jira_ref || null,
        tags:     Array.isArray(tags) ? tags : [],
        status:   'pending',
      })
      .select()
      .single();

    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/todos/:id
router.patch('/:id', async (req, res) => {
  try {
    const allowed = ['title', 'notes', 'due_date', 'priority', 'category', 'jira_ref', 'status', 'tags'];
    const updates = Object.fromEntries(
      Object.entries(req.body).filter(([k]) => allowed.includes(k))
    );

    const { data, error } = await supabaseAdmin
      .from('todos')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', req.params.id)
      .eq('user_id', req.user.id)
      .select()
      .single();

    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/todos/:id
router.delete('/:id', async (req, res) => {
  try {
    const { error } = await supabaseAdmin
      .from('todos')
      .delete()
      .eq('id', req.params.id)
      .eq('user_id', req.user.id);

    if (error) throw error;
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

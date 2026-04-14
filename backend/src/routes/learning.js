const express = require('express');
const router = express.Router();
const { supabaseAdmin } = require('../config/supabase');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

// GET /api/learning?date=YYYY-MM-DD
router.get('/', async (req, res) => {
  try {
    const userId = req.user.id;
    const { date, tag, limit = 50, offset = 0 } = req.query;
    
    const safeLimit = Math.min(parseInt(limit) || 50, 100);
    const safeOffset = Math.max(0, parseInt(offset) || 0);

    let query = supabaseAdmin
      .from('learning_entries')
      .select('*')
      .eq('user_id', userId)
      .order('entry_date', { ascending: false })
      .range(safeOffset, safeOffset + safeLimit - 1);

    if (date) query = query.eq('entry_date', date);
    if (tag) query = query.contains('tags', [tag]);

    const { data, error } = await query;
    if (error) throw error;
    res.json(data || []);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/learning
router.post('/', async (req, res) => {
  try {
    const userId = req.user.id;
    const { content, entry_date, tags } = req.body;

    if (!content || !entry_date) {
      return res.status(400).json({ error: 'content and entry_date are required' });
    }

    const { data, error } = await supabaseAdmin
      .from('learning_entries')
      .insert({
        user_id: userId,
        content,
        entry_date,
        tags: tags || [],
      })
      .select()
      .single();

    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/learning/:id
router.patch('/:id', async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;
    const { content, tags } = req.body;

    const { data, error } = await supabaseAdmin
      .from('learning_entries')
      .update({ content, tags })
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) {
      if (error.code === 'PGRST116') return res.status(403).json({ error: 'Not authorised or not found' });
      throw error;
    }
    
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/learning/:id
router.delete('/:id', async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    const { error } = await supabaseAdmin
      .from('learning_entries')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);

    if (error) {
      if (error.code === 'PGRST116') return res.status(403).json({ error: 'Not authorised or not found' });
      throw error;
    }
    
    // In delete without a .select(), Supabase just returns { error: null } if successful. 
    // It doesn't actually tell us if 0 rows were deleted. But enforcing user_id prevents deleting others' rows.
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

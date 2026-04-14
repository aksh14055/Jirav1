const { supabaseAdmin } = require('../config/supabase');

const authenticate = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing authorization token' });
  }

  const token = authHeader.split(' ')[1];

  try {
    // Verify token using official Supabase SDK
    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);

    if (error || !user) {
      console.error('Supabase Auth error:', error?.message);
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    const userId = user.id;

    // Fetch extended user profile
    const { data: profile } = await supabaseAdmin
      .from('users')
      .select('id, name, email, role, manager_id, daily_target_hours, job_type')
      .eq('id', userId)
      .single();

    req.user = { id: userId, email: user.email, profile: profile || {} };
    req.token = token;
    next();
  } catch (err) {
    console.error('Handled Auth exception:', err.message);
    return res.status(401).json({ error: 'Authentication internal failure' });
  }
};

const requireManager = (req, res, next) => {
  const role = req.user?.profile?.role;
  if (role !== 'manager' && role !== 'admin') {
    return res.status(403).json({ error: 'Manager or Admin access required' });
  }
  next();
};

const requireAdmin = (req, res, next) => {
  if (req.user?.profile?.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
};

module.exports = { authenticate, requireManager, requireAdmin };

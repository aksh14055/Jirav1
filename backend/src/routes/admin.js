const express = require('express');
const router = express.Router();
const { supabaseAdmin } = require('../config/supabase');
const { authenticate } = require('../middleware/auth');

// Middleware to check for Admin/Manager roles
const requirePrivileged = (req, res, next) => {
    if (req.user?.profile?.role !== 'admin' && req.user?.profile?.role !== 'manager') {
        return res.status(403).json({ error: 'Access denied. Privileged role required.' });
    }
    next();
};

const requireAdmin = (req, res, next) => {
    if (req.user?.profile?.role !== 'admin') {
        return res.status(403).json({ error: 'Access denied. Admin role required.' });
    }
    next();
};

router.use(authenticate);
router.use(requirePrivileged);

// GET /api/admin/team-stats
router.get('/team-stats', async (req, res) => {
    try {
        const today = new Date().toISOString().split('T')[0];
        const isManager = req.user?.profile?.role === 'manager';
        const userId = req.user.id;

        // Fetch entries for today
        // If manager, only fetch entries for users managed by them
        let entryQuery = supabaseAdmin
            .from('time_entries')
            .select('*, users!inner(*)');
        
        if (isManager) {
            entryQuery = entryQuery.eq('users.manager_id', userId);
        }
        
        const { data: entries, error: entriesError } = await entryQuery.eq('entry_date', today);
        if (entriesError) throw entriesError;

        // Fetch users
        let userQuery = supabaseAdmin.from('users').select('*');
        if (isManager) {
            userQuery = userQuery.eq('manager_id', userId);
        }
        
        const { data: users, error: usersError } = await userQuery;
        if (usersError) throw usersError;

        // Aggregate data
        const totalHours = entries.reduce((sum, e) => sum + Number(e.hours), 0);
        const activeUserIds = new Set(entries.map(e => e.user_id));

        const projectAllocation = entries.reduce((acc, e) => {
            const cat = e.category || 'other';
            acc[cat] = (acc[cat] || 0) + Number(e.hours);
            return acc;
        }, {});

        res.json({
            summary: {
                totalHoursToday: totalHours,
                activeUsersCount: activeUserIds.size,
                totalUsersCount: users.length,
                averageHoursPerUser: activeUserIds.size > 0 ? (totalHours / activeUserIds.size).toFixed(1) : 0
            },
            projectAllocation,
            activeUsers: users.map(u => ({
                id: u.id,
                name: u.name,
                email: u.email,
                role: u.role,
                jobType: u.job_type,
                hoursToday: entries.filter(e => e.user_id === u.id).reduce((sum, e) => sum + Number(e.hours), 0),
                status: activeUserIds.has(u.id) ? 'active' : 'inactive'
            }))
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/admin/users
router.get('/users', async (req, res) => {
    try {
        const isManager = req.user?.profile?.role === 'manager';
        let query = supabaseAdmin.from('users').select('*').order('name');
        
        if (isManager) {
            query = query.eq('manager_id', req.user.id);
        }

        const { data, error } = await query;
        if (error) throw error;
        res.json(data);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/admin/team-reports?from=YYYY-MM-DD&to=YYYY-MM-DD
router.get('/team-reports', async (req, res) => {
    try {
        const { from, to } = req.query;
        const today = new Date().toISOString().split('T')[0];
        const isManager = req.user?.profile?.role === 'manager';
        const managerId = req.user.id;

        // Default: last 30 days
        const startDate = from || (() => {
            const d = new Date(); d.setDate(d.getDate() - 29);
            return d.toISOString().split('T')[0];
        })();
        const endDate = to || today;

        // Fetch users first to filter entries by them if manager
        let userQuery = supabaseAdmin
            .from('users')
            .select('id, name, email, role, daily_target_hours, job_type')
            .order('name');
        
        if (isManager) {
            userQuery = userQuery.eq('manager_id', managerId);
        }

        const { data: users, error: uErr } = await userQuery;
        if (uErr) throw uErr;

        const userIds = users.map(u => u.id);

        // Fetch entries
        let entryQuery = supabaseAdmin
            .from('time_entries')
            .select('user_id, entry_date, hours, category')
            .gte('entry_date', startDate)
            .lte('entry_date', endDate);
        
        if (isManager) {
            entryQuery = entryQuery.in('user_id', userIds);
        }

        const { data: entries, error: eErr } = await entryQuery;
        if (eErr) throw eErr;

        // Fetch current week submissions for all employees
        const currentWeekStart = (() => {
            const d = new Date(today + 'T00:00:00Z');
            const day = d.getUTCDay();
            const diff = day === 0 ? -6 : 1 - day;
            d.setUTCDate(d.getUTCDate() + diff);
            return d.toISOString().split('T')[0];
        })();

        const { data: submissions } = await supabaseAdmin
            .from('weekly_submissions')
            .select('id, user_id, status, submitted_at, total_hours, week_start_date')
            .eq('week_start_date', currentWeekStart)
            .in('user_id', userIds.length > 0 ? userIds : ['00000000-0000-0000-0000-000000000000']);

        const submissionMap = {};
        (submissions || []).forEach(s => { submissionMap[s.user_id] = s; });

        // Per-employee totals
        const employeeMap = {};
        for (const u of users) {
            employeeMap[u.id] = { ...u, totalHours: 0, activeDays: new Set(), categoryBreakdown: {} };
        }
        for (const e of entries) {
            if (!employeeMap[e.user_id]) continue;
            employeeMap[e.user_id].totalHours += Number(e.hours);
            employeeMap[e.user_id].activeDays.add(e.entry_date);
            const cat = e.category || 'other';
            employeeMap[e.user_id].categoryBreakdown[cat] =
                (employeeMap[e.user_id].categoryBreakdown[cat] || 0) + Number(e.hours);
        }

        // Build weekly trend
        const weeklyTrend = {};
        for (const e of entries) {
            const d = new Date(e.entry_date + 'T00:00:00Z');
            const day = d.getUTCDay();
            const diff = day === 0 ? -6 : 1 - day;
            d.setUTCDate(d.getUTCDate() + diff);
            const weekKey = d.toISOString().split('T')[0];
            weeklyTrend[weekKey] = (weeklyTrend[weekKey] || 0) + Number(e.hours);
        }

        // Team categories
        const teamCategories = {};
        for (const e of entries) {
            const cat = e.category || 'other';
            teamCategories[cat] = (teamCategories[cat] || 0) + Number(e.hours);
        }

        const employeeStats = Object.values(employeeMap).map(u => ({
            id: u.id,
            name: u.name,
            email: u.email,
            jobType: u.job_type,
            totalHours: Math.round(u.totalHours * 10) / 10,
            activeDays: u.activeDays.size,
            avgHoursPerDay: u.activeDays.size > 0 ? Math.round((u.totalHours / u.activeDays.size) * 10) / 10 : 0,
            categoryBreakdown: u.categoryBreakdown,
            dailyTarget: u.daily_target_hours,
            // Current week submission info
            currentWeekStatus: submissionMap[u.id]?.status || 'draft',
            currentWeekSubmissionId: submissionMap[u.id]?.id || null,
            currentWeekSubmittedAt: submissionMap[u.id]?.submitted_at || null,
            currentWeekHours: submissionMap[u.id]?.total_hours || 0,
            currentWeekStart,
        }));

        res.json({
            dateRange: { from: startDate, to: endDate },
            employeeStats,
            weeklyTrend: Object.entries(weeklyTrend)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([week, hours]) => ({ week, hours: Math.round((Number(hours) || 0) * 10) / 10 })),
            teamCategories,
            totals: {
                teamHours: Math.round((entries.reduce((s, e) => s + (Number(e.hours) || 0), 0)) * 10) / 10,
                headcount: users.length,
                activeDays: new Set(entries.map(e => e.entry_date)).size,
            },
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
// PATCH /api/admin/users/:id — Direct profile management (Strict Admin only)
router.patch('/users/:id', requireAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const { name, role, job_type, daily_target_hours, manager_id } = req.body;

        const updates = {};
        if (name !== undefined) updates.name = name;
        if (job_type !== undefined) updates.job_type = job_type;
        if (daily_target_hours !== undefined) updates.daily_target_hours = parseFloat(daily_target_hours);
        if (manager_id !== undefined) updates.manager_id = manager_id || null;

        // Role update logic
        if (role !== undefined) {
            const validRoles = ['engineer', 'manager', 'admin'];
            if (!validRoles.includes(role)) {
                return res.status(400).json({ error: 'Invalid role. Must be: engineer, manager, admin' });
            }
            updates.role = role;
        }

        const { data, error } = await supabaseAdmin
            .from('users')
            .update(updates)
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;
        res.json(data);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;

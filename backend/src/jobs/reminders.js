const cron = require('node-cron');
const { supabaseAdmin } = require('../config/supabase');
const { sendFridayReminder } = require('../services/emailService');

// Runs every Friday at 4:00 PM (server local time)
function startReminderJob() {
  cron.schedule('0 16 * * 5', async () => {
    console.log('[Cron] Friday 4PM: Checking for unsubmitted timesheets...');

    try {
      // Get the current week's Monday enforcing UTC bounds
      const today = new Date();
      const y = today.getFullYear();
      const m = String(today.getMonth() + 1).padStart(2, '0');
      const d = String(today.getDate()).padStart(2, '0');
      
      const dSafe = new Date(`${y}-${m}-${d}T00:00:00Z`);
      const day = dSafe.getUTCDay();
      const diff = day === 0 ? -6 : 1 - day;
      dSafe.setUTCDate(dSafe.getUTCDate() + diff);
      const weekStartStr = dSafe.toISOString().split('T')[0];

      // Get all engineers
      const { data: engineers } = await supabaseAdmin
        .from('users')
        .select('id, name, email')
        .eq('role', 'engineer');

      if (!engineers?.length) return;

      // Get this week's submitted weeks
      const { data: submissions } = await supabaseAdmin
        .from('weekly_submissions')
        .select('user_id')
        .eq('week_start_date', weekStartStr)
        .in('status', ['submitted', 'approved'])
        .in('user_id', engineers.map(e => e.id));

      const submittedIds = new Set((submissions || []).map(s => s.user_id));
      const pending = engineers.filter(e => !submittedIds.has(e.id));

      console.log(`[Cron] ${pending.length} engineers have not submitted this week`);

      for (const engineer of pending) {
        try {
          await sendFridayReminder(engineer.email, engineer.name, weekStartStr);
          console.log(`[Cron] Reminder sent to ${engineer.email}`);
        } catch (err) {
          console.error(`[Cron] Failed to send to ${engineer.email}:`, err.message);
        }
      }
    } catch (err) {
      console.error('[Cron] Friday reminder job failed:', err.message);
    }
  });

  console.log('[Cron] Friday 4PM reminder job scheduled');
}

module.exports = { startReminderJob };

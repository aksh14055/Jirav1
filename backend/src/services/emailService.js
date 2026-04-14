const nodemailer = require('nodemailer');
require('dotenv').config();

// Lazy-create transporter — only when email credentials are present
function getTransporter() {
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_APP_PASSWORD,
    },
  });
}

async function sendSubmissionNotification(managerEmail, engineerName, weekStart, totalHours) {
  if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
    console.log('[Email] Not configured — skipping notification');
    return;
  }
  await getTransporter().sendMail({
    from: process.env.EMAIL_FROM || process.env.GMAIL_USER,
    to: managerEmail,
    subject: `✅ TimeLog: ${engineerName} submitted their timesheet`,
    html: `
      <div style="font-family: sans-serif; max-width: 500px; margin: auto;">
        <h2 style="color: #6366f1;">TimeLog Notification</h2>
        <p><strong>${engineerName}</strong> has submitted their timesheet for the week of <strong>${weekStart}</strong>.</p>
        <p>Total hours logged: <strong>${totalHours}h</strong></p>
        <a href="${process.env.FRONTEND_URL}/reports" 
           style="display:inline-block;padding:10px 20px;background:#6366f1;color:#fff;border-radius:6px;text-decoration:none;">
          View in TimeLog
        </a>
      </div>
    `,
  });
}

async function sendFridayReminder(engineerEmail, engineerName, weekStart) {
  if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
    console.log(`[Email] Reminder would be sent to ${engineerEmail} — not configured`);
    return;
  }
  await getTransporter().sendMail({
    from: process.env.EMAIL_FROM || process.env.GMAIL_USER,
    to: engineerEmail,
    subject: `⏰ TimeLog: Don't forget to submit your timesheet!`,
    html: `
      <div style="font-family: sans-serif; max-width: 500px; margin: auto;">
        <h2 style="color: #6366f1;">Weekly Reminder</h2>
        <p>Hi ${engineerName},</p>
        <p>It's Friday! Don't forget to submit your timesheet for the week of <strong>${weekStart}</strong> before the end of the day.</p>
        <a href="${process.env.FRONTEND_URL}/weekly" 
           style="display:inline-block;padding:10px 20px;background:#6366f1;color:#fff;border-radius:6px;text-decoration:none;">
          Submit My Timesheet
        </a>
        <p style="color:#888;font-size:12px;margin-top:20px;">You're receiving this because you're on the TimeLog platform.</p>
      </div>
    `,
  });
}

async function sendRevisionNotification(engineerEmail, engineerName, weekStart) {
  if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
    console.log(`[Email] Revision notification would be sent to ${engineerEmail} — not configured`);
    return;
  }
  await getTransporter().sendMail({
    from: process.env.EMAIL_FROM || process.env.GMAIL_USER,
    to: engineerEmail,
    subject: `⚠️ TimeLog: Revision Requested for your Timesheet`,
    html: `
      <div style="font-family: sans-serif; max-width: 500px; margin: auto;">
        <h2 style="color: #f59e0b;">Revision Requested</h2>
        <p>Hi ${engineerName},</p>
        <p>Your manager has requested changes to your timesheet for the week of <strong>${weekStart}</strong>.</p>
        <p>Please log in to TimeLog to review the request, update your daily entries if necessary, and resubmit.</p>
        <a href="${process.env.FRONTEND_URL}/weekly" 
           style="display:inline-block;padding:10px 20px;background:#f59e0b;color:#fff;border-radius:6px;text-decoration:none;">
          Review Timesheet
        </a>
      </div>
    `,
  });
}

async function sendApprovalNotification(engineerEmail, engineerName, weekStart) {
  if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
    console.log(`[Email] Approval notification would be sent to ${engineerEmail} — not configured`);
    return;
  }
  await getTransporter().sendMail({
    from: process.env.EMAIL_FROM || process.env.GMAIL_USER,
    to: engineerEmail,
    subject: `🎉 TimeLog: Timesheet Approved!`,
    html: `
      <div style="font-family: sans-serif; max-width: 500px; margin: auto;">
        <h2 style="color: #10b981;">Timesheet Approved</h2>
        <p>Hi ${engineerName},</p>
        <p>Great news! Your manager has officially approved your timesheet for the week of <strong>${weekStart}</strong>.</p>
        <p>Thank you for logging your time accurately.</p>
        <a href="${process.env.FRONTEND_URL}/weekly" 
           style="display:inline-block;padding:10px 20px;background:#10b981;color:#fff;border-radius:6px;text-decoration:none;">
          View Timesheet
        </a>
      </div>
    `,
  });
}

module.exports = { 
  sendSubmissionNotification, 
  sendFridayReminder, 
  sendRevisionNotification, 
  sendApprovalNotification 
};

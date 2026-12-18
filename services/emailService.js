const nodemailer = require('nodemailer');

const outbox = [];

function isConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
}

function transporter() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });
}

async function sendMail({ to, subject, html }) {
  const record = { to, subject, html, at: new Date().toISOString(), status: 'skipped', error: '' };
  if (process.env.NODE_ENV === 'test') {
    record.status = 'sent';
    outbox.push(record);
    return record;
  }
  if (!isConfigured()) {
    console.log('[email:skipped] SMTP is not configured.', { to, subject });
    outbox.push(record);
    return record;
  }
  try {
    await transporter().sendMail({
      from: process.env.SMTP_FROM,
      to,
      subject,
      html,
    });
    record.status = 'sent';
    outbox.push(record);
    return record;
  } catch (error) {
    record.status = 'failed';
    record.error = error.message;
    outbox.push(record);
    console.error('[email:failed]', { to, subject, error: error.message });
    return record;
  }
}

module.exports = { sendMail, isConfigured, outbox };

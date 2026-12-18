const cron = require('node-cron');
const { sendDeadlineReminders, closeExpiredOpportunities } = require('../services/opportunityService');

async function runScheduledJobs() {
  const reminders = await sendDeadlineReminders();
  const closed = await closeExpiredOpportunities();
  return { reminders, closed };
}

function startJobs() {
  if (process.env.NODE_ENV === 'test') return null;
  return cron.schedule('0 * * * *', () => {
    runScheduledJobs().catch((error) => console.error('[jobs]', error.message));
  });
}

module.exports = { startJobs, runScheduledJobs };

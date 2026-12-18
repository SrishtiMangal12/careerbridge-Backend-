require('dotenv').config();

const http = require('http');
const app = require('./app');
const { connectDatabase, disconnectDatabase } = require('./config/database');
const { ensureAdmin } = require('./services/authService');
const { startJobs } = require('./jobs/scheduler');
const { seedCompanies } = require('./seeders/seedCompanies');

async function startServer() {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is required.');
  await connectDatabase();
  await ensureAdmin();
  const companySeed = await seedCompanies();
  console.log(`Company seed check: ${companySeed.inserted} inserted, ${companySeed.preserved} preserved.`);

  const server = http.createServer(app);
  const port = Number(process.env.PORT) || 5000;
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, resolve);
  });
  const scheduledJobs = startJobs();
  console.log(`Career Bridge API listening on port ${port}.`);

  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    scheduledJobs?.stop();
    server.close(async (error) => {
      try {
        await disconnectDatabase();
        if (error) throw error;
        process.exitCode = 0;
      } catch (shutdownError) {
        console.error('[shutdown]', shutdownError);
        process.exitCode = 1;
      }
    });
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  return server;
}

if (require.main === module) {
  startServer().catch(async (error) => {
    console.error('[startup]', error);
    await disconnectDatabase().catch(() => {});
    process.exitCode = 1;
  });
}

module.exports = { startServer };
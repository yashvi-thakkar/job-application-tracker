require('dotenv').config();
const mongoose = require('mongoose');
const { createApp } = require('./app');

const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/job_tracker';

async function main() {
  // Never run a public deployment without a password: the data is private.
  if (process.env.NODE_ENV === 'production' && !process.env.APP_PASSWORD && process.env.ALLOW_NO_PASSWORD !== 'true') {
    throw new Error('APP_PASSWORD is not set. Set it (or ALLOW_NO_PASSWORD=true for a public demo) before starting in production.');
  }
  console.log(process.env.APP_PASSWORD ? 'Password login: ON' : 'Password login: OFF (APP_PASSWORD not set)');
  await mongoose.connect(MONGODB_URI);
  console.log(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
  await mongoose.model('Application').syncIndexes();
  // SEED_DEMO=true: fill an EMPTY database with the 230 fictional demo applications (for the live demo).
  if (process.env.SEED_DEMO === 'true') {
    const Application = mongoose.model('Application');
    if ((await Application.estimatedDocumentCount()) === 0) {
      const rows = require('../seed/demo_applications.json');
      await Application.insertMany(rows);
      console.log(`Seeded ${rows.length} demo applications`);
    }
  }
  createApp().listen(PORT, process.env.HOST || '0.0.0.0', () => console.log(`API running on http://localhost:${PORT}/api`));
}

main().catch((err) => {
  console.error('Failed to start:', err.message);
  process.exit(1);
});

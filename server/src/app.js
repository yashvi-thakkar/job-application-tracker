const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const mongoose = require('mongoose');
const applications = require('./routes/applications');
const stats = require('./routes/stats');
const { STATUSES } = require('./models/Application');
const { authRoutes, requireAuth } = require('./auth');

function createApp() {
  const app = express();
  app.set('trust proxy', 1); // behind Render/Railway's proxy: real client IP + HTTPS detection
  app.use(cors({ origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true }));
  app.use(express.json({ limit: '5mb' }));
  if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

  app.get('/api/health', (req, res) => res.json({
    ok: true, db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  }));
  // Password login (only when APP_PASSWORD is set). Everything below needs a session.
  app.use(authRoutes());
  app.use(requireAuth);

  app.get('/api/meta', (req, res) => res.json({ statuses: STATUSES }));
  app.use('/api/applications', applications);
  app.use('/api/stats', stats);
  app.use('/api', (req, res) => res.status(404).json({ message: 'Not found' }));

  // Serve the built frontends if present: React at /, Angular at /angular/
  const root = path.join(__dirname, '..', '..');
  const angularDist = path.join(root, 'client-angular', 'dist', 'client-angular', 'browser');
  const reactDist = path.join(root, 'client-react', 'dist');
  if (fs.existsSync(angularDist)) {
    app.use('/angular', express.static(angularDist));
    app.get(/^\/angular(\/.*)?$/, (req, res) => res.sendFile(path.join(angularDist, 'index.html')));
  }
  if (fs.existsSync(reactDist)) {
    app.use(express.static(reactDist));
    app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(reactDist, 'index.html')));
  }

  // Error handler: turn Mongoose validation errors into 400s
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: Object.values(err.errors).map((e) => e.message).join('; ') });
    }
    if (err.name === 'CastError') return res.status(400).json({ message: `Invalid value for ${err.path}` });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON body' });
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  });
  return app;
}

module.exports = { createApp };

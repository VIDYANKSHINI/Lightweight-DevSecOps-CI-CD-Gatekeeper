'use strict';

const express = require('express');

const app = express();
const PORT = parseInt(process.env.PORT, 10) || 3000;
const APP_ENV = process.env.APP_ENV || 'development';
const APP_VERSION = process.env.APP_VERSION || '1.0.0';
const COMMIT_SHA = process.env.COMMIT_SHA || 'local';

app.disable('x-powered-by');
app.use(express.json());

// Basic security headers for a lightweight stateless API
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

app.get('/', (req, res) => {
  res.status(200).json({
    service: 'Lightweight DevSecOps CI/CD Gatekeeper API',
    status: 'running',
    environment: APP_ENV,
    version: APP_VERSION,
    commit: COMMIT_SHA,
    endpoints: {
      health: '/health',
      info: '/api/info'
    }
  });
});

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString()
  });
});

app.get('/api/info', (req, res) => {
  const mem = process.memoryUsage();
  res.status(200).json({
    nodeVersion: process.version,
    platform: process.platform,
    architecture: process.arch,
    environment: APP_ENV,
    version: APP_VERSION,
    commit: COMMIT_SHA,
    memoryMB: {
      rss: Number((mem.rss / 1024 / 1024).toFixed(2)),
      heapUsed: Number((mem.heapUsed / 1024 / 1024).toFixed(2))
    },
    security: {
      stateless: true,
      hardcodedSecrets: false,
      runningAsRoot: typeof process.getuid === 'function' ? process.getuid() === 0 : false
    }
  });
});

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`Gatekeeper API listening on port ${PORT} (env=${APP_ENV}, commit=${COMMIT_SHA})`);
});

// Graceful shutdown for clean container restarts
function shutdown(signal) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

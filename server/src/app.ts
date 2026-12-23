import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';

import config from './config';
import routes from './routes';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { databaseAnswers } from './utils/readiness';

const app = express();

// Security middleware
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

// CORS configuration for public license endpoints (allow any origin)
// These endpoints are called by pharmacy client applications from various domains
const publicCorsOptions: cors.CorsOptions = {
  origin: '*', // Allow any origin for public endpoints
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'X-License-Key', 'X-Device-Id'],
};

// CORS configuration for admin routes (restricted to admin frontend origin)
const adminCorsOptions: cors.CorsOptions = {
  origin: config.cors.origin,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

// Handle preflight requests explicitly for all routes
app.options('*', (req, res, next) => {
  if (req.path.startsWith('/api/public')) {
    return cors(publicCorsOptions)(req, res, next);
  }
  return cors(adminCorsOptions)(req, res, next);
});

// Apply CORS based on route - public routes get permissive CORS, admin routes get restricted
app.use((req, res, next) => {
  if (req.path.startsWith('/api/public')) {
    return cors(publicCorsOptions)(req, res, next);
  }
  return cors(adminCorsOptions)(req, res, next);
});

// Rate limiting
const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
  message: {
    success: false,
    error: 'Too many requests, please try again later.',
    code: 'RATE_LIMITED',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api', limiter);

// Failed sign-ins only: a good one doesn't count
const signInLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxFailedSignIns,
  skipSuccessfulRequests: true,
  message: {
    success: false,
    error: 'Too many failed sign-ins, please try again later.',
    code: 'RATE_LIMITED',
  },
  standardHeaders: false,
  legacyHeaders: false,
});

app.use('/api/auth/login', signInLimiter);

const publicLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  message: {
    success: false,
    error: 'Too many verification requests, please try again later.',
    code: 'RATE_LIMITED',
  },
});

app.use('/api/public', publicLimiter);

// Body parsing. Nothing that calls this server compresses what it sends, so a
// compressed body is refused (415) instead of being unpacked.
app.use(express.json({ limit: '10mb', inflate: false }));
app.use(express.urlencoded({ extended: true, limit: '10mb', inflate: false }));

// Request logging
if (config.nodeEnv !== 'test') {
  app.use(morgan(config.isProduction ? 'combined' : 'dev'));
}

// Trust proxy (for rate limiting behind reverse proxy): TRUST_PROXY hops
app.set('trust proxy', config.trustProxy);

// Health check endpoint. `ip` is the caller's address as the server sees it:
// if it isn't your own public IP, TRUST_PROXY doesn't match the proxies in front.
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), ip: req.ip });
});

// For a monitor: can it work, its database included?
app.get('/api/health/ready', async (_req, res) => {
  const ready = await databaseAnswers();
  res.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'unavailable' });
});

// API routes
app.use('/api', routes);

// 404 handler
app.use(notFoundHandler);

// Error handler
app.use(errorHandler);

export default app;

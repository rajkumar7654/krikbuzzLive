import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const envPath = join(__dirname, '.env');
console.log('Loading env from:', envPath);
const result = dotenv.config({ path: envPath });
console.log('Dotenv config result:', result);
console.log('DATABASE_URL from process.env:', process.env.DATABASE_URL);

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL not set in environment variables');
  process.exit(1);
}
if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET not set in environment variables');
  process.exit(1);
}
if (!process.env.ADMIN_EMAIL) {
  console.error('ADMIN_EMAIL not set in environment variables');
  process.exit(1);
}
if (!process.env.ADMIN_PASSWORD) {
  console.error('ADMIN_PASSWORD not set in environment variables');
  process.exit(1);
}
if (!process.env.ADMIN_NAME) {
  console.error('ADMIN_NAME not set in environment variables');
  process.exit(1);
}
if (!process.env.RUN_SIMULATOR) {
  process.env.RUN_SIMULATOR = 'true';
}
if (!process.env.GEMINI_API_KEY) {
  console.warn('GEMINI_API_KEY not set - AI features will use fallback');
}
console.log('DATABASE_URL loaded:', process.env.DATABASE_URL ? 'YES' : 'NO');

import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import cors from 'cors';
import { initDb } from './db.js';
import authRoutes from './routes/auth.js';
import matchRoutes from './routes/matches.js';
import { setupWebSocket } from './socket.js';
import { seedAdmin } from './services/auth.js';
import { loadModels } from './models/index.js';
import { startSimulator } from './services/simulator.js';

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', join(__dirname, 'views'));

app.use(express.static(join(__dirname, '../frontend/dist')));

// CORS configuration
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  'https://krikbuzz-live-coral-pi.vercel.app',
  'https://krikbuzz-live-steel-nine.vercel.app'
];
app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true
}));

app.use(helmet());
app.use(express.json({ limit: '10kb' }));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { error: 'Too many requests' }
});

app.use('/api/', limiter);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRoutes);
app.use('/api/matches', matchRoutes);

app.get('/', (req, res) => {
  res.sendFile(join(__dirname, '../frontend/dist/index.html'));
});

app.use((req, res) => {
  if (!req.path.startsWith('/api')) {
    res.sendFile(join(__dirname, '../frontend/dist/index.html'));
  } else {
    res.status(404).json({ error: 'Not found' });
  }
});

const server = app.listen(PORT, async () => {
  console.log(`Server running on port ${PORT}`);
  if (process.env.NODE_ENV !== 'test') {
    loadModels();
    await initDb();
    await seedAdmin();
    if (process.env.RUN_SIMULATOR === 'true') {
      startSimulator('demo');
    }
  }
  setupWebSocket(server);
});

export default app;

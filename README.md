# Krikbuzz Live - Real-time Cricket Match Centre

A full-stack real-time cricket match application with live scoring, predictions, chat, AI commentary, and voice input.

## Features

- **Real-time Match Updates**: WebSocket-based live ball-by-ball updates
- **Match Simulation**: Automated cricket match simulator with realistic scoring
- **Predictions & Leaderboard**: Users predict runs per over and compete on leaderboard
- **Live Chat**: Real-time chat with moderation (local + AI)
- **AI Commentary**: Auto-generated commentary using Groq AI
- **Ask AI**: Ask questions about the match state
- **Voice Input**: Speech-to-text for chat messages
- **PWA Support**: Progressive Web App with manifest
- **Push Notifications**: Web push subscription support

## Tech Stack

### Backend
- Node.js with Express 5
- PostgreSQL (Aiven) with Sequelize ORM
- WebSocket (ws) for real-time updates
- JWT authentication
- Zod for validation
- Helmet & rate limiting for security
- Groq AI for commentary and moderation

### Frontend
- React 19 with Vite
- TailwindCSS for styling
- Lucide React for icons
- Web Speech API for voice input

## Environment Variables

Create `backend/.env`:

```env
# Server
PORT=3000
NODE_ENV=development

# Database (Aiven PostgreSQL)
DATABASE_URL=postgresql://user:password@host:port/database
DB_CA=

# Admin seed
ADMIN_EMAIL=admin@krikbuzz.com
ADMIN_PASSWORD=admin123
ADMIN_NAME=Admin

# JWT
JWT_SECRET=your-secret-key-here

# Groq AI (optional, for commentary/moderation)
GROQ_API_KEY=your-groq-api-key
GROQ_MODEL=llama3-8b-8192

# Redis (optional)
REDIS_URL=

# Simulator (only one instance should run this)
RUN_SIMULATOR=true

# VAPID for Push Notifications (optional)
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_EMAIL=
```

## Installation

```bash
# Install root dependencies
npm install

# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

## Running the Application

### Development

```bash
# Start backend (from root)
npm start

# Start frontend (from root)
npm run dev:client

# Or run both together
npm run dev
```

The backend runs on `http://localhost:3000`
The frontend runs on `http://localhost:5173`

In development, Vite proxies `/api` and `/ws` to the backend. Set
`VITE_BACKEND_URL` in `frontend/.env` if the backend is not on port 3000.
All browsers join the shared `demo` match; the server runs its simulator and
broadcasts score updates to every connected browser.

### Production

```bash
# Build frontend
cd frontend
npm run build

# Start backend (serves static files from frontend/dist)
cd ../backend
npm start
```

## API Endpoints

### Health
- `GET /api/health` - Health check

### Auth
- `POST /api/auth/signup` - Create user account
- `POST /api/auth/login` - Login and get JWT token

### Matches
- `GET /api/matches` - List all matches
- `GET /api/matches/:id` - Get match details
- `GET /api/matches/:id/balls` - Get balls (with `?since=N` for replay)
- `POST /api/matches/:id/simulate` (admin) - Bowl one ball
- `POST /api/matches/:id/predictions` (auth) - Submit prediction
- `GET /api/matches/:id/leaderboard` - Get leaderboard
- `POST /api/matches/:id/chat` (auth) - Send chat message
- `GET /api/matches/:id/chat` - Get chat history
- `POST /api/matches/:id/ask` (auth) - Ask AI about match
- `POST /api/matches/:id/summary` (admin) - Generate AI summary
- `GET /api/matches/:id/summaries` - Get summaries
- `POST /api/matches/push/subscribe` (auth) - Subscribe to push notifications

### WebSocket
- `ws://localhost:3000/ws?matchId=:id&since=N` - Connect to match updates

## Testing

```bash
# Run backend tests
npm test

# Run WebSocket load test (50 clients)
npm run test:websocket
```

## Deployment

### Backend Deployment

1. Set environment variables on your hosting platform
2. Build the frontend: `cd client && npm run build`
3. Deploy the server directory
4. Ensure only one instance runs the simulator (set `RUN_SIMULATOR=true` on one instance only)

### Frontend Deployment

The frontend is built into `client/dist` and served by the backend Express server.

### Database

The app uses PostgreSQL. For production, use Aiven or any managed PostgreSQL service.

### Monitoring

- Health endpoint: `GET /api/health`
- WebSocket connection status shown in UI
- Check logs for errors

## Project Structure

```
LiveProject/
├── backend/            # Backend
│   ├── models/         # Sequelize models
│   ├── routes/         # Express routes
│   ├── services/       # Business logic
│   ├── middleware/     # Auth middleware
│   ├── tests/          # Vitest tests
│   ├── views/          # EJS templates
│   └── index.js        # Server entry
├── frontend/           # Frontend (React + Vite)
│   ├── src/
│   ├── public/
│   └── index.html
├── scripts/            # Utility scripts
│   └── test-websocket.js
└── README.md
```

## License

MIT

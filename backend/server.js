require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const http = require('http');
const { attachSockets } = require('./socket');

// Import routes
const authRoutes = require('./api/routes/auth');
const teamsRoutes = require('./api/routes/teams');
const playersRoutes = require('./api/routes/players');
const tournamentsRoutes = require('./api/routes/tournaments');
const matchesRoutes = require('./api/routes/matches');
const statsRoutes = require('./api/routes/stats');
const adminRoutes = require('./api/routes/admin');
const chatRoutes = require('./api/routes/chat');
const aiRoutes = require('./api/routes/ai');

const { TournamentMatch } = require('./models');

const app = express();
const server = http.createServer(app);

// ==================== CORS & MIDDLEWARE ====================
const allowedOrigins = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'https://cricket-hub-y63h.vercel.app',   // add your Vercel URL
  process.env.FRONTEND_URL
].filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true); // allow non-browser requests
    if (allowedOrigins.includes(origin)) return callback(null, true);
    callback(new Error('CORS not allowed'));
  },
  credentials: true,
  methods: ['GET','POST','PUT','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization']
}));

app.use(express.json());

// Cookie parser middleware
app.use((req, res, next) => {
  const cookieHeader = req.headers.cookie;
  req.cookies = {};
  if (cookieHeader) {
    cookieHeader.split(';').forEach(cookie => {
      const [name, value] = cookie.trim().split('=');
      req.cookies[name] = value;
    });
  }
  next();
});

// ==================== SOCKET.IO ====================
const io = attachSockets(server, allowedOrigins);

// Broadcast functions
const broadcastScoreUpdate = (matchId, tournamentId, matchData) => {
  io.to(`match_${matchId}`).emit('score_update', matchData);
  if (tournamentId) {
    io.to(`tournament_${tournamentId}`).emit('match_update', matchData);
  }
};

const broadcastTournamentUpdate = (tournamentId, data) => {
  io.to(`tournament_${tournamentId}`).emit('tournament_update', data);
};

// Pass broadcast functions to routes
tournamentsRoutes.setBroadcastFunctions(broadcastScoreUpdate, broadcastTournamentUpdate);
matchesRoutes.setBroadcastFunctions(broadcastScoreUpdate, broadcastTournamentUpdate);

// ==================== API ROUTES ====================

// Health check
app.get('/api/', (req, res) => {
  res.json({ message: 'Cricket League Management System API', version: '2.0.0' });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

// Register routes
app.use('/api/auth', authRoutes);
app.use('/api/teams', teamsRoutes);
app.use('/api/players', playersRoutes);
app.use('/api/tournaments', tournamentsRoutes);
app.use('/api/tournament-matches', matchesRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/ai', aiRoutes);

// Compatibility route for old /api/matches endpoints
app.get('/api/matches/live', async (req, res) => {
  try {
    const matches = await TournamentMatch.find({ status: 'live' })
      .sort({ match_date: -1 })
      .select('-_id -__v');
    res.json(matches);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch live matches' });
  }
});

app.get('/api/matches/upcoming', async (req, res) => {
  try {
    const matches = await TournamentMatch.find({
      status: { $in: ['scheduled', 'pending'] }
    })
      .sort({ match_date: 1 })
      .limit(10)
      .select('-_id -__v');
    res.json(matches);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch upcoming matches' });
  }
});

// Errors raised before a route runs (bad JSON, blocked origin).
app.use((error, req, res, next) => {
  if (error.message === 'CORS not allowed') {
    return res.status(403).json({ detail: 'Origin not allowed' });
  }
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ detail: 'Request body is not valid JSON' });
  }
  console.error('Unhandled error:', error);
  res.status(500).json({ detail: 'Internal server error' });
});

// ==================== SERVER ====================
// Tests import the app and start it themselves.
if (require.main === module) {
  const { MONGO_URL, DB_NAME = 'cricket_league', PORT = 8001 } = process.env;
  if (!MONGO_URL) {
    throw new Error('MONGO_URL is not set. See .env.example.');
  }

  mongoose.connect(`${MONGO_URL}/${DB_NAME}`)
    .catch(err => console.error('MongoDB connection error:', err));

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = { app, server, io };

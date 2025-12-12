require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const bcrypt = require('bcryptjs');
const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const { GoogleGenerativeAI } = require('@google/generative-ai');

const { User, Session, Team, Player, Match, ChatMessage, Prediction } = require('./models');
const { authenticate, requireAdmin, requireManagerOrAdmin, generateToken } = require('./middleware');

const app = express();
const server = http.createServer(app);

// Socket.IO setup
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
    credentials: true
  }
});

// Middleware
app.use(cors({
  origin: '*',
  credentials: true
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

// MongoDB Connection
const MONGO_URL = process.env.MONGO_URL;
const DB_NAME = process.env.DB_NAME || 'cricket_league';

mongoose.connect(`${MONGO_URL}/${DB_NAME}`)
  .then(() => console.log('Connected to MongoDB'))
  .catch(err => console.error('MongoDB connection error:', err));

// Gemini AI Setup
let genAI = null;
if (process.env.GEMINI_API_KEY) {
  genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
}

// ==================== SOCKET.IO HANDLERS ====================
const activeUsers = new Map(); // matchId -> Set of users

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);
  
  // Join match room for live chat
  socket.on('join_match', async ({ match_id, user }) => {
    socket.join(`match_${match_id}`);
    socket.matchId = match_id;
    socket.user = user;
    
    if (!activeUsers.has(match_id)) {
      activeUsers.set(match_id, new Set());
    }
    activeUsers.get(match_id).add(user?.name || 'Anonymous');
    
    // Send recent messages
    const recentMessages = await ChatMessage.find({ match_id })
      .sort({ created_at: -1 })
      .limit(50)
      .select('-_id -__v');
    
    socket.emit('recent_messages', recentMessages.reverse());
    
    // Broadcast viewer count
    io.to(`match_${match_id}`).emit('viewer_count', activeUsers.get(match_id).size);
  });
  
  // Send chat message
  socket.on('send_message', async ({ match_id, message, user }) => {
    try {
      const chatMessage = new ChatMessage({
        message_id: `msg_${uuidv4().slice(0, 12)}`,
        match_id,
        user_id: user?.user_id || 'anonymous',
        user_name: user?.name || 'Anonymous',
        user_picture: user?.picture,
        message,
        created_at: new Date()
      });
      
      await chatMessage.save();
      
      io.to(`match_${match_id}`).emit('new_message', {
        message_id: chatMessage.message_id,
        match_id,
        user_id: chatMessage.user_id,
        user_name: chatMessage.user_name,
        user_picture: chatMessage.user_picture,
        message: chatMessage.message,
        created_at: chatMessage.created_at
      });
    } catch (error) {
      console.error('Error sending message:', error);
    }
  });
  
  // Leave match room
  socket.on('leave_match', ({ match_id }) => {
    socket.leave(`match_${match_id}`);
    if (activeUsers.has(match_id) && socket.user) {
      activeUsers.get(match_id).delete(socket.user.name);
      io.to(`match_${match_id}`).emit('viewer_count', activeUsers.get(match_id).size);
    }
  });
  
  socket.on('disconnect', () => {
    if (socket.matchId && activeUsers.has(socket.matchId) && socket.user) {
      activeUsers.get(socket.matchId).delete(socket.user.name);
      io.to(`match_${socket.matchId}`).emit('viewer_count', activeUsers.get(socket.matchId).size);
    }
    console.log('User disconnected:', socket.id);
  });
});

// Function to broadcast score updates
const broadcastScoreUpdate = (matchId, matchData) => {
  io.to(`match_${matchId}`).emit('score_update', matchData);
};

// ==================== API ROUTES ====================

// Root endpoint
app.get('/api/', (req, res) => {
  res.json({ message: 'Cricket League Management System API', version: '1.0.0' });
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

// ==================== AUTH ROUTES ====================

// Register
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, name, role = 'spectator' } = req.body;
    
    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(400).json({ detail: 'Email already registered' });
    }
    
    const user_id = `user_${uuidv4().slice(0, 12)}`;
    const password_hash = await bcrypt.hash(password, 10);
    
    const user = new User({
      user_id,
      email,
      name,
      password_hash,
      role,
      created_at: new Date()
    });
    
    await user.save();
    
    const token = generateToken(user);
    
    res.json({
      access_token: token,
      token_type: 'bearer',
      user: {
        user_id,
        email,
        name,
        role,
        picture: null,
        team_id: null,
        player_id: null
      }
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ detail: 'Registration failed' });
  }
});

// Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ detail: 'Invalid credentials' });
    }
    
    const validPassword = await bcrypt.compare(password, user.password_hash || '');
    if (!validPassword) {
      return res.status(401).json({ detail: 'Invalid credentials' });
    }
    
    const token = generateToken(user);
    
    res.json({
      access_token: token,
      token_type: 'bearer',
      user: {
        user_id: user.user_id,
        email: user.email,
        name: user.name,
        role: user.role,
        picture: user.picture,
        team_id: user.team_id,
        player_id: user.player_id
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ detail: 'Login failed' });
  }
});

// OAuth Session
app.post('/api/auth/session', async (req, res) => {
  try {
    const { session_id } = req.body;
    
    const response = await axios.get(
      'https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data',
      { headers: { 'X-Session-ID': session_id } }
    );
    
    const oauthData = response.data;
    
    let user = await User.findOne({ email: oauthData.email });
    
    if (user) {
      user.name = oauthData.name;
      user.picture = oauthData.picture;
      await user.save();
    } else {
      const user_id = `user_${uuidv4().slice(0, 12)}`;
      user = new User({
        user_id,
        email: oauthData.email,
        name: oauthData.name,
        picture: oauthData.picture,
        role: 'spectator',
        created_at: new Date()
      });
      await user.save();
    }
    
    const session_token = oauthData.session_token || `session_${uuidv4()}`;
    const expires_at = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    
    await Session.create({
      user_id: user.user_id,
      session_token,
      expires_at,
      created_at: new Date()
    });
    
    res.cookie('session_token', session_token, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });
    
    res.json({
      user: {
        user_id: user.user_id,
        email: user.email,
        name: user.name,
        role: user.role,
        picture: user.picture,
        team_id: user.team_id,
        player_id: user.player_id
      }
    });
  } catch (error) {
    console.error('OAuth error:', error);
    res.status(401).json({ detail: 'OAuth failed' });
  }
});

// Get current user
app.get('/api/auth/me', authenticate, (req, res) => {
  res.json({
    user_id: req.user.user_id,
    email: req.user.email,
    name: req.user.name,
    role: req.user.role,
    picture: req.user.picture,
    team_id: req.user.team_id,
    player_id: req.user.player_id
  });
});

// Logout
app.post('/api/auth/logout', async (req, res) => {
  const session_token = req.cookies?.session_token;
  if (session_token) {
    await Session.deleteOne({ session_token });
  }
  res.clearCookie('session_token', { path: '/', sameSite: 'none', secure: true });
  res.json({ message: 'Logged out successfully' });
});

// ==================== TEAMS ROUTES ====================

app.get('/api/teams', async (req, res) => {
  try {
    const teams = await Team.find().select('-_id -__v');
    res.json(teams);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch teams' });
  }
});

app.get('/api/teams/:teamId', async (req, res) => {
  try {
    const team = await Team.findOne({ team_id: req.params.teamId }).select('-_id -__v');
    if (!team) {
      return res.status(404).json({ detail: 'Team not found' });
    }
    res.json(team);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch team' });
  }
});

app.post('/api/teams', authenticate, requireAdmin, async (req, res) => {
  try {
    const team_id = `team_${uuidv4().slice(0, 8)}`;
    const team = new Team({
      team_id,
      ...req.body,
      created_at: new Date()
    });
    await team.save();
    res.json(team.toObject({ versionKey: false }));
  } catch (error) {
    res.status(500).json({ detail: 'Failed to create team' });
  }
});

app.put('/api/teams/:teamId', authenticate, requireManagerOrAdmin, async (req, res) => {
  try {
    if (req.user.role === 'manager' && req.user.team_id !== req.params.teamId) {
      return res.status(403).json({ detail: 'Can only update your own team' });
    }
    
    const team = await Team.findOneAndUpdate(
      { team_id: req.params.teamId },
      { $set: req.body },
      { new: true }
    ).select('-_id -__v');
    
    if (!team) {
      return res.status(404).json({ detail: 'Team not found' });
    }
    res.json(team);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to update team' });
  }
});

app.delete('/api/teams/:teamId', authenticate, requireAdmin, async (req, res) => {
  try {
    const result = await Team.deleteOne({ team_id: req.params.teamId });
    if (result.deletedCount === 0) {
      return res.status(404).json({ detail: 'Team not found' });
    }
    res.json({ message: 'Team deleted successfully' });
  } catch (error) {
    res.status(500).json({ detail: 'Failed to delete team' });
  }
});

app.get('/api/teams/:teamId/players', async (req, res) => {
  try {
    const players = await Player.find({ team_id: req.params.teamId }).select('-_id -__v');
    res.json(players);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch players' });
  }
});

// ==================== PLAYERS ROUTES ====================

app.get('/api/players', async (req, res) => {
  try {
    const query = req.query.team_id ? { team_id: req.query.team_id } : {};
    const players = await Player.find(query).select('-_id -__v');
    res.json(players);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch players' });
  }
});

app.get('/api/players/:playerId', async (req, res) => {
  try {
    const player = await Player.findOne({ player_id: req.params.playerId }).select('-_id -__v');
    if (!player) {
      return res.status(404).json({ detail: 'Player not found' });
    }
    res.json(player);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch player' });
  }
});

app.post('/api/players', authenticate, requireManagerOrAdmin, async (req, res) => {
  try {
    const team = await Team.findOne({ team_id: req.body.team_id });
    if (!team) {
      return res.status(404).json({ detail: 'Team not found' });
    }
    
    if (req.user.role === 'manager' && req.user.team_id !== req.body.team_id) {
      return res.status(403).json({ detail: 'Can only add players to your own team' });
    }
    
    const player_id = `player_${uuidv4().slice(0, 8)}`;
    const player = new Player({
      player_id,
      ...req.body,
      created_at: new Date()
    });
    await player.save();
    res.json(player.toObject({ versionKey: false }));
  } catch (error) {
    res.status(500).json({ detail: 'Failed to create player' });
  }
});

app.put('/api/players/:playerId', authenticate, requireManagerOrAdmin, async (req, res) => {
  try {
    const player = await Player.findOne({ player_id: req.params.playerId });
    if (!player) {
      return res.status(404).json({ detail: 'Player not found' });
    }
    
    if (req.user.role === 'manager' && req.user.team_id !== player.team_id) {
      return res.status(403).json({ detail: 'Can only update players in your own team' });
    }
    
    const updated = await Player.findOneAndUpdate(
      { player_id: req.params.playerId },
      { $set: req.body },
      { new: true }
    ).select('-_id -__v');
    
    res.json(updated);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to update player' });
  }
});

app.delete('/api/players/:playerId', authenticate, requireManagerOrAdmin, async (req, res) => {
  try {
    const player = await Player.findOne({ player_id: req.params.playerId });
    if (!player) {
      return res.status(404).json({ detail: 'Player not found' });
    }
    
    if (req.user.role === 'manager' && req.user.team_id !== player.team_id) {
      return res.status(403).json({ detail: 'Can only delete players from your own team' });
    }
    
    await Player.deleteOne({ player_id: req.params.playerId });
    res.json({ message: 'Player deleted successfully' });
  } catch (error) {
    res.status(500).json({ detail: 'Failed to delete player' });
  }
});

// ==================== MATCHES ROUTES ====================

app.get('/api/matches', async (req, res) => {
  try {
    const query = {};
    if (req.query.status) query.status = req.query.status;
    if (req.query.team_id) {
      query.$or = [{ team1_id: req.query.team_id }, { team2_id: req.query.team_id }];
    }
    
    const matches = await Match.find(query).sort({ match_date: -1 }).select('-_id -__v');
    res.json(matches);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch matches' });
  }
});

app.get('/api/matches/upcoming', async (req, res) => {
  try {
    const matches = await Match.find({ status: 'scheduled' })
      .sort({ match_date: 1 })
      .limit(20)
      .select('-_id -__v');
    res.json(matches);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch upcoming matches' });
  }
});

app.get('/api/matches/live', async (req, res) => {
  try {
    const matches = await Match.find({ status: 'live' }).select('-_id -__v');
    res.json(matches);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch live matches' });
  }
});

app.get('/api/matches/:matchId', async (req, res) => {
  try {
    const match = await Match.findOne({ match_id: req.params.matchId }).select('-_id -__v');
    if (!match) {
      return res.status(404).json({ detail: 'Match not found' });
    }
    res.json(match);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch match' });
  }
});

app.post('/api/matches', authenticate, requireAdmin, async (req, res) => {
  try {
    const { team1_id, team2_id, venue, match_date, overs = 20 } = req.body;
    
    if (team1_id === team2_id) {
      return res.status(400).json({ detail: 'Team cannot play against itself' });
    }
    
    const match_id = `match_${uuidv4().slice(0, 8)}`;
    const match = new Match({
      match_id,
      team1_id,
      team2_id,
      venue,
      match_date: new Date(match_date),
      overs,
      match_type: overs === 20 ? 'T20' : overs === 50 ? 'ODI' : 'Custom',
      status: 'scheduled',
      created_at: new Date()
    });
    await match.save();
    res.json(match.toObject({ versionKey: false }));
  } catch (error) {
    res.status(500).json({ detail: 'Failed to create match' });
  }
});

app.post('/api/matches/:matchId/start', authenticate, requireManagerOrAdmin, async (req, res) => {
  try {
    const { toss_winner, toss_decision } = req.query;
    const match = await Match.findOne({ match_id: req.params.matchId });
    
    if (!match) {
      return res.status(404).json({ detail: 'Match not found' });
    }
    
    if (match.status !== 'scheduled') {
      return res.status(400).json({ detail: 'Match cannot be started' });
    }
    
    const batting_first = toss_decision === 'bat' ? toss_winner : 
      (toss_winner === match.team1_id ? match.team2_id : match.team1_id);
    
    match.status = 'live';
    match.toss_winner = toss_winner;
    match.toss_decision = toss_decision;
    match.innings1 = {
      batting_team_id: batting_first,
      runs: 0,
      wickets: 0,
      overs: 0,
      extras: 0,
      status: 'in_progress'
    };
    
    await match.save();
    broadcastScoreUpdate(match.match_id, match.toObject());
    
    res.json({ message: 'Match started', batting_first });
  } catch (error) {
    res.status(500).json({ detail: 'Failed to start match' });
  }
});

app.put('/api/matches/:matchId/score', authenticate, requireManagerOrAdmin, async (req, res) => {
  try {
    const { innings, runs, wickets, overs, extras = 0 } = req.body;
    const match = await Match.findOne({ match_id: req.params.matchId });
    
    if (!match) {
      return res.status(404).json({ detail: 'Match not found' });
    }
    
    if (match.status !== 'live') {
      return res.status(400).json({ detail: 'Match is not live' });
    }
    
    const inningsKey = innings === 1 ? 'innings1' : 'innings2';
    match[inningsKey] = {
      ...match[inningsKey],
      runs,
      wickets,
      overs,
      extras
    };
    
    await match.save();
    broadcastScoreUpdate(match.match_id, match.toObject());
    
    res.json(match.toObject({ versionKey: false }));
  } catch (error) {
    res.status(500).json({ detail: 'Failed to update score' });
  }
});

app.post('/api/matches/:matchId/switch-innings', authenticate, requireManagerOrAdmin, async (req, res) => {
  try {
    const match = await Match.findOne({ match_id: req.params.matchId });
    
    if (!match || !match.innings1) {
      return res.status(400).json({ detail: 'First innings not started' });
    }
    
    const batting_team = match.innings1.batting_team_id;
    const next_batting = batting_team === match.team1_id ? match.team2_id : match.team1_id;
    
    match.innings1.status = 'completed';
    match.innings2 = {
      batting_team_id: next_batting,
      runs: 0,
      wickets: 0,
      overs: 0,
      extras: 0,
      status: 'in_progress'
    };
    
    await match.save();
    broadcastScoreUpdate(match.match_id, match.toObject());
    
    res.json({ message: 'Innings switched', batting_team: next_batting });
  } catch (error) {
    res.status(500).json({ detail: 'Failed to switch innings' });
  }
});

app.post('/api/matches/:matchId/end', authenticate, requireManagerOrAdmin, async (req, res) => {
  try {
    const { winner_id, result_summary, man_of_match } = req.body;
    const match = await Match.findOne({ match_id: req.params.matchId });
    
    if (!match) {
      return res.status(404).json({ detail: 'Match not found' });
    }
    
    match.status = 'completed';
    match.winner_id = winner_id || null;
    match.result_summary = result_summary;
    match.man_of_match = man_of_match || null;
    if (match.innings1) match.innings1.status = 'completed';
    if (match.innings2) match.innings2.status = 'completed';
    
    await match.save();
    
    // Update team standings
    if (winner_id) {
      const loser_id = winner_id === match.team1_id ? match.team2_id : match.team1_id;
      await Team.updateOne({ team_id: winner_id }, { $inc: { matches_played: 1, matches_won: 1, points: 2 } });
      await Team.updateOne({ team_id: loser_id }, { $inc: { matches_played: 1, matches_lost: 1 } });
    } else {
      await Team.updateOne({ team_id: match.team1_id }, { $inc: { matches_played: 1, matches_drawn: 1, points: 1 } });
      await Team.updateOne({ team_id: match.team2_id }, { $inc: { matches_played: 1, matches_drawn: 1, points: 1 } });
    }
    
    broadcastScoreUpdate(match.match_id, match.toObject());
    
    res.json({ message: 'Match ended successfully' });
  } catch (error) {
    res.status(500).json({ detail: 'Failed to end match' });
  }
});

app.post('/api/matches/generate-schedule', authenticate, requireAdmin, async (req, res) => {
  try {
    const overs = parseInt(req.query.overs) || 20;
    const venue = req.query.venue || 'Main Stadium';
    
    const teams = await Team.find().select('team_id');
    
    if (teams.length < 2) {
      return res.status(400).json({ detail: 'Need at least 2 teams to generate schedule' });
    }
    
    let teamIds = teams.map(t => t.team_id);
    const n = teamIds.length % 2 === 0 ? teamIds.length : teamIds.length + 1;
    if (teamIds.length % 2 === 1) teamIds.push(null);
    
    const matches = [];
    const startDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    
    for (let round = 0; round < n - 1; round++) {
      for (let i = 0; i < n / 2; i++) {
        const team1 = teamIds[i];
        const team2 = teamIds[n - 1 - i];
        
        if (team1 && team2) {
          const matchDate = new Date(startDate);
          matchDate.setDate(matchDate.getDate() + round * 3 + i);
          
          matches.push({
            match_id: `match_${uuidv4().slice(0, 8)}`,
            team1_id: team1,
            team2_id: team2,
            venue,
            match_date: matchDate,
            overs,
            match_type: overs === 20 ? 'T20' : overs === 50 ? 'ODI' : 'Custom',
            status: 'scheduled',
            created_at: new Date()
          });
        }
      }
      teamIds = [teamIds[0], teamIds[n - 1], ...teamIds.slice(1, n - 1)];
    }
    
    if (matches.length > 0) {
      await Match.insertMany(matches);
    }
    
    res.json({ message: `Generated ${matches.length} matches`, matches_count: matches.length });
  } catch (error) {
    res.status(500).json({ detail: 'Failed to generate schedule' });
  }
});

// ==================== STATS ROUTES ====================

app.get('/api/stats/standings', async (req, res) => {
  try {
    const teams = await Team.find().sort({ points: -1, net_run_rate: -1 }).select('-_id -__v');
    
    const result = teams.map((team, idx) => ({
      position: idx + 1,
      team_id: team.team_id,
      name: team.name,
      short_name: team.short_name,
      logo_url: team.logo_url,
      matches_played: team.matches_played,
      won: team.matches_won,
      lost: team.matches_lost,
      drawn: team.matches_drawn,
      points: team.points,
      nrr: team.net_run_rate
    }));
    
    res.json(result);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch standings' });
  }
});

app.get('/api/stats/leaderboard/batting', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const players = await Player.find({ matches: { $gt: 0 } })
      .sort({ runs: -1 })
      .limit(limit)
      .select('-_id -__v');
    
    const result = players.map(p => ({
      player_id: p.player_id,
      name: p.name,
      team_id: p.team_id,
      matches: p.matches,
      runs: p.runs,
      average: p.matches > 0 ? (p.runs / p.matches).toFixed(2) : 0,
      strike_rate: p.balls_faced > 0 ? ((p.runs / p.balls_faced) * 100).toFixed(2) : 0,
      highest_score: p.highest_score,
      fours: p.fours,
      sixes: p.sixes,
      fifties: p.fifties,
      hundreds: p.hundreds
    }));
    
    res.json(result);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch batting leaderboard' });
  }
});

app.get('/api/stats/leaderboard/bowling', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const players = await Player.find({ wickets: { $gt: 0 } })
      .sort({ wickets: -1 })
      .limit(limit)
      .select('-_id -__v');
    
    const result = players.map(p => {
      const overs = p.balls_bowled > 0 ? p.balls_bowled / 6 : 0;
      return {
        player_id: p.player_id,
        name: p.name,
        team_id: p.team_id,
        matches: p.matches,
        wickets: p.wickets,
        overs: overs.toFixed(1),
        runs_conceded: p.runs_conceded,
        average: p.wickets > 0 ? (p.runs_conceded / p.wickets).toFixed(2) : 0,
        economy: overs > 0 ? (p.runs_conceded / overs).toFixed(2) : 0,
        best_bowling: p.best_bowling
      };
    });
    
    res.json(result);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch bowling leaderboard' });
  }
});

// ==================== AI PREDICTION ROUTES ====================

app.get('/api/ai/predict/:playerId', authenticate, async (req, res) => {
  try {
    if (!genAI) {
      return res.status(400).json({ detail: 'AI service not configured. Please provide GEMINI_API_KEY.' });
    }
    
    const player = await Player.findOne({ player_id: req.params.playerId });
    if (!player) {
      return res.status(404).json({ detail: 'Player not found' });
    }
    
    const team = await Team.findOne({ team_id: player.team_id });
    
    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
    
    const prompt = `You are a cricket analyst AI. Based on the following player statistics, provide a brief performance prediction for their next match.

Player: ${player.name}
Team: ${team?.name || 'Unknown'}
Role: ${player.role}
Batting Style: ${player.batting_style}
Bowling Style: ${player.bowling_style || 'N/A'}

Career Statistics:
- Matches: ${player.matches}
- Runs: ${player.runs}
- Batting Average: ${player.matches > 0 ? (player.runs / player.matches).toFixed(2) : 0}
- Strike Rate: ${player.balls_faced > 0 ? ((player.runs / player.balls_faced) * 100).toFixed(2) : 0}
- Highest Score: ${player.highest_score}
- Fifties: ${player.fifties}, Hundreds: ${player.hundreds}
- Wickets: ${player.wickets}
- Bowling Economy: ${player.balls_bowled > 0 ? (player.runs_conceded / (player.balls_bowled / 6)).toFixed(2) : 0}
- Best Bowling: ${player.best_bowling}
- Catches: ${player.catches}

Provide a prediction in this format:
1. Expected performance (2-3 sentences)
2. Predicted runs range (e.g., 25-40)
3. Predicted wickets (if bowler/all-rounder)
4. Key strengths to watch
5. Confidence level (High/Medium/Low)

Keep the response concise and engaging for cricket fans.`;

    const result = await model.generateContent(prompt);
    const predictionText = result.response.text();
    
    // Parse prediction for structured data
    const runsMatch = predictionText.match(/(\d+)-(\d+)\s*runs?/i);
    const wicketsMatch = predictionText.match(/(\d+)(?:-(\d+))?\s*wickets?/i);
    const confidenceMatch = predictionText.match(/(high|medium|low)\s*confidence/i);
    
    const prediction = {
      prediction_id: `pred_${uuidv4().slice(0, 8)}`,
      player_id: player.player_id,
      player_name: player.name,
      team_name: team?.name,
      prediction_text: predictionText,
      predicted_runs: runsMatch ? Math.round((parseInt(runsMatch[1]) + parseInt(runsMatch[2])) / 2) : null,
      predicted_wickets: wicketsMatch ? parseInt(wicketsMatch[1]) : null,
      confidence: confidenceMatch ? confidenceMatch[1].toLowerCase() : 'medium',
      created_at: new Date()
    };
    
    // Save prediction
    await Prediction.create(prediction);
    
    res.json(prediction);
  } catch (error) {
    console.error('AI prediction error:', error);
    res.status(500).json({ detail: 'Failed to generate prediction' });
  }
});

app.get('/api/ai/match-prediction/:matchId', authenticate, async (req, res) => {
  try {
    if (!genAI) {
      return res.status(400).json({ detail: 'AI service not configured. Please provide GEMINI_API_KEY.' });
    }
    
    const match = await Match.findOne({ match_id: req.params.matchId });
    if (!match) {
      return res.status(404).json({ detail: 'Match not found' });
    }
    
    const team1 = await Team.findOne({ team_id: match.team1_id });
    const team2 = await Team.findOne({ team_id: match.team2_id });
    const team1Players = await Player.find({ team_id: match.team1_id }).limit(5);
    const team2Players = await Player.find({ team_id: match.team2_id }).limit(5);
    
    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
    
    const prompt = `You are a cricket match analyst. Provide a brief match prediction.

Match: ${team1?.name || 'Team 1'} vs ${team2?.name || 'Team 2'}
Venue: ${match.venue}
Format: ${match.match_type} (${match.overs} overs)

${team1?.name} Stats:
- Matches: ${team1?.matches_played || 0}, Won: ${team1?.matches_won || 0}, Lost: ${team1?.matches_lost || 0}
- Points: ${team1?.points || 0}
- Key Players: ${team1Players.map(p => p.name).join(', ')}

${team2?.name} Stats:
- Matches: ${team2?.matches_played || 0}, Won: ${team2?.matches_won || 0}, Lost: ${team2?.matches_lost || 0}
- Points: ${team2?.points || 0}
- Key Players: ${team2Players.map(p => p.name).join(', ')}

Provide:
1. Match prediction (who is likely to win and why - 2-3 sentences)
2. Key matchups to watch
3. Predicted score range for both teams
4. Player to watch from each team

Keep it engaging and cricket-fan friendly!`;

    const result = await model.generateContent(prompt);
    
    res.json({
      match_id: match.match_id,
      team1: team1?.name,
      team2: team2?.name,
      prediction: result.response.text(),
      generated_at: new Date()
    });
  } catch (error) {
    console.error('Match prediction error:', error);
    res.status(500).json({ detail: 'Failed to generate match prediction' });
  }
});

// ==================== ADMIN ROUTES ====================

app.get('/api/admin/users', authenticate, requireAdmin, async (req, res) => {
  try {
    const users = await User.find().select('-_id -__v -password_hash');
    res.json(users);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch users' });
  }
});

app.put('/api/admin/users/:userId/role', authenticate, requireAdmin, async (req, res) => {
  try {
    const { role, team_id } = req.query;
    const updateData = { role };
    if (team_id) updateData.team_id = team_id;
    
    const result = await User.updateOne({ user_id: req.params.userId }, { $set: updateData });
    if (result.matchedCount === 0) {
      return res.status(404).json({ detail: 'User not found' });
    }
    res.json({ message: 'User role updated successfully' });
  } catch (error) {
    res.status(500).json({ detail: 'Failed to update role' });
  }
});

app.delete('/api/admin/users/:userId', authenticate, requireAdmin, async (req, res) => {
  try {
    if (req.user.user_id === req.params.userId) {
      return res.status(400).json({ detail: 'Cannot delete yourself' });
    }
    
    const result = await User.deleteOne({ user_id: req.params.userId });
    if (result.deletedCount === 0) {
      return res.status(404).json({ detail: 'User not found' });
    }
    
    await Session.deleteMany({ user_id: req.params.userId });
    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    res.status(500).json({ detail: 'Failed to delete user' });
  }
});

app.post('/api/admin/seed-data', authenticate, requireAdmin, async (req, res) => {
  try {
    const existingTeams = await Team.countDocuments();
    if (existingTeams > 0) {
      return res.json({ message: 'Sample data already exists', teams: existingTeams });
    }
    
    const teamsData = [
      { name: 'Mumbai Indians', short_name: 'MI', primary_color: '#004BA0', secondary_color: '#D4AF37', home_ground: 'Wankhede Stadium' },
      { name: 'Chennai Super Kings', short_name: 'CSK', primary_color: '#F9CD05', secondary_color: '#0081E9', home_ground: 'MA Chidambaram Stadium' },
      { name: 'Royal Challengers', short_name: 'RCB', primary_color: '#EC1C24', secondary_color: '#2B2A29', home_ground: 'M. Chinnaswamy Stadium' },
      { name: 'Kolkata Knight Riders', short_name: 'KKR', primary_color: '#3A225D', secondary_color: '#B3A123', home_ground: 'Eden Gardens' },
      { name: 'Delhi Capitals', short_name: 'DC', primary_color: '#0078BC', secondary_color: '#EF1B23', home_ground: 'Arun Jaitley Stadium' },
      { name: 'Rajasthan Royals', short_name: 'RR', primary_color: '#EA1A85', secondary_color: '#254AA5', home_ground: 'Sawai Mansingh Stadium' },
    ];
    
    const createdTeams = [];
    for (const team of teamsData) {
      const team_id = `team_${uuidv4().slice(0, 8)}`;
      const newTeam = await Team.create({
        team_id,
        ...team,
        logo_url: `https://via.placeholder.com/150/${team.primary_color.slice(1)}/FFFFFF?text=${team.short_name}`,
        created_at: new Date()
      });
      createdTeams.push(newTeam);
    }
    
    const playerNames = [
      ['Rohit Sharma', 'Jasprit Bumrah', 'Hardik Pandya'],
      ['MS Dhoni', 'Ravindra Jadeja', 'Deepak Chahar'],
      ['Virat Kohli', 'Glenn Maxwell', 'Mohammed Siraj'],
      ['Shreyas Iyer', 'Andre Russell', 'Sunil Narine'],
      ['Rishabh Pant', 'David Warner', 'Axar Patel'],
      ['Sanju Samson', 'Jos Buttler', 'Yuzvendra Chahal']
    ];
    
    const roles = ['batsman', 'bowler', 'all-rounder'];
    const battingStyles = ['right-hand', 'left-hand'];
    const bowlingStyles = ['right-arm fast', 'left-arm spin', 'right-arm off-spin'];
    
    for (let i = 0; i < createdTeams.length; i++) {
      for (let j = 0; j < playerNames[i].length; j++) {
        const player_id = `player_${uuidv4().slice(0, 8)}`;
        await Player.create({
          player_id,
          name: playerNames[i][j],
          team_id: createdTeams[i].team_id,
          jersey_number: (j + 1) * 7,
          role: roles[j % 3],
          batting_style: battingStyles[j % 2],
          bowling_style: roles[j % 3] !== 'batsman' ? bowlingStyles[j % 3] : null,
          profile_picture: `https://via.placeholder.com/200/27272a/4ade80?text=${playerNames[i][j].split(' ')[0][0]}${playerNames[i][j].split(' ')[1]?.[0] || ''}`,
          matches: 10 + j * 2,
          runs: 250 + j * 100,
          balls_faced: 200 + j * 50,
          fours: 20 + j * 5,
          sixes: 10 + j * 3,
          highest_score: 80 + j * 10,
          fifties: 2 + j,
          hundreds: j === 0 ? 1 : 0,
          wickets: roles[j % 3] !== 'batsman' ? 5 + j * 3 : 0,
          balls_bowled: roles[j % 3] !== 'batsman' ? 100 + j * 20 : 0,
          runs_conceded: roles[j % 3] !== 'batsman' ? 80 + j * 15 : 0,
          best_bowling: roles[j % 3] !== 'batsman' ? `${2 + j}/25` : '0/0',
          catches: 5 + j,
          stumpings: j === 2 ? 2 : 0,
          run_outs: 1 + j,
          created_at: new Date()
        });
      }
    }
    
    res.json({ message: 'Sample data seeded successfully', teams_created: createdTeams.length, players_created: createdTeams.length * 3 });
  } catch (error) {
    console.error('Seed error:', error);
    res.status(500).json({ detail: 'Failed to seed data' });
  }
});

// ==================== CHAT ROUTES ====================

app.get('/api/chat/:matchId', async (req, res) => {
  try {
    const messages = await ChatMessage.find({ match_id: req.params.matchId })
      .sort({ created_at: -1 })
      .limit(100)
      .select('-_id -__v');
    res.json(messages.reverse());
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch chat messages' });
  }
});

// Start server
const PORT = process.env.PORT || 8001;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});

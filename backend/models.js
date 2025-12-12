const mongoose = require('mongoose');

// User Schema
const userSchema = new mongoose.Schema({
  user_id: { type: String, required: true, unique: true },
  email: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  password_hash: { type: String },
  role: { type: String, enum: ['admin', 'manager', 'player', 'spectator'], default: 'spectator' },
  picture: { type: String },
  team_id: { type: String },
  player_id: { type: String },
  created_at: { type: Date, default: Date.now }
});

// User Session Schema
const sessionSchema = new mongoose.Schema({
  user_id: { type: String, required: true },
  session_token: { type: String, required: true },
  expires_at: { type: Date, required: true },
  created_at: { type: Date, default: Date.now }
});

// Team Schema
const teamSchema = new mongoose.Schema({
  team_id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  short_name: { type: String, required: true },
  logo_url: { type: String },
  primary_color: { type: String, default: '#4ade80' },
  secondary_color: { type: String, default: '#18181b' },
  home_ground: { type: String },
  manager_id: { type: String },
  matches_played: { type: Number, default: 0 },
  matches_won: { type: Number, default: 0 },
  matches_lost: { type: Number, default: 0 },
  matches_drawn: { type: Number, default: 0 },
  points: { type: Number, default: 0 },
  net_run_rate: { type: Number, default: 0 },
  created_at: { type: Date, default: Date.now }
});

// Player Schema
const playerSchema = new mongoose.Schema({
  player_id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  team_id: { type: String, required: true },
  jersey_number: { type: Number, required: true },
  role: { type: String, required: true }, // batsman, bowler, all-rounder, wicket-keeper
  batting_style: { type: String, required: true },
  bowling_style: { type: String },
  profile_picture: { type: String },
  user_id: { type: String },
  // Career Stats
  matches: { type: Number, default: 0 },
  runs: { type: Number, default: 0 },
  balls_faced: { type: Number, default: 0 },
  fours: { type: Number, default: 0 },
  sixes: { type: Number, default: 0 },
  highest_score: { type: Number, default: 0 },
  fifties: { type: Number, default: 0 },
  hundreds: { type: Number, default: 0 },
  wickets: { type: Number, default: 0 },
  balls_bowled: { type: Number, default: 0 },
  runs_conceded: { type: Number, default: 0 },
  best_bowling: { type: String, default: '0/0' },
  catches: { type: Number, default: 0 },
  stumpings: { type: Number, default: 0 },
  run_outs: { type: Number, default: 0 },
  created_at: { type: Date, default: Date.now }
});

// Match Schema
const inningsSchema = new mongoose.Schema({
  batting_team_id: { type: String },
  runs: { type: Number, default: 0 },
  wickets: { type: Number, default: 0 },
  overs: { type: Number, default: 0 },
  extras: { type: Number, default: 0 },
  status: { type: String, enum: ['not_started', 'in_progress', 'completed'], default: 'not_started' }
}, { _id: false });

const matchSchema = new mongoose.Schema({
  match_id: { type: String, required: true, unique: true },
  team1_id: { type: String, required: true },
  team2_id: { type: String, required: true },
  venue: { type: String, required: true },
  match_date: { type: Date, required: true },
  overs: { type: Number, default: 20 },
  match_type: { type: String, default: 'T20' },
  status: { type: String, enum: ['scheduled', 'live', 'completed', 'cancelled'], default: 'scheduled' },
  toss_winner: { type: String },
  toss_decision: { type: String },
  innings1: { type: inningsSchema },
  innings2: { type: inningsSchema },
  winner_id: { type: String },
  result_summary: { type: String },
  man_of_match: { type: String },
  created_at: { type: Date, default: Date.now }
});

// Chat Message Schema (for live match chat)
const chatMessageSchema = new mongoose.Schema({
  message_id: { type: String, required: true, unique: true },
  match_id: { type: String, required: true, index: true },
  user_id: { type: String, required: true },
  user_name: { type: String, required: true },
  user_picture: { type: String },
  message: { type: String, required: true },
  created_at: { type: Date, default: Date.now }
});

// AI Prediction Schema
const predictionSchema = new mongoose.Schema({
  prediction_id: { type: String, required: true, unique: true },
  player_id: { type: String, required: true },
  match_id: { type: String },
  prediction_text: { type: String, required: true },
  predicted_runs: { type: Number },
  predicted_wickets: { type: Number },
  confidence: { type: Number },
  created_at: { type: Date, default: Date.now }
});

// Export models
const User = mongoose.model('User', userSchema);
const Session = mongoose.model('Session', sessionSchema);
const Team = mongoose.model('Team', teamSchema);
const Player = mongoose.model('Player', playerSchema);
const Match = mongoose.model('Match', matchSchema);
const ChatMessage = mongoose.model('ChatMessage', chatMessageSchema);
const Prediction = mongoose.model('Prediction', predictionSchema);

module.exports = {
  User,
  Session,
  Team,
  Player,
  Match,
  ChatMessage,
  Prediction
};

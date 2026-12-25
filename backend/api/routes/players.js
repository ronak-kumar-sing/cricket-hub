const express = require('express');
const { randomUUID: uuidv4 } = require('node:crypto');
const { Player, Team } = require('../../models');
const { authenticate, optionalAuthenticate, requireManagerOrAdmin } = require('../../middleware');
const { isAdmin, canManageTeam, pick } = require('../../lib/access');
const { sendError } = require('../../lib/errors');

const router = express.Router();

const PLAYER_FIELDS = [
  'name', 'email', 'jersey_number', 'role', 'batting_style', 'bowling_style', 'profile_picture',
  'matches', 'runs', 'balls_faced', 'fours', 'sixes', 'highest_score', 'fifties', 'hundreds',
  'wickets', 'balls_bowled', 'runs_conceded', 'best_bowling', 'catches', 'stumpings', 'run_outs'
];

// A player's contact email is only for the people who manage their team.
const withoutPrivateFields = async (players, user) => {
  const managed = new Set(
    isAdmin(user) || !user ? [] : (await Team.find({ manager_id: user.user_id })).map((t) => t.team_id)
  );
  return players.map((player) => {
    const data = player.toObject();
    if (!isAdmin(user) && !(user?.role === 'manager' && managed.has(data.team_id))) delete data.email;
    return data;
  });
};

// Get all players
router.get('/', optionalAuthenticate, async (req, res) => {
  try {
    const query = typeof req.query.team_id === 'string' ? { team_id: req.query.team_id } : {};
    const players = await Player.find(query).select('-_id -__v');
    res.json(await withoutPrivateFields(players, req.user));
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch players' });
  }
});

// Get player by ID
router.get('/:playerId', optionalAuthenticate, async (req, res) => {
  try {
    const player = await Player.findOne({ player_id: req.params.playerId }).select('-_id -__v');
    if (!player) {
      return res.status(404).json({ detail: 'Player not found' });
    }
    const [visible] = await withoutPrivateFields([player], req.user);
    res.json(visible);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch player' });
  }
});

// Create player
router.post('/', authenticate, requireManagerOrAdmin, async (req, res) => {
  try {
    const team = await Team.findOne({ team_id: req.body.team_id });
    if (!team) {
      return res.status(404).json({ detail: 'Team not found' });
    }

    if (!canManageTeam(req.user, team)) {
      return res.status(403).json({ detail: 'Not authorized' });
    }

    const player_id = `player_${uuidv4().slice(0, 8)}`;
    const player = new Player({
      player_id,
      ...pick(req.body, PLAYER_FIELDS),
      team_id: team.team_id,
      created_at: new Date()
    });
    await player.save();
    res.json(player.toObject({ versionKey: false }));
  } catch (error) {
    sendError(res, error, 'Failed to create player');
  }
});

// Update player
router.put('/:playerId', authenticate, requireManagerOrAdmin, async (req, res) => {
  try {
    const player = await Player.findOne({ player_id: req.params.playerId });
    if (!player) {
      return res.status(404).json({ detail: 'Player not found' });
    }

    const team = await Team.findOne({ team_id: player.team_id });
    if (!canManageTeam(req.user, team)) {
      return res.status(403).json({ detail: 'Not authorized' });
    }

    const updated = await Player.findOneAndUpdate(
      { player_id: req.params.playerId },
      // Only an admin can move a player to another team.
      { $set: pick(req.body, isAdmin(req.user) ? [...PLAYER_FIELDS, 'team_id'] : PLAYER_FIELDS) },
      { returnDocument: 'after', runValidators: true }
    ).select('-_id -__v');

    res.json(updated);
  } catch (error) {
    sendError(res, error, 'Failed to update player');
  }
});

// Delete player
router.delete('/:playerId', authenticate, requireManagerOrAdmin, async (req, res) => {
  try {
    const player = await Player.findOne({ player_id: req.params.playerId });
    if (!player) {
      return res.status(404).json({ detail: 'Player not found' });
    }

    const team = await Team.findOne({ team_id: player.team_id });
    if (!canManageTeam(req.user, team)) {
      return res.status(403).json({ detail: 'Not authorized' });
    }

    await Player.deleteOne({ player_id: req.params.playerId });
    res.json({ message: 'Player deleted successfully' });
  } catch (error) {
    res.status(500).json({ detail: 'Failed to delete player' });
  }
});

module.exports = router;

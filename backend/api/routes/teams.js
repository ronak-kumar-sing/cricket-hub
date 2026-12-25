const express = require('express');
const { randomUUID: uuidv4 } = require('node:crypto');
const { Team, Player } = require('../../models');
const { authenticate, optionalAuthenticate, requireManagerOrAdmin } = require('../../middleware');
const { isAdmin, canManageTeam, pick } = require('../../lib/access');
const { sendError } = require('../../lib/errors');

const router = express.Router();

// Points and results are written by the match routes only.
const TEAM_FIELDS = ['name', 'short_name', 'logo_url', 'primary_color', 'secondary_color', 'home_ground'];

// Get all teams
router.get('/', async (req, res) => {
  try {
    const teams = await Team.find().select('-_id -__v');
    res.json(teams);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch teams' });
  }
});

// Get team by ID
router.get('/:teamId', async (req, res) => {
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

// Create team
router.post('/', authenticate, requireManagerOrAdmin, async (req, res) => {
  try {
    const team_id = `team_${uuidv4().slice(0, 8)}`;
    const team = new Team({
      team_id,
      ...pick(req.body, TEAM_FIELDS),
      manager_id: req.user.user_id,
      created_at: new Date()
    });
    await team.save();
    res.json(team.toObject({ versionKey: false }));
  } catch (error) {
    sendError(res, error, 'Failed to create team');
  }
});

// Update team
router.put('/:teamId', authenticate, requireManagerOrAdmin, async (req, res) => {
  try {
    const team = await Team.findOne({ team_id: req.params.teamId });
    if (!team) {
      return res.status(404).json({ detail: 'Team not found' });
    }

    if (!canManageTeam(req.user, team)) {
      return res.status(403).json({ detail: 'Not authorized' });
    }

    const updated = await Team.findOneAndUpdate(
      { team_id: req.params.teamId },
      { $set: pick(req.body, isAdmin(req.user) ? [...TEAM_FIELDS, 'manager_id'] : TEAM_FIELDS) },
      { returnDocument: 'after', runValidators: true }
    ).select('-_id -__v');

    res.json(updated);
  } catch (error) {
    sendError(res, error, 'Failed to update team');
  }
});

// Delete team
router.delete('/:teamId', authenticate, requireManagerOrAdmin, async (req, res) => {
  try {
    const team = await Team.findOne({ team_id: req.params.teamId });
    if (!team) {
      return res.status(404).json({ detail: 'Team not found' });
    }

    if (!canManageTeam(req.user, team)) {
      return res.status(403).json({ detail: 'Not authorized' });
    }

    await Team.deleteOne({ team_id: req.params.teamId });
    await Player.deleteMany({ team_id: req.params.teamId });
    res.json({ message: 'Team deleted successfully' });
  } catch (error) {
    res.status(500).json({ detail: 'Failed to delete team' });
  }
});

// Get team players
router.get('/:teamId/players', optionalAuthenticate, async (req, res) => {
  try {
    const team = await Team.findOne({ team_id: req.params.teamId });
    const players = await Player.find({ team_id: req.params.teamId })
      .select(canManageTeam(req.user, team) ? '-_id -__v' : '-_id -__v -email');
    res.json(players);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch players' });
  }
});

module.exports = router;

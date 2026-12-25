const express = require('express');
const { randomUUID: uuidv4 } = require('node:crypto');
const { body, param, validationResult } = require('express-validator');
const { Tournament, TournamentMatch, Team } = require('../../models');
const { authenticate, requireManagerOrAdmin } = require('../../middleware');
const { canManageTournament, pick } = require('../../lib/access');
const { knockoutFixtures, roundRobinFixtures } = require('../../lib/bracket');
const { sendError } = require('../../lib/errors');

const router = express.Router();

// Validation middleware
const validateCreateTournament = [
  body('name').trim().notEmpty().withMessage('Tournament name is required'),
  body('sport_type').optional().isIn(['cricket', 'football']).withMessage('Invalid sport type'),
  body('format').optional().isIn(['knockout', 'round-robin', 'group-knockout']).withMessage('Invalid format'),
  body('teams').optional().isArray().withMessage('Teams must be an array'),
  body('overs').optional().isInt({ min: 1 }).withMessage('Overs must be a positive integer')
];

const validateTournamentId = [
  param('tournamentId').notEmpty().withMessage('Tournament ID is required')
];

const validateAddTeam = [
  body('team_id').trim().notEmpty().withMessage('Team ID is required')
];

// Middleware to handle validation errors
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  next();
};

// Load the tournament and stop unless this user created it (or is an admin).
const loadOwnTournament = async (req, res, next) => {
  try {
    const tournament = await Tournament.findOne({ tournament_id: req.params.tournamentId });
    if (!tournament) {
      return res.status(404).json({ detail: 'Tournament not found' });
    }
    if (!canManageTournament(req.user, tournament)) {
      return res.status(403).json({ detail: 'You can only change your own tournaments' });
    }
    req.tournament = tournament;
    next();
  } catch (error) {
    sendError(res, error, 'Failed to load tournament');
  }
};

const canEdit = [authenticate, requireManagerOrAdmin, loadOwnTournament];

// Fisher-Yates: every draw is equally likely.
const shuffle = (items) => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

// Broadcast function (to be imported from socket handlers)
let broadcastTournamentUpdate = null;
let broadcastScoreUpdate = null;

router.setBroadcastFunctions = (scoreFunc, tournFunc) => {
  broadcastScoreUpdate = scoreFunc;
  broadcastTournamentUpdate = tournFunc;
};

// Get all tournaments
router.get('/', async (req, res) => {
  try {
    const { status, sport_type } = req.query;
    const query = {};
    if (status) query.status = status;
    if (sport_type) query.sport_type = sport_type;

    const tournaments = await Tournament.find(query).sort({ created_at: -1 }).select('-_id -__v');
    res.json(tournaments);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch tournaments' });
  }
});

// Get tournament by ID
router.get('/:tournamentId', async (req, res) => {
  try {
    const tournament = await Tournament.findOne({ tournament_id: req.params.tournamentId }).select('-_id -__v');
    if (!tournament) {
      return res.status(404).json({ detail: 'Tournament not found' });
    }

    const matches = await TournamentMatch.find({ tournament_id: req.params.tournamentId })
      .sort({ round: 1, match_number: 1 })
      .select('-_id -__v');

    const teamIds = tournament.teams || [];
    const teams = await Team.find({ team_id: { $in: teamIds } }).select('-_id -__v');

    res.json({
      ...tournament.toObject(),
      matches,
      team_details: teams
    });
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch tournament' });
  }
});

// Create tournament
router.post('/', authenticate, requireManagerOrAdmin, validateCreateTournament, handleValidationErrors, async (req, res) => {
  try {
    const { name, sport_type, format, teams, venue, overs, start_date, match_interval_hours } = req.body;

    const tournament_id = `tourn_${uuidv4().slice(0, 8)}`;

    const tournament = new Tournament({
      tournament_id,
      name,
      sport_type: sport_type || 'cricket',
      format: format || 'knockout',
      teams: teams || [],
      venue,
      overs: overs || 20,
      start_date: start_date ? new Date(start_date) : null,
      match_interval_hours: match_interval_hours || 24,
      created_by: req.user.user_id,
      status: 'draft',
      created_at: new Date()
    });

    await tournament.save();
    res.json(tournament.toObject({ versionKey: false }));
  } catch (error) {
    sendError(res, error, 'Failed to create tournament');
  }
});

// Update tournament
router.put('/:tournamentId', canEdit, async (req, res) => {
  try {
    const fields = ['name', 'venue', 'overs', 'start_date', 'end_date', 'match_interval_hours'];
    // The format decides the fixtures, so it is fixed once they exist.
    if (req.tournament.status === 'draft') fields.push('format', 'sport_type');

    const updated = await Tournament.findOneAndUpdate(
      { tournament_id: req.params.tournamentId },
      { $set: pick(req.body, fields) },
      { returnDocument: 'after', runValidators: true }
    ).select('-_id -__v');

    res.json(updated);
  } catch (error) {
    sendError(res, error, 'Failed to update tournament');
  }
});

// Add team to tournament
router.post('/:tournamentId/teams', canEdit, validateAddTeam, handleValidationErrors, async (req, res) => {
  try {
    const { team_id } = req.body;
    const { tournament } = req;

    if (tournament.status !== 'draft') {
      return res.status(400).json({ detail: 'Cannot modify non-draft tournament' });
    }
    if (!(await Team.exists({ team_id }))) {
      return res.status(404).json({ detail: 'Team not found' });
    }

    if (!tournament.teams.includes(team_id)) {
      tournament.teams.push(team_id);
      await tournament.save();
    }

    res.json(tournament.toObject({ versionKey: false }));
  } catch (error) {
    sendError(res, error, 'Failed to add team');
  }
});

// Remove team from tournament
router.delete('/:tournamentId/teams/:teamId', canEdit, async (req, res) => {
  try {
    const { tournament } = req;

    if (tournament.status !== 'draft') {
      return res.status(400).json({ detail: 'Cannot modify non-draft tournament' });
    }

    tournament.teams = tournament.teams.filter(t => t !== req.params.teamId);
    await tournament.save();

    res.json(tournament.toObject({ versionKey: false }));
  } catch (error) {
    sendError(res, error, 'Failed to remove team');
  }
});

// Generate bracket and start tournament
router.post('/:tournamentId/generate-bracket', canEdit, async (req, res) => {
  try {
    const { tournament } = req;
    const teams = [...new Set(tournament.teams)];

    if (tournament.status !== 'draft') {
      return res.status(400).json({ detail: 'Fixtures have already been generated' });
    }
    if (teams.length < 2) {
      return res.status(400).json({ detail: 'Need at least 2 teams' });
    }
    if (tournament.format === 'group-knockout') {
      return res.status(400).json({ detail: 'Group + knockout is not supported yet. Use knockout or round robin.' });
    }

    const type = tournament.format === 'round-robin' ? 'round-robin' : 'knockout';
    const draw = shuffle(teams);
    const fixtures = type === 'round-robin' ? roundRobinFixtures(draw) : knockoutFixtures(draw);
    const bracket = { type, rounds: Math.max(...fixtures.map(f => f.round)), teams: draw };

    // Leave draft in one step so two requests cannot both create fixtures.
    const claimed = await Tournament.updateOne(
      { tournament_id: tournament.tournament_id, status: 'draft' },
      { $set: { status: 'upcoming', bracket_data: bracket } }
    );
    if (claimed.modifiedCount === 0) {
      return res.status(400).json({ detail: 'Fixtures have already been generated' });
    }

    const start = (tournament.start_date || new Date()).getTime();
    const gap = tournament.match_interval_hours * 60 * 60 * 1000;

    const matches = fixtures.map(({ bye, ...fixture }, index) => ({
      ...fixture,
      match_id: `match_${uuidv4().slice(0, 8)}`,
      tournament_id: tournament.tournament_id,
      overs: tournament.overs,
      venue: tournament.venue,
      match_date: new Date(start + index * gap),
      status: bye ? 'completed' : fixture.team1_id && fixture.team2_id ? 'scheduled' : 'pending',
      ...(bye && { winner_id: fixture.team1_id, result_summary: 'Bye' })
    }));

    await TournamentMatch.insertMany(matches);

    if (broadcastTournamentUpdate) {
      const updated = await Tournament.findOne({ tournament_id: tournament.tournament_id }).select('-_id -__v');
      broadcastTournamentUpdate(tournament.tournament_id, { type: 'bracket_generated', tournament: updated });
    }

    res.json({
      message: 'Bracket generated successfully',
      bracket,
      matches_created: matches.length
    });
  } catch (error) {
    sendError(res, error, 'Failed to generate bracket');
  }
});

// Get tournament matches
router.get('/:tournamentId/matches', async (req, res) => {
  try {
    const matches = await TournamentMatch.find({ tournament_id: req.params.tournamentId })
      .sort({ round: 1, match_number: 1 })
      .select('-_id -__v');
    res.json(matches);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to fetch matches' });
  }
});

module.exports = router;

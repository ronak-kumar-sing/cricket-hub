const express = require('express');
const { body, validationResult } = require('express-validator');
const { TournamentMatch, Tournament, Team } = require('../../models');
const { authenticate, requireManagerOrAdmin } = require('../../middleware');
const { canManageTournament } = require('../../lib/access');
const { nextSlot } = require('../../lib/bracket');
const { sendError } = require('../../lib/errors');

const router = express.Router();

// In cricket notation 4.5 is four overs and five balls, so the digit after the
// point can never be above 5.
const isOversNotation = (value) => {
  const tenths = Math.round(Number(value) * 10);
  return Math.abs(Number(value) * 10 - tenths) < 1e-9 && tenths % 10 <= 5;
};

const validateStartMatch = [
  body('toss_winner').notEmpty().withMessage('Toss winner is required'),
  body('toss_decision').isIn(['bat', 'bowl']).withMessage('Toss decision must be bat or bowl')
];

const validateUpdateScore = [
  body('innings').isIn([1, 2]).withMessage('Innings must be 1 or 2').toInt(),
  body('runs').isInt({ min: 0 }).withMessage('Runs must be a non-negative integer').toInt(),
  body('wickets').isInt({ min: 0, max: 10 }).withMessage('Wickets must be between 0 and 10').toInt(),
  body('overs')
    .isFloat({ min: 0 }).withMessage('Overs must be a non-negative number')
    .custom(isOversNotation).withMessage('Overs must look like 4.5 (balls go from 0 to 5)')
    .toFloat(),
  body('extras').optional().isInt({ min: 0 }).withMessage('Extras must be a non-negative integer').toInt()
];

const validateEndMatch = [
  body('winner_id').optional().isString().trim(),
  body('result_summary').optional().isString().trim(),
  body('man_of_match').optional().isString().trim()
];

// Middleware to handle validation errors
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array(), detail: errors.array()[0].msg });
  }
  next();
};

let broadcastScoreUpdate = null;
let broadcastTournamentUpdate = null;

router.setBroadcastFunctions = (scoreFunc, tournFunc) => {
  broadcastScoreUpdate = scoreFunc;
  broadcastTournamentUpdate = tournFunc;
};

const broadcast = (match) => {
  if (broadcastScoreUpdate) {
    broadcastScoreUpdate(match.match_id, match.tournament_id, match.toObject());
  }
};

// Load the match and its tournament, and stop unless this user runs it.
const loadOwnMatch = async (req, res, next) => {
  try {
    const match = await TournamentMatch.findOne({ match_id: req.params.matchId });
    if (!match) {
      return res.status(404).json({ detail: 'Match not found' });
    }
    const tournament = await Tournament.findOne({ tournament_id: match.tournament_id });
    if (!canManageTournament(req.user, tournament)) {
      return res.status(403).json({ detail: 'You can only score matches in your own tournaments' });
    }
    req.match = match;
    req.tournament = tournament;
    next();
  } catch (error) {
    sendError(res, error, 'Failed to load match');
  }
};

const canScore = [authenticate, requireManagerOrAdmin, loadOwnMatch];

const findMatches = (filter, sort) => TournamentMatch.find(filter).sort(sort).select('-_id -__v');

// Get live matches
router.get('/live', async (req, res) => {
  try {
    res.json(await findMatches({ status: 'live' }, { match_date: -1 }));
  } catch (error) {
    sendError(res, error, 'Failed to fetch live matches');
  }
});

// Get upcoming matches
router.get('/upcoming', async (req, res) => {
  try {
    const matches = await findMatches({ status: { $in: ['scheduled', 'pending'] } }, { match_date: 1 }).limit(10);
    res.json(matches);
  } catch (error) {
    sendError(res, error, 'Failed to fetch upcoming matches');
  }
});

// Get all tournament matches
router.get('/', async (req, res) => {
  try {
    const { tournamentId } = req.query;
    const query = typeof tournamentId === 'string' ? { tournament_id: tournamentId } : {};
    res.json({ matches: await findMatches(query, { match_date: -1 }) });
  } catch (error) {
    sendError(res, error, 'Failed to fetch tournament matches');
  }
});

// Get match details by ID
router.get('/:matchId', async (req, res) => {
  try {
    const match = await TournamentMatch.findOne({ match_id: req.params.matchId }).select('-_id -__v');
    if (!match) {
      return res.status(404).json({ detail: 'Match not found' });
    }
    res.json(match);
  } catch (error) {
    sendError(res, error, 'Failed to fetch match');
  }
});

// Start match
router.post('/:matchId/start', canScore, validateStartMatch, handleValidationErrors, async (req, res) => {
  try {
    const { toss_winner, toss_decision } = req.body;
    const { match } = req;
    const teams = [match.team1_id, match.team2_id];

    if (!['scheduled', 'pending'].includes(match.status) || !teams.every(Boolean)) {
      return res.status(400).json({ detail: 'Cannot start this match' });
    }
    if (!teams.includes(toss_winner)) {
      return res.status(400).json({ detail: 'Toss winner must be one of the two teams' });
    }

    const other = toss_winner === match.team1_id ? match.team2_id : match.team1_id;
    const batting_first = toss_decision === 'bat' ? toss_winner : other;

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

    await Tournament.updateOne(
      { tournament_id: match.tournament_id, status: { $ne: 'completed' } },
      { $set: { status: 'live' } }
    );

    broadcast(match);
    res.json({ message: 'Match started', batting_first });
  } catch (error) {
    sendError(res, error, 'Failed to start match');
  }
});

// Update score
router.put('/:matchId/score', canScore, validateUpdateScore, handleValidationErrors, async (req, res) => {
  try {
    const { innings, runs, wickets, overs, extras = 0 } = req.body;
    const { match } = req;

    if (match.status !== 'live') {
      return res.status(400).json({ detail: 'Match is not live' });
    }

    const current = innings === 1 ? match.innings1 : match.innings2;
    if (current.status !== 'in_progress') {
      return res.status(400).json({ detail: `Innings ${innings} is not being played` });
    }
    if (overs > match.overs) {
      return res.status(400).json({ detail: `This match is ${match.overs} overs long` });
    }

    Object.assign(current, { runs, wickets, overs, extras });
    await match.save();

    broadcast(match);
    res.json(match.toObject({ versionKey: false }));
  } catch (error) {
    sendError(res, error, 'Failed to update score');
  }
});

// Switch innings
router.post('/:matchId/switch-innings', canScore, async (req, res) => {
  try {
    const { match } = req;

    if (match.status !== 'live' || match.innings1.status !== 'in_progress') {
      return res.status(400).json({ detail: 'The first innings is not being played' });
    }

    const next_batting = match.innings1.batting_team_id === match.team1_id ? match.team2_id : match.team1_id;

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

    broadcast(match);
    res.json({ message: 'Innings switched', batting_team: next_batting });
  } catch (error) {
    sendError(res, error, 'Failed to switch innings');
  }
});

// Points: 2 for a win, 1 each for a tie.
const recordResult = async (match) => {
  const teams = [match.team1_id, match.team2_id];
  await Promise.all(teams.map((team_id) => {
    let result = { matches_lost: 1 };
    if (match.winner_id === 'tie') result = { matches_drawn: 1, points: 1 };
    else if (match.winner_id === team_id) result = { matches_won: 1, points: 2 };
    return Team.updateOne({ team_id }, { $inc: { matches_played: 1, ...result } });
  }));
};

const finishTournament = (tournament_id, winner_id) =>
  Tournament.updateOne({ tournament_id }, { $set: { status: 'completed', winner_id } });

// The champion of a round robin is the single team with the most points.
const roundRobinWinner = async (tournament_id) => {
  const points = {};
  for (const m of await TournamentMatch.find({ tournament_id })) {
    const winners = m.winner_id === 'tie' ? [m.team1_id, m.team2_id] : [m.winner_id];
    for (const id of winners) points[id] = (points[id] || 0) + (m.winner_id === 'tie' ? 1 : 2);
  }
  const [first, second] = Object.entries(points).sort((a, b) => b[1] - a[1]);
  return first && first[1] !== second?.[1] ? first[0] : null;
};

const advanceTournament = async (match, isRoundRobin) => {
  const { tournament_id } = match;

  if (isRoundRobin) {
    const left = await TournamentMatch.countDocuments({ tournament_id, status: { $ne: 'completed' } });
    if (left === 0) await finishTournament(tournament_id, await roundRobinWinner(tournament_id));
    return;
  }

  const { round, match_number, slot } = nextSlot(match);
  const next = await TournamentMatch.findOne({ tournament_id, round, match_number });
  if (!next) {
    await finishTournament(tournament_id, match.winner_id); // that was the final
    return;
  }
  next[slot] = match.winner_id;
  next.status = next.team1_id && next.team2_id ? 'scheduled' : 'pending';
  await next.save();
};

// End match
router.post('/:matchId/end', canScore, validateEndMatch, handleValidationErrors, async (req, res) => {
  try {
    const { result_summary, man_of_match } = req.body;
    const { match, tournament } = req;
    // Tournaments created before round robin existed hold a knockout bracket
    // whatever their format says, so trust the bracket.
    const isRoundRobin = tournament?.bracket_data?.type === 'round-robin';
    const winner_id = req.body.winner_id || 'tie';

    if (match.status !== 'live') {
      return res.status(400).json({ detail: 'Match is not live' });
    }
    if (![match.team1_id, match.team2_id, 'tie'].includes(winner_id)) {
      return res.status(400).json({ detail: 'Winner must be one of the two teams' });
    }
    if (winner_id === 'tie' && !isRoundRobin) {
      return res.status(400).json({ detail: 'A knockout match needs a winner (play a super over)' });
    }

    const changes = { status: 'completed', winner_id, result_summary, man_of_match: man_of_match || null };
    for (const innings of ['innings1', 'innings2']) {
      if (match[innings].status === 'in_progress') changes[`${innings}.status`] = 'completed';
    }

    // Claim the match in one step so a double click cannot count it twice.
    const ended = await TournamentMatch.findOneAndUpdate(
      { match_id: match.match_id, status: 'live' },
      { $set: changes },
      { returnDocument: 'after' }
    );
    if (!ended) {
      return res.status(400).json({ detail: 'Match is not live' });
    }

    await recordResult(ended);
    await advanceTournament(ended, isRoundRobin);

    broadcast(ended);
    if (broadcastTournamentUpdate) {
      broadcastTournamentUpdate(ended.tournament_id, { type: 'match_completed', match: ended });
    }

    res.json({ message: 'Match ended successfully' });
  } catch (error) {
    sendError(res, error, 'Failed to end match');
  }
});

module.exports = router;

// Overs are written as overs.balls: 2.3 means two overs and three balls.
export const oversToBalls = (overs) => {
  if (!overs) return 0;
  const whole = Math.floor(overs);
  return whole * 6 + Math.round((overs - whole) * 10);
};

export const ballsToOvers = (balls) => Math.round((Math.floor(balls / 6) + (balls % 6) / 10) * 10) / 10;

// The innings after one delivery. `extra` is 'wide', 'noball', 'bye' or null.
// A wide or no ball adds a run and must be bowled again; a bye adds a run but
// the ball still counts.
export const applyDelivery = (innings, { runs = 0, isWicket = false, extra = null }) => {
  const extraRuns = extra ? 1 : 0;
  const legal = extra !== 'wide' && extra !== 'noball';
  return {
    runs: innings.runs + runs + extraRuns,
    wickets: innings.wickets + (isWicket ? 1 : 0),
    overs: ballsToOvers(oversToBalls(innings.overs) + (legal ? 1 : 0)),
    extras: innings.extras + extraRuns
  };
};

// What to pre-fill in the "End match" form. A level score is a tie in a round
// robin; a knockout needs someone to choose a winner (super over).
export const suggestResult = ({ innings1, innings2 }, teams, isRoundRobin) => {
  const name = (id) => teams[id]?.name || 'Winner';
  if (innings2.status !== 'not_started' && innings2.runs > innings1.runs) {
    return {
      winner_id: innings2.batting_team_id,
      result_summary: `${name(innings2.batting_team_id)} won by ${10 - innings2.wickets} wickets`
    };
  }
  if (innings2.status !== 'not_started' && innings1.runs > innings2.runs) {
    return {
      winner_id: innings1.batting_team_id,
      result_summary: `${name(innings1.batting_team_id)} won by ${innings1.runs - innings2.runs} runs`
    };
  }
  return isRoundRobin ? { winner_id: 'tie', result_summary: 'Match tied' } : { winner_id: '', result_summary: '' };
};

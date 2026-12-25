// Net run rate: runs scored per over faced, minus runs conceded per over bowled.
// A side that is bowled out counts its full quota of overs.

// Overs are written as overs.balls, so 4.3 is 27 balls.
const oversToBalls = (overs) => Math.floor(overs) * 6 + Math.round((overs % 1) * 10);

const netRunRates = (matches) => {
  const totals = {};
  const add = (team, key, runs, balls) => {
    totals[team] ||= { scored: 0, faced: 0, conceded: 0, bowled: 0 };
    totals[team][key === 'batting' ? 'scored' : 'conceded'] += runs;
    totals[team][key === 'batting' ? 'faced' : 'bowled'] += balls;
  };

  for (const match of matches) {
    // Only matches where both sides batted can be compared.
    if (!match.innings1?.batting_team_id || !match.innings2?.batting_team_id) continue;

    for (const innings of [match.innings1, match.innings2]) {
      const batting = innings.batting_team_id;
      const bowling = batting === match.team1_id ? match.team2_id : match.team1_id;
      const balls = innings.wickets >= 10 ? match.overs * 6 : oversToBalls(innings.overs);
      add(batting, 'batting', innings.runs, balls);
      add(bowling, 'bowling', innings.runs, balls);
    }
  }

  const perOver = (runs, balls) => (balls ? (runs * 6) / balls : 0);
  return Object.fromEntries(Object.entries(totals).map(([team, t]) => [
    team,
    perOver(t.scored, t.faced) - perOver(t.conceded, t.bowled)
  ]));
};

module.exports = { netRunRates };

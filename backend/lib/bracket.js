// Pure fixture generation. Callers shuffle the teams first if they want a
// random draw.

// Single elimination. When the team count is not a power of two, the first
// matches of round 1 are byes: one team, no opponent, already won. Every bye
// match holds exactly one team, so no match can ever be empty.
const knockoutFixtures = (teamIds) => {
  const rounds = Math.ceil(Math.log2(teamIds.length));
  const size = 2 ** rounds;
  const byes = size - teamIds.length;
  const queue = [...teamIds];
  const fixtures = [];

  for (let i = 0; i < size / 2; i++) {
    const bye = i < byes;
    fixtures.push({
      round: 1,
      match_number: i + 1,
      team1_id: queue.shift(),
      team2_id: bye ? null : queue.shift(),
      bye
    });
  }

  for (let round = 2; round <= rounds; round++) {
    for (let i = 0; i < size / 2 ** round; i++) {
      fixtures.push({ round, match_number: i + 1, team1_id: null, team2_id: null, bye: false });
    }
  }

  // Put the bye winners straight into round 2.
  for (const fixture of fixtures.filter((f) => f.bye)) {
    const { round, match_number, slot } = nextSlot(fixture);
    fixtures.find((f) => f.round === round && f.match_number === match_number)[slot] = fixture.team1_id;
  }

  return fixtures;
};

// The winner of match n in a round plays in match ceil(n / 2) of the next one.
const nextSlot = ({ round, match_number }) => ({
  round: round + 1,
  match_number: Math.ceil(match_number / 2),
  slot: match_number % 2 === 1 ? 'team1_id' : 'team2_id'
});

// Everyone plays everyone once (circle method: fix one team, rotate the rest).
const roundRobinFixtures = (teamIds) => {
  const teams = teamIds.length % 2 === 0 ? [...teamIds] : [...teamIds, null];
  const fixtures = [];

  for (let round = 1; round < teams.length; round++) {
    let matchNumber = 1;
    for (let i = 0; i < teams.length / 2; i++) {
      const home = teams[i];
      const away = teams[teams.length - 1 - i];
      if (home && away) {
        fixtures.push({ round, match_number: matchNumber++, team1_id: home, team2_id: away, bye: false });
      }
    }
    teams.splice(1, 0, teams.pop());
  }

  return fixtures;
};

module.exports = { knockoutFixtures, roundRobinFixtures, nextSlot };

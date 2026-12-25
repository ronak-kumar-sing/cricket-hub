import { applyDelivery, ballsToOvers, oversToBalls, suggestResult } from './cricket';

const innings = { runs: 10, wickets: 1, overs: 2.5, extras: 0 };

test('overs convert to balls and back', () => {
  expect(oversToBalls(2.3)).toBe(15);
  for (let balls = 0; balls <= 300; balls++) {
    expect(oversToBalls(ballsToOvers(balls))).toBe(balls);
  }
});

test('the sixth legal ball completes the over', () => {
  expect(applyDelivery(innings, { runs: 4 })).toEqual({ runs: 14, wickets: 1, overs: 3, extras: 0 });
});

test('a wide or no ball adds a run but is bowled again', () => {
  for (const extra of ['wide', 'noball']) {
    expect(applyDelivery(innings, { extra })).toEqual({ runs: 11, wickets: 1, overs: 2.5, extras: 1 });
  }
});

test('a bye adds a run and counts as a ball', () => {
  expect(applyDelivery(innings, { extra: 'bye' })).toEqual({ runs: 11, wickets: 1, overs: 3, extras: 1 });
});

test('a wicket counts as a ball', () => {
  expect(applyDelivery(innings, { isWicket: true })).toEqual({ runs: 10, wickets: 2, overs: 3, extras: 0 });
});

test('level scores are a tie in a round robin and undecided in a knockout', () => {
  const match = {
    innings1: { runs: 90, batting_team_id: 'a', status: 'completed' },
    innings2: { runs: 90, batting_team_id: 'b', wickets: 4, status: 'in_progress' }
  };
  expect(suggestResult(match, {}, true).winner_id).toBe('tie');
  expect(suggestResult(match, {}, false).winner_id).toBe('');
});

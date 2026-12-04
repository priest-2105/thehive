import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveTournament, isFinal, teams, validDraw, winnerOf } from '../src/tournament.js';

function record(results, id, home, away, extra = {}) {
  const match = deriveTournament(results).matches.find(item => item.id === id);
  return deriveTournament({ ...results, [id]: { home, away, homeId: match.home, awayId: match.away, status: 'final', ...extra } }).results;
}

function completeLeague() {
  let results = {};
  for (const match of deriveTournament().matches.filter(match => match.round === 'league')) {
    results = record(results, match.id, match.number, 0);
  }
  return results;
}

test('the published fixture order gives each squad two league matches', () => {
  const { matches } = deriveTournament();
  const league = matches.filter(match => match.round === 'league');
  assert.equal(matches.length, 10);
  assert.deepEqual(league.map(match => [match.home, match.away]), [
    ['vampires', 'alpha'], ['glaziers', 'maverick'], ['jaiye-jaiye', 'coin'], ['alpha', 'glaziers'],
    ['maverick', 'top-boys'], ['coin', 'vampires'], ['top-boys', 'jaiye-jaiye']
  ]);
  assert.equal(new Set(teams.flatMap(team => team.players)).size, 42);
  for (const team of teams) {
    assert.equal(team.players.length, 6);
    assert.ok(team.players.includes(team.captain));
    assert.equal(league.filter(match => [match.home, match.away].includes(team.id)).length, 2);
  }
});

test('league draws earn one point, live scores earn none and earlier cup scores cannot appear', () => {
  const first = deriveTournament().matches[0];
  const live = record({}, first.id, 1, 1, { status: 'live' });
  assert.equal(deriveTournament(live).standings[0].points, 0);
  const draw = record(live, first.id, 2, 2);
  assert.equal(winnerOf(first, draw), null);
  const { standings, results } = deriveTournament({ ...draw, q1: { home: 4, away: 1 }, _semiDraw: ['q1', 'q2', 'q3', 'q4'] });
  assert.deepEqual(results, draw);
  for (const id of [first.home, first.away]) {
    const row = standings.find(row => row.id === id);
    assert.deepEqual([row.played, row.points, row.scored, row.conceded, row.difference], [1, 1, 2, 2, 0]);
  }
});

test('table ranks by points, goal difference and goals scored, with admin confirmation for a tied cutoff', () => {
  let results = record({}, 'league-1', 2, 1);
  results = record(results, 'league-2', 4, 3);
  results = record(results, 'league-3', 2, 0);
  results = record(results, 'league-7', 1, 1);
  const { standings } = deriveTournament(results);
  assert.deepEqual(standings.slice(0, 3).map(row => row.id), ['jaiye-jaiye', 'glaziers', 'vampires']);
  const league = completeLeague();
  const scores = deriveTournament(league).standings;
  const top = scores.slice(0, 4).map(row => row.id);
  assert.equal(validDraw(top, scores), true);
  assert.equal(validDraw([scores[6].id, ...top.slice(1)], scores), false);

  let level = {};
  for (let i = 1; i <= 7; i++) level = record(level, `league-${i}`, 0, 0);
  level = record(level, 'league-1', 1, 0);
  const tied = deriveTournament(level).standings;
  assert.equal(tied[0].id, 'vampires');
  assert.equal(tied[1].rank, tied[4].rank);
  assert.equal(validDraw(['alpha', 'coin', 'glaziers', 'maverick'], tied), false);
  assert.equal(validDraw(['jaiye-jaiye', 'coin', 'glaziers', 'maverick'], tied), false);
  assert.equal(validDraw(['vampires', 'coin', 'glaziers', 'maverick'], tied), true);
});

test('knockout shootouts advance winners and corrections discard only dependent results', () => {
  let results = completeLeague();
  const top = deriveTournament(results).standings.slice(0, 4).map(row => row.id);
  results = { ...results, _semiDraw: top };
  results = record(results, 's1', 1, 1, { penaltyHome: 3, penaltyAway: 2 });
  results = record(results, 's2', 2, 0);
  results = record(results, 'f1', 0, 0, { penaltyHome: 2, penaltyAway: 3 });
  const final = deriveTournament(results).matches.at(-1);
  assert.deepEqual([final.home, final.away, winnerOf(final, results)], [top[0], top[2], top[2]]);
  const edited = record(results, 's1', 0, 1);
  assert.ok(edited.s2);
  assert.equal(edited.f1, undefined);
  const changed = deriveTournament({ ...results, _deductions: { [top[0]]: 12 } });
  assert.equal(changed.standings.at(-1).id, top[0]);
  for (const key of ['_semiDraw', 's1', 's2', 'f1']) assert.equal(changed.results[key], undefined);
  const reopened = record(results, 'league-1', 0, 0, { status: 'live' });
  assert.equal(reopened._semiDraw, undefined);
  assert.equal(reopened.f1, undefined);
  assert.equal(isFinal({ home: 2, away: 1 }), true);
});

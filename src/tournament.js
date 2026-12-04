export const competitionId = 'hive-december-2026';

export const teams = [
  { id: 'vampires', name: 'D Vampires FC', short: 'D Vampires', captain: 'Afuye', players: ['Afuye', 'Tola', 'Ahmed', 'Keshi', 'SuareZ', 'Yellow'], color: '#f5c2c0' },
  { id: 'alpha', name: 'Alpha FC', short: 'Alpha', captain: 'Enzo', players: ['Enzo', 'Gadafi', 'Pogba', 'Yenkarh', 'Vector', 'Kula'], color: '#c4d6ff' },
  { id: 'glaziers', name: 'Glaziers FC', short: 'Glaziers', captain: 'Mato', players: ['Mato', 'Bongo', 'Yomi', 'Legit', 'Tee Best', 'Ade'], color: '#c4e7fd' },
  { id: 'maverick', name: 'Maverick FC', short: 'Maverick', captain: 'Mm', players: ['Mm', 'Emzy', 'Atere', 'Bailey', 'Tycoon', 'Avincii'], color: '#bfe3e5' },
  { id: 'jaiye-jaiye', name: 'Jaiye Jaiye FC', short: 'Jaiye Jaiye', captain: 'Ray', players: ['Ray', 'Kufrey', 'C star', 'Tunde', 'Matthew', 'Leksony'], color: '#c8ccee' },
  { id: 'coin', name: 'Coin FC', short: 'Coin', captain: 'Coin', players: ['Coin', 'Cashapp', 'Toyosi', 'Shedo', 'Hyfie', 'Richhy'], color: '#f5d274' },
  { id: 'top-boys', name: 'Top Boys FC', short: 'Top Boys', captain: 'Lamarr', players: ['Lamarr', 'Adewole', 'Yaya', 'Lucky', 'Tunifa', 'Jago'], color: '#f3e5b3' }
];

export const teamById = Object.fromEntries(teams.map(team => [team.id, team]));
const leagueFixtures = [
  ['vampires', 'alpha'],
  ['glaziers', 'maverick'],
  ['jaiye-jaiye', 'coin'],
  ['alpha', 'glaziers'],
  ['maverick', 'top-boys'],
  ['coin', 'vampires'],
  ['top-boys', 'jaiye-jaiye']
].map(([home, away], index) => ({ id: `league-${index + 1}`, round: 'league', number: index + 1, home, away }));

export const roundNames = { league: 'League match', semi: 'Semi-final', final: 'Final' };

export function isFinal(result) {
  return Boolean(result && result.status !== 'live');
}

export function isSharedTitle(result) {
  return result?.status === 'joint-champions';
}

export function winnerOf(match, results) {
  const result = match && results[match.id];
  if (!isFinal(result) || isSharedTitle(result) || !match.home || !match.away) return null;
  if (result.home > result.away) return match.home;
  if (result.away > result.home) return match.away;
  if (match.round === 'league') return null;
  if (Number.isInteger(result.penaltyHome) && Number.isInteger(result.penaltyAway) && result.penaltyHome !== result.penaltyAway) {
    return result.penaltyHome > result.penaltyAway ? match.home : match.away;
  }
  return result.penaltyWinner === 'home' ? match.home : result.penaltyWinner === 'away' ? match.away : null;
}

function compareRecord(a, b) {
  return b.points - a.points || b.difference - a.difference || b.scored - a.scored;
}

function leagueTable(results) {
  const rows = teams.map(team => {
    const deducted = results._deductions?.[team.id] || 0;
    return { id: team.id, played: 0, scored: 0, conceded: 0, difference: 0, points: -deducted || 0, deducted };
  });
  const byId = Object.fromEntries(rows.map(row => [row.id, row]));
  for (const match of leagueFixtures) {
    const score = results[match.id];
    if (!isFinal(score)) continue;
    for (const [side, opponent] of [['home', 'away'], ['away', 'home']]) {
      const row = byId[match[side]];
      row.played++;
      row.scored += score[side];
      row.conceded += score[opponent];
      row.difference = row.scored - row.conceded;
      row.points += score[side] > score[opponent] ? 3 : Number(score[side] === score[opponent]);
    }
  }
  rows.sort((a, b) => compareRecord(a, b) || teamById[a.id].name.localeCompare(teamById[b.id].name));
  rows.forEach((row, i) => { row.rank = i && compareRecord(rows[i - 1], row) === 0 ? rows[i - 1].rank : i + 1; });
  return rows;
}

// A tie across fourth place needs an organiser's decision. Display order never breaks the tie.
export function validDraw(draw, standings) {
  if (!Array.isArray(draw) || draw.length !== 4 || new Set(draw).size !== 4) return false;
  const cutoff = standings[3].rank;
  return draw.every(id => standings.some(row => row.id === id && row.rank <= cutoff))
    && standings.every(row => row.rank >= cutoff || draw.includes(row.id));
}

export function deriveTournament(input = {}) {
  const results = {};
  const matches = [];
  function addMatch(match) {
    matches.push(match);
    const saved = input[match.id];
    if (isSharedTitle(saved) && match.round !== 'final') return match;
    if (match.home && match.away && saved?.homeId === match.home && saved.awayId === match.away) results[match.id] = saved;
    return match;
  }
  leagueFixtures.forEach(addMatch);
  const deductions = Object.fromEntries(teams.map(team => [team.id, input._deductions?.[team.id]])
    .filter(([, value]) => Number.isInteger(value) && value > 0 && value <= 99));
  if (Object.keys(deductions).length) results._deductions = deductions;
  const standings = leagueTable(results);
  const leagueComplete = leagueFixtures.every(match => isFinal(results[match.id]));
  const draw = leagueComplete && validDraw(input._semiDraw, standings) ? input._semiDraw : null;
  if (draw) results._semiDraw = draw;
  const semis = [0, 2].map((slot, index) => addMatch({
    id: `s${index + 1}`, round: 'semi', number: index + 1, home: draw?.[slot] ?? null, away: draw?.[slot + 1] ?? null
  }));
  addMatch({ id: 'f1', round: 'final', number: 1, home: winnerOf(semis[0], results), away: winnerOf(semis[1], results) });
  return { matches, results, standings, leagueComplete };
}

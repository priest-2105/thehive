import { deriveTournament, teams } from '../src/tournament.js';
import { currentCompetition, handle, method, readResults, reply, requireAdmin, writeResults } from '../src/blob-api.js';

export default async function handler(req, res) {
  if (!method(req, res, ['POST']) || !requireAdmin(req, res) || !currentCompetition(req, res)) return;
  await handle(res, async () => {
    const { teamId, points } = req.body;
    if (!teams.some(team => team.id === teamId) || !Number.isInteger(points) || points < 0 || points > 99) {
      return reply(res, 400, { error: 'Choose a team and enter a deduction from 0 to 99 points.' });
    }
    const { results, etag } = await readResults({ forUpdate: true });
    const next = deriveTournament({ ...results, _deductions: { ...results._deductions, [teamId]: points } }).results;
    await writeResults(next, etag);
    reply(res, 200, { results: next });
  });
}

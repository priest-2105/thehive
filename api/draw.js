import { deriveTournament, validDraw } from '../src/tournament.js';
import { currentCompetition, handle, method, readResults, reply, requireAdmin, writeResults } from '../src/blob-api.js';

export default async function handler(req, res) {
  if (!method(req, res, ['POST']) || !requireAdmin(req, res) || !currentCompetition(req, res)) return;
  await handle(res, async () => {
    const { results, etag } = await readResults({ forUpdate: true });
    const { standings, leagueComplete } = deriveTournament(results);
    const draw = req.body.draw;
    if (!leagueComplete || !validDraw(draw, standings)) return reply(res, 400, { error: 'Finish the league and select the four qualifying teams.' });
    const next = deriveTournament({ ...results, _semiDraw: draw }).results;
    await writeResults(next, etag);
    reply(res, 200, { results: next });
  });
}

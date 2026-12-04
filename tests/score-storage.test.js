import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import resultsHandler from '../api/results.js';
import { sessionCookie } from '../src/blob-api.js';
import { competitionId, deriveTournament, isFinal, winnerOf } from '../src/tournament.js';

// Exercise the installed Blob SDK with a loopback store, including its real error classes.
async function localStore(t, { initial, onPut }) {
  const path = `${competitionId}/results.json`;
  const state = { results: initial, version: 1, writes: [], reads: 0 };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    let response;
    const tag = `"v${state.version}"`;
    if (req.method === 'GET' && url.searchParams.get('url') === path) {
      state.reads++;
      if (state.results) response = { url: `${origin}/content`, pathname: path, etag: tag };
      else { res.statusCode = 404; response = { error: { code: 'not_found' } }; }
    } else if (req.method === 'GET' && url.pathname === '/content') {
      res.setHeader('ETag', 'W/"delivery-version"');
      response = { results: state.results };
    } else if (req.method === 'PUT' && url.searchParams.get('pathname') === path) {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      state.writes.push(req.headers);
      const failure = onPut?.(state);
      if (failure) { res.statusCode = failure.status; response = { error: { code: failure.code } }; }
      else {
        state.results = JSON.parse(raw).results;
        state.version++;
        response = { url: `${origin}/content`, pathname: path, etag: `"v${state.version}"` };
      }
    } else { res.statusCode = 400; response = { error: { code: 'bad_request' } }; }
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(response));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const env = {
    VERCEL_BLOB_API_URL: origin, BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_fixture_local',
    VERCEL_BLOB_RETRIES: '0', ADMIN_PASSWORD: 'local-score-test'
  };
  const previous = {};
  for (const [key, value] of Object.entries(env)) {
    previous[key] = process.env[key];
    process.env[key] = value;
  }
  t.after(async () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  });
  return state;
}

const score = { home: 2, away: 1, homeId: 'vampires', awayId: 'alpha', status: 'final', penaltyHome: null, penaltyAway: null, penaltyWinner: null };
async function save(payload = { ...score, matchId: 'league-1' }) {
  const headers = { cookie: sessionCookie({ headers: {} }).split(';')[0] };
  const res = {
    setHeader() {}, status(code) { this.code = code; return this; }, json(data) { this.body = data; }
  };
  await resultsHandler({ method: 'POST', headers, body: { previous: null, ...payload, competitionId } }, res);
  return res;
}

test('a concurrent score in another match survives a retried save', async t => {
  const other = { ...score, homeId: 'glaziers', awayId: 'maverick' };
  const state = await localStore(t, { initial: {}, onPut(store) {
    if (store.writes.length === 1) {
      store.results['league-2'] = other;
      store.version++;
      return { status: 412, code: 'precondition_failed' };
    }
  } });
  const response = await save();
  assert.equal(response.code, 200);
  assert.deepEqual(response.body.results, { 'league-1': score, 'league-2': other });
  assert.deepEqual(state.writes.map(headers => headers['x-if-match']), ['"v1"', '"v2"']);
  assert.ok(state.writes.every(headers => headers['x-allow-overwrite'] === '1'));
});

test('a concurrent edit to the same match is reported and preserved', async t => {
  const other = { ...score, home: 3 };
  const state = await localStore(t, { initial: {}, onPut(store) {
    store.results['league-1'] = other;
    store.version++;
    return { status: 412, code: 'precondition_failed' };
  } });
  assert.equal((await save()).code, 409);
  assert.equal(state.writes.length, 1);
  assert.deepEqual(state.results['league-1'], other);
});

test('first save creates the file, and resending the identical score succeeds without a second write', async t => {
  const state = await localStore(t, {});
  assert.equal((await save()).code, 200);
  assert.equal((await save()).code, 200);
  assert.equal(state.writes.length, 1);
  assert.equal(state.writes[0]['x-allow-overwrite'], '0');
  assert.equal(state.writes[0]['x-if-match'], undefined);
});

test('permission failures give an actionable error without retrying', async t => {
  t.mock.method(console, 'error', () => {});
  const state = await localStore(t, { initial: {}, onPut: () => ({ status: 403, code: 'forbidden' }) });
  const response = await save();
  assert.equal(response.code, 503);
  assert.equal(response.body.code, 'storage_access');
  assert.equal(state.writes.length, 1);
});

test('a joint title saves only the two finalists and their shared prize, and follows semi-final corrections', async t => {
  const initial = { _semiDraw: ['maverick', 'jaiye-jaiye', 'coin', 'alpha'] };
  for (const match of deriveTournament().matches.filter(match => match.round === 'league')) {
    initial[match.id] = { homeId: match.home, awayId: match.away, home: 0, away: 0, status: 'final' };
  }
  for (const match of deriveTournament(initial).matches.filter(match => match.round === 'semi')) {
    initial[match.id] = { homeId: match.home, awayId: match.away, home: 1, away: 0, status: 'final' };
  }
  const state = await localStore(t, { initial });
  const final = { matchId: 'f1', status: 'joint-champions', homeId: 'maverick', awayId: 'coin' };
  assert.equal((await save({ ...final, matchId: 's1', awayId: 'jaiye-jaiye' })).code, 400);
  assert.equal((await save({ ...final, awayId: 'alpha' })).code, 409);
  assert.equal((await save({ ...final, home: 0, away: 0 })).code, 400);
  const response = await save(final);
  assert.equal(response.code, 200);
  assert.deepEqual(state.results, { ...initial, f1: { homeId: 'maverick', awayId: 'coin', status: 'joint-champions', prizeShared: true } });
  assert.ok(isFinal(state.results.f1));
  assert.equal(winnerOf(deriveTournament(state.results).matches.at(-1), state.results), null);
  assert.equal((await save(final)).code, 200);
  assert.equal(state.writes.length, 1);
  const corrected = await save({ ...initial.s1, matchId: 's1', previous: initial.s1, home: 0, away: 1 });
  assert.equal(corrected.code, 200);
  assert.equal(corrected.body.results.f1, undefined);
});

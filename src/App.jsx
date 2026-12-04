import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { competitionId, deriveTournament, isFinal, isSharedTitle, roundNames, teamById, winnerOf } from './tournament.js';
import { changeTimer, freshTimer, phaseDuration, phaseLabel, timerSnapshot } from './timer.js';
import { readTimer, saveTimer, storageKeys } from './local-state.js';

import { Icon, MatchRow } from './match-ui.jsx';
import { BracketScreen, FixturesScreen, MatchesScreen, StandingsScreen, TeamDetail, TeamsScreen, readPublicRoute } from './Matchday.jsx';
import { AdminQueue, Deductions } from './AdminLeague.jsx';

const adminRoute = window.location.pathname.startsWith('/admin') || window.location.pathname === '/timer';

function celebrateChampion() {
  const colors = ['#f4cf57', '#ffe9a3', '#d7f15b', '#6acb86', '#ffffff'];
  confetti({ particleCount: 75, angle: 60, spread: 65, origin: { x: 0.12, y: 0.75 }, colors, shapes: ['star', 'circle'], disableForReducedMotion: true });
  confetti({ particleCount: 75, angle: 120, spread: 65, origin: { x: 0.88, y: 0.75 }, colors, shapes: ['star', 'circle'], disableForReducedMotion: true });
}

function CelebrateButton() {
  return <button type="button" className="celebrate-fab" onClick={celebrateChampion} aria-label="Replay champion celebration"><Icon name="celebrate" size={19} /> Celebrate</button>;
}

function BottomNav({ items, selected, onSelect, admin = false }) {
  return <nav className={`bottom-nav ${admin ? 'bottom-nav-admin' : ''}`} aria-label={admin ? 'Admin navigation' : 'Tournament navigation'}>
    {items.map(id => {
      const label = id[0].toUpperCase() + id.slice(1);
      const icon = { queue: 'fixtures', results: 'matches' }[id] || id;
      const props = { className: selected === id ? 'nav-item active' : 'nav-item', 'aria-current': selected === id ? 'page' : undefined };
      const content = <><Icon name={icon} size={21} /><span>{label}</span></>;
      return admin ? <button type="button" key={id} {...props} onClick={() => onSelect(id)}>{content}</button>
        : <a key={id} {...props} href={`#${id}`}>{content}</a>;
    })}
  </nav>;
}

function AppHeader({ admin = false, right }) {
  return <header className={`app-header ${admin ? 'app-header-admin' : ''}`}>
    <a className="app-brand" href={admin ? '/admin' : '#fixtures'}><span className="hive-symbol" aria-hidden="true">H</span>
      <span><strong>Hive Football League</strong><small>{admin ? 'Match control' : 'End of Year 2026'}</small></span></a>
    {right}
  </header>;
}

function TimerScreen({ timer, matches, results, admin = false, onAction }) {
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [setMinutes, setSetMinutes] = useState(() => String(Math.floor(timer.remainingMs / 60000)));
  const [setSeconds, setSetSeconds] = useState(() => String(Math.ceil(timer.remainingMs / 1000) % 60));
  useEffect(() => {
    setSetMinutes(String(Math.floor(timer.remainingMs / 60000)));
    setSetSeconds(String(Math.ceil(timer.remainingMs / 1000) % 60));
  }, [timer.matchId, timer.phase, timer.remainingMs]);
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 250);
    const refresh = () => setNow(Date.now());
    document.addEventListener('visibilitychange', refresh);
    return () => { window.clearInterval(interval); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  const match = matches.find(item => item.id === timer.matchId && item.home && item.away && !isFinal(results[item.id])
    && item.home === timer.homeId && item.away === timer.awayId);
  const remaining = timer.status === 'running' ? Math.max(0, timer.remainingMs - (now - timer.syncedAt)) : timer.remainingMs;
  const status = timer.status === 'running' && remaining === 0 ? 'finished' : timer.status;
  const total = phaseDuration(timer.round, timer.phase);
  const minutes = String(Math.floor(Math.ceil(remaining / 1000) / 60)).padStart(2, '0');
  const seconds = String(Math.ceil(remaining / 1000) % 60).padStart(2, '0');
  const upcoming = matches.filter(item => item.home && item.away && !isFinal(results[item.id]));
  async function act(action, matchId) {
    if (action === 'select' && timer.matchId && timer.matchId !== matchId && status !== 'ready' && !window.confirm('Switch matches and discard the current clock?')) return;
    if (action === 'reset' && !window.confirm('Reset this match to the first half?')) return;
    if (status === 'running' && ['jump', 'seek'].includes(action) && !window.confirm('Stop the current clock and change its time?')) return;
    setBusy(true); setError('');
    try { await onAction(action, matchId); } catch (cause) { setError(cause.message); } finally { setBusy(false); }
  }
  function setTime(event) {
    event.preventDefault();
    const mins = Number(setMinutes), secs = Number(setSeconds);
    if (setMinutes === '' || setSeconds === '' || !Number.isInteger(mins) || !Number.isInteger(secs) || mins < 0 || secs < 0 || secs > 59 || (mins * 60 + secs) * 1000 > total) return setError(`Enter a time from 0:00 to ${total / 60000}:00.`);
    act('seek', (mins * 60 + secs) * 1000);
  }
  return <div className="screen-content timer-screen"><div className="screen-title"><h1>Match timer</h1><p>Clock on this browser</p></div>
    {admin && <label className="timer-picker">Match<select value={match?.id || ''} onChange={event => event.target.value && act('select', event.target.value)} disabled={busy}><option value="">Choose a match</option>{upcoming.map(item => <option key={item.id} value={item.id}>{roundNames[item.round]} {item.number}: {teamById[item.home].short} vs {teamById[item.away].short}</option>)}</select></label>}
    {match ? <><section className={`timer-board ${status === 'finished' ? 'is-finished' : ''}`}><div className="timer-board-top"><span>{roundNames[match.round]} {match.number}</span><strong>{status === 'finished' ? 'TIME UP' : status.toUpperCase()}</strong></div><div className="timer-matchup"><span>{teamById[match.home]?.short || 'TBD'}</span><b>vs</b><span>{teamById[match.away]?.short || 'TBD'}</span></div><div className="timer-phase">{phaseLabel[timer.phase]}</div><div className="timer-clock" role="timer" aria-label={`${minutes} minutes ${seconds} seconds remaining`}>{minutes}<span>:</span>{seconds}</div><div className="timer-track"><span style={{ transform: `scaleX(${remaining / total})` }} /></div><div className="timer-board-foot">{timer.phase === 'break' ? '2-minute break' : `${total / 60000} minutes per half`}<span>{status === 'finished' ? timer.phase === 'second' ? 'Full time' : 'Ready for next phase' : status === 'paused' ? 'Clock paused' : 'No automatic added time'}</span></div></section>
      {admin && <><div className="timer-controls">{status === 'ready' && <button type="button" className="timer-primary" disabled={busy} onClick={() => act('start')}>Start {phaseLabel[timer.phase].toLowerCase()}</button>}{status === 'running' && <button type="button" className="timer-primary" disabled={busy} onClick={() => act('pause')}>Pause clock</button>}{status === 'paused' && <button type="button" className="timer-primary" disabled={busy} onClick={() => act('resume')}>Resume clock</button>}{status === 'finished' && timer.phase !== 'second' && <button type="button" className="timer-primary" disabled={busy} onClick={() => act('next')}>Set up {timer.phase === 'first' ? 'half-time' : 'second half'}</button>}<button type="button" className="timer-reset" disabled={busy} onClick={() => act('reset')}>Reset this match</button></div><section className="timer-adjust"><h2>Jump to a phase</h2><div className="timer-phase-buttons">{['first', 'break', 'second'].map(phase => <button type="button" key={phase} aria-pressed={timer.phase === phase} disabled={busy} onClick={() => act('jump', phase)}>{phaseLabel[phase]}</button>)}</div><form onSubmit={setTime}><label>Set time left</label><div className="timer-time-inputs"><input type="number" inputMode="numeric" min="0" max={total / 60000} aria-label="Minutes left" value={setMinutes} onChange={event => setSetMinutes(event.target.value)} /><span>:</span><input type="number" inputMode="numeric" min="0" max="59" aria-label="Seconds left" value={setSeconds} onChange={event => setSetSeconds(event.target.value)} /><button type="submit" disabled={busy}>Apply</button></div></form></section></>}
      {error && <p className="form-error" role="alert">{error}</p>}<p className="timer-help">The referee decides when to blow the whistle. Each phase stops at zero and waits for the admin to continue.</p></> : <div className="timer-empty"><Icon name="timer" size={36} /><h2>No match on the clock</h2><p>{admin ? 'Choose an upcoming match to prepare its first half.' : 'The admin will choose a match when play is ready.'}</p></div>}
    {!admin && <a className="timer-back" href="/">Back to fixtures</a>}
  </div>;
}

function LoginScreen({ onLogin }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError('');
    try { await onLogin(password); } catch (cause) { setError(cause.message); } finally { setBusy(false); }
  }
  return <div className="app-shell admin-shell"><AppHeader admin /><main className="login-screen"><div className="login-icon"><Icon name="lock" size={30} /></div><h1>Admin sign in</h1><p>Enter the shared admin password.</p><form onSubmit={submit}><label htmlFor="admin-password">Password</label><input id="admin-password" type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} required />{error && <p className="form-error" role="alert">{error}</p>}<button type="submit" disabled={busy} className="primary-button">{busy ? 'Please wait...' : 'Sign in'}</button></form><a href="/" className="plain-link">View tournament</a></main></div>;
}

function ScoreField({ label, value, onChange }) {
  return <div className="score-field"><span>{label}</span><div className="score-stepper"><button type="button" aria-label={`Decrease ${label} score`} disabled={Number(value) <= 0} onClick={() => onChange(Math.max(0, Number(value) - 1))}>−</button><input type="number" min="0" max="99" inputMode="numeric" placeholder="0" aria-label={`${label} score`} value={value} onChange={event => onChange(event.target.value)} /><button type="button" aria-label={`Increase ${label} score`} disabled={Number(value) >= 99} onClick={() => onChange(Math.min(99, Number(value) + 1))}>+</button></div></div>;
}

function ScoreSheet({ match, existing, onClose, onSave }) {
  const [shared, setShared] = useState(isSharedTitle(existing));
  const [home, setHome] = useState(existing?.home ?? 0), [away, setAway] = useState(existing?.away ?? 0);
  const [penaltyHome, setPenaltyHome] = useState(existing?.penaltyHome ?? ''), [penaltyAway, setPenaltyAway] = useState(existing?.penaltyAway ?? '');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const tied = match.round !== 'league' && home !== '' && away !== '' && Number(home) === Number(away);
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  async function saveOutcome(outcome) {
    setBusy(true); setError('');
    try { await onSave({ matchId: match.id, previous: existing, homeId: match.home, awayId: match.away, ...outcome }); onClose(); }
    catch (cause) { setError(cause.message); setBusy(false); }
  }
  async function submit(event) {
    event.preventDefault();
    if (shared) return saveOutcome({ status: 'joint-champions' });
    const h = Number(home), a = Number(away);
    const status = event.nativeEvent.submitter?.value === 'final' ? 'final' : 'live';
    if (home === '' || away === '' || !Number.isInteger(h) || !Number.isInteger(a) || h < 0 || a < 0 || h > 99 || a > 99) return setError('Enter a score from 0 to 99 for each team.');
    const ph = Number(penaltyHome), pa = Number(penaltyAway);
    if (status === 'final' && tied && (penaltyHome === '' || penaltyAway === '' || ![ph, pa].every(score => Number.isInteger(score) && score >= 0 && score <= 99) || ph === pa)) return setError('Enter different penalty goal totals for both teams.');
    await saveOutcome({ home: h, away: a, status, penaltyHome: status === 'final' && tied ? ph : null, penaltyAway: status === 'final' && tied ? pa : null });
  }
  const sides = [
    { id: match.home, value: home, set: setHome, penalties: penaltyHome, setPenalties: setPenaltyHome },
    { id: match.away, value: away, set: setAway, penalties: penaltyAway, setPenalties: setPenaltyAway }
  ];
  const finalScore = isFinal(existing);
  const buttons = finalScore ? ['final', 'live'] : ['live', 'final'];
  return <dialog ref={dialog} className="score-modal" aria-labelledby="sheet-title"
    onCancel={event => { if (busy) event.preventDefault(); else onClose(); }}
    onClick={event => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <section className="score-sheet"><div className="sheet-grip" />
      <div className="sheet-heading"><div><small>{roundNames[match.round]} {match.number}</small>
        <h2 id="sheet-title">{match.round === 'final' ? 'Final outcome' : finalScore ? 'Edit final score' : existing ? 'Update live score' : 'Start scoring'}</h2></div>
        <button type="button" className="icon-button" disabled={busy} aria-label="Close" onClick={onClose}><Icon name="close" size={22} /></button>
      </div>
      <form onSubmit={submit}>
        {match.round === 'final' && <label className="timer-picker">Outcome
          <select aria-label="Outcome" value={shared ? 'shared' : 'score'} disabled={busy} onChange={event => { setShared(event.target.value === 'shared'); setError(''); }}>
            <option value="score">Match score</option><option value="shared">Joint champions · Prize shared</option>
          </select>
        </label>}
        {shared ? <p>{teamById[match.home].name} and {teamById[match.away].name} will be recorded as joint champions who shared the prize.</p> : <div className="sheet-scores">{sides.map((side, index) => <React.Fragment key={side.id}>
          {index === 1 && <span className="sheet-vs" aria-hidden="true">:</span>}
          <ScoreField label={teamById[side.id].short} value={side.value} onChange={value => { setError(''); side.set(value); }} />
        </React.Fragment>)}</div>}
        {!shared && tied && <fieldset className="penalty-choice"><legend>Penalty shootout, if marking full time</legend>
          <div className="penalty-scores">{sides.map(side => <label key={side.id}><span>{teamById[side.id].short}</span>
            <input type="number" min="0" max="99" inputMode="numeric" placeholder="0" aria-label={`${teamById[side.id].short} penalty goals`}
              value={side.penalties} onChange={event => { setError(''); side.setPenalties(event.target.value); }} />
          </label>)}</div>
        </fieldset>}
        {finalScore && <p className="sheet-note">A correction can change qualification and clear results for affected knockout matches.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        {shared ? <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Confirm joint champions'}</button> :
        <div className="score-actions">{buttons.map(status => <button key={status} type="submit" value={status}
          className={status === 'final' ? 'primary-button' : 'secondary-button'} disabled={busy}>
          {status === 'final' ? (busy ? 'Saving…' : finalScore ? 'Save final correction' : 'Mark full time')
            : finalScore ? 'Reopen as live' : existing ? 'Update live score' : 'Save live score'}
        </button>)}</div>}
      </form>
    </section>
  </dialog>;
}

function AdminResults({ matches, results, onEdit, onClear }) {
  const completed = matches.filter(match => isFinal(results[match.id]));
  return <div className="screen-content"><div className="screen-title"><h1>Results</h1><p>{completed.length} of {matches.length} matches complete</p></div>{completed.length ? <div className="row-stack">{completed.slice().reverse().map(match => <MatchRow key={match.id} match={match} results={results} action={<button type="button" className="record-button" onClick={() => onEdit(match)}>Edit result <Icon name="chevron" size={18} /></button>} />)}</div> : <div className="empty-state"><div className="empty-icon"><Icon name="matches" size={32} /></div><h2>No scores yet</h2><p>Record the first match from the queue.</p></div>}<button type="button" className="reset-button" onClick={onClear}>Reset all results</button></div>;
}

export default function App() {
  const [results, setResults] = useState({});
  const [timer, setTimer] = useState(() => readTimer(window.localStorage));
  const [authed, setAuthed] = useState(false);
  const [loaded, setLoaded] = useState(false), [connectionError, setConnectionError] = useState('');
  const [route, setRoute] = useState(readPublicRoute);
  const [query, setQuery] = useState('');
  const revision = useRef(0);
  const [adminTab, setAdminTab] = useState(['/admin/timer', '/timer'].includes(window.location.pathname) ? 'timer' : 'queue');
  const [editing, setEditing] = useState(null);
  const tournament = useMemo(() => deriveTournament(results), [results]);
  const { matches, standings } = tournament;
  const championship = isSharedTitle(results.f1) ? 'joint-champions' : winnerOf(matches.find(match => match.id === 'f1'), results);

  useEffect(() => {
    if (loaded && championship) celebrateChampion();
  }, [loaded, championship]);

  useEffect(() => {
    if (window.location.pathname === '/timer') window.history.replaceState(null, '', '/admin/timer');
    function onStorage(event) {
      if (event.key === storageKeys.timer) setTimer(readTimer(window.localStorage));
    }
    const onHashChange = () => {
      setRoute(readPublicRoute());
      window.scrollTo({ top: 0, behavior: 'instant' });
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('storage', onStorage);
    return () => { window.removeEventListener('storage', onStorage); window.removeEventListener('hashchange', onHashChange); };
  }, []);

  useEffect(() => {
    let active = true;
    async function refresh() {
      const version = ++revision.current;
      try {
        const data = await api('/state');
        if (!active || version !== revision.current) return;
        setResults(data.results);
        setAuthed(data.authenticated);
        setConnectionError('');
      } catch (error) { if (active && version === revision.current) setConnectionError('Live score updates are temporarily unavailable.'); }
      finally { if (active) setLoaded(true); }
    }
    refresh();
    const interval = window.setInterval(refresh, 10000);
    const onFocus = () => refresh();
    window.addEventListener('focus', onFocus);
    return () => { active = false; window.clearInterval(interval); window.removeEventListener('focus', onFocus); };
  }, []);

  function editMatch(match) {
    setEditing({ match, previous: results[match.id] || null });
  }
  function selectAdmin(tab) { setAdminTab(tab); window.history.replaceState(null, '', tab === 'timer' ? '/admin/timer' : '/admin'); window.scrollTo(0, 0); }
  async function login(password) {
    await api('/login', { method: 'POST', body: { password } });
    revision.current++;
    setAuthed(true);
  }
  async function logout() { try { await api('/logout', { method: 'POST' }); } finally { revision.current++; setAuthed(false); setEditing(null); } }
  async function save(path, body, method = 'POST') {
    let data;
    try { data = await api(path, { method, body: { ...body, competitionId } }); }
    catch (error) {
      if (error.status === 409) {
        const latest = await api('/state');
        revision.current++;
        setResults(latest.results);
      }
      throw error;
    }
    revision.current++;
    setResults(data.results);
    setConnectionError('');
  }
  async function controlTimer(action, matchId) {
    let next;
    if (action === 'select') {
      const match = deriveTournament(results).matches.find(item => item.id === matchId);
      if (!match?.home || !match?.away || isFinal(results[match.id])) throw new Error('Choose an upcoming or live match with both teams known.');
      next = { ...freshTimer(match.id, match.round), homeId: match.home, awayId: match.away };
    } else next = changeTimer(timer, action, Date.now(), matchId);
    saveTimer(window.localStorage, next);
    setTimer({ ...timerSnapshot(next), syncedAt: Date.now() });
  }
  async function clearResults() {
    if (!window.confirm('Reset all tournament results for everyone and this browser’s timer?')) return;
    try { await save('/results', {}, 'DELETE'); }
    catch (error) { window.alert(error.message); return; }
    saveTimer(window.localStorage, freshTimer());
    setTimer(readTimer(window.localStorage));
  }

  if (!loaded && adminRoute) return <div className="app-loading">Loading tournament…</div>;
  if (adminRoute && !authed) return <LoginScreen onLogin={login} />;
  if (adminRoute) return <div className={`app-shell admin-shell ${championship ? 'has-champion' : ''}`}>
    <AppHeader admin right={<button type="button" className="header-action" onClick={logout} aria-label="Sign out"><Icon name="logout" size={21} /></button>} />
    {connectionError && <div className="connection-banner" role="status">{connectionError}</div>}
    <main className="app-main" id="main">
      {adminTab === 'queue' && <AdminQueue tournament={tournament} onRecord={editMatch} onSaveDraw={draw => save('/draw', { draw })} />}
      {adminTab === 'results' && <AdminResults matches={matches} results={results} onEdit={editMatch} onClear={clearResults} />}
      {adminTab === 'standings' && <StandingsScreen {...tournament} admin><Deductions results={results} onSave={body => save('/deductions', body)} /></StandingsScreen>}
      {adminTab === 'bracket' && <BracketScreen {...tournament} admin />}
      {adminTab === 'timer' && <TimerScreen timer={timer} matches={matches} results={results} admin onAction={controlTimer} />}
    </main>
    {championship && <CelebrateButton />}
    <BottomNav admin selected={adminTab} onSelect={selectAdmin} items={['queue', 'results', 'standings', 'bracket', 'timer']} />
    {editing && <ScoreSheet key={editing.match.id} match={editing.match} existing={editing.previous} onClose={() => setEditing(null)} onSave={body => save('/results', body)} />}
  </div>;

  return <div className={`app-shell public-shell ${championship ? 'has-champion' : ''}`}>
    <AppHeader right={<a className="admin-link" href="/admin"><Icon name="lock" size={15} /> Admin</a>} />
    {connectionError && <div className="connection-banner" role="status">{connectionError}</div>}
    <main className="app-main" id="main">
      {route.team ? <TeamDetail team={route.team} {...tournament} /> : <>
        {route.tab === 'fixtures' && <FixturesScreen {...tournament} />}
        {route.tab === 'standings' && <StandingsScreen {...tournament} />}
        {route.tab === 'teams' && <TeamsScreen query={query} setQuery={setQuery} />}
        {route.tab === 'matches' && <MatchesScreen {...tournament} />}
        {route.tab === 'bracket' && <BracketScreen {...tournament} />}
      </>}
    </main>
    {championship && <CelebrateButton />}
    <BottomNav selected={route.tab} items={['fixtures', 'standings', 'teams', 'matches', 'bracket']} />
  </div>;
}

async function api(path, options = {}) {
  const response = await fetch(`/api${path}`, { method: options.method || 'GET', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, ...(options.body ? { body: JSON.stringify(options.body) } : {}) });
  const data = await response.json().catch(() => null);
  if (!data) throw new Error('The tournament service is unavailable. Try again shortly.');
  if (!response.ok) {
    const error = new Error(data.error || `Tournament service returned ${response.status}.`);
    error.status = response.status;
    throw error;
  }
  return data;
}

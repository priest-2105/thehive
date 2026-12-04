import React, { useState } from 'react';
import { Icon, MatchRow, RulesSummary } from './match-ui.jsx';
import { isFinal, teamById, teams, validDraw } from './tournament.js';

function AdminDraw({ results, standings, onSave }) {
  const [selected, setSelected] = useState(results._semiDraw || ['', '', '', '']);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const eligible = standings.filter(row => row.rank <= standings[3].rank);
  const valid = validDraw(selected, standings);
  function choose(index, id) {
    const next = [...selected];
    const previousPosition = id ? selected.indexOf(id) : -1;
    if (previousPosition >= 0) next[previousPosition] = selected[index];
    next[index] = id;
    const remaining = eligible.filter(row => !next.includes(row.id));
    if (id && eligible.length === 4 && next.filter(Boolean).length === 2 && !next[2] && !next[3]) {
      next.splice(2, 2, ...remaining.map(row => row.id));
    } else if (id && next.filter(Boolean).length === 3 && remaining.length === 1) {
      next[next.indexOf('')] = remaining[0].id;
    }
    setSelected(next);
    setError('');
  }
  async function submit(event) {
    event.preventDefault();
    if (!valid) return;
    if ((results.s1 || results.s2) && !window.confirm('Changing pairings may clear dependent knockout results. Continue?')) return;
    setBusy(true); setError('');
    try { await onSave(selected); } catch (cause) { setError(cause.message); } finally { setBusy(false); }
  }
  return <form className="admin-draw" onSubmit={submit}><h2>Semi-final pairings</h2>
    <p>{eligible.length > 4 ? 'Teams are tied at the cutoff. Include every team above the tie, then select the remaining qualifiers confirmed by the organiser.' : 'Choose the first pairing. The remaining two qualifiers form the second pairing.'}</p>
    {[0, 2].map((slot, index) => <fieldset className="pair-selects" key={slot}><legend>Semi-final {index + 1}</legend>
      {[slot, slot + 1].map((position, side) => <select key={position} aria-label={`Semi-final ${index + 1} team ${side + 1}`} value={selected[position]} onChange={event => choose(position, event.target.value)}>
        <option value="">Choose team</option>{eligible.map(row => <option value={row.id} key={row.id}>{teamById[row.id].short} ({row.points} pts)</option>)}
      </select>)}
    </fieldset>)}
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="primary-button" disabled={busy || !valid || selected.join() === results._semiDraw?.join()}>{busy ? 'Saving…' : results._semiDraw ? 'Update pairings' : 'Confirm pairings'}</button>
  </form>;
}

export function Deductions({ results, onSave }) {
  const [teamId, setTeamId] = useState(teams[0].id);
  const [points, setPoints] = useState(String(results._deductions?.[teamId] || 0));
  const [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    if (results._semiDraw && !window.confirm('Changing points may affect qualification and clear knockout results. Continue?')) return;
    setBusy(true); setMessage('');
    try { await onSave({ teamId, points: Number(points) }); setMessage('Deduction saved.'); }
    catch (error) { setMessage(error.message); } finally { setBusy(false); }
  }
  return <details className="rules-summary"><summary>Point deductions <Icon name="chevron" size={18} /></summary>
    <form className="deduction-form" onSubmit={submit}>
      <label>Team<select value={teamId} onChange={event => { setTeamId(event.target.value); setPoints(String(results._deductions?.[event.target.value] || 0)); setMessage(''); }}>
        {teams.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label>
      <label>Total points deducted<input required type="number" inputMode="numeric" min="0" max="99" value={points} onChange={event => { setPoints(event.target.value); setMessage(''); }} /></label>
      <button className="secondary-button" disabled={busy || Number(points) === (results._deductions?.[teamId] || 0)}>Save deduction</button>
      {message && <p role="status">{message}</p>}
    </form>
  </details>;
}

export function AdminQueue({ tournament, onRecord, onSaveDraw }) {
  const { matches, results, standings, leagueComplete } = tournament;
  const ready = matches.filter(match => match.home && match.away && !isFinal(results[match.id]))
    .sort((a, b) => Number(results[b.id]?.status === 'live') - Number(results[a.id]?.status === 'live'));
  const allDone = matches.every(match => isFinal(results[match.id]));
  return <div className="screen-content"><div className="screen-title"><h1>Match queue</h1><p>{allDone ? 'All matches complete' : `${ready.length} matches ready for scoring`}</p></div>
    {ready.length > 0 && <div className="row-stack">{ready.map(match => <MatchRow key={match.id} match={match} results={results}
      action={<button type="button" className="record-button" onClick={() => onRecord(match)}>{match.round === 'final' ? 'Record final outcome' : results[match.id] ? 'Update score' : 'Start scoring'} <Icon name="chevron" size={18} /></button>} />)}</div>}
    {leagueComplete && <AdminDraw key={JSON.stringify([results._semiDraw, standings.map(row => [row.id, row.rank])])} results={results} standings={standings} onSave={onSaveDraw} />}
    {!leagueComplete && <p className="admin-waiting"><Icon name="lock" size={18} /> Semi-final pairings open when all seven league scores are final.</p>}
    <RulesSummary finalResult={results.f1} />
  </div>;
}

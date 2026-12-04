import React from 'react';
import { isFinal, isSharedTitle, roundNames, teamById, winnerOf } from './tournament.js';

export function Icon({ name, size = 22 }) {
  const paths = {
    fixtures: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 10h18" /><path d="m9 15 2 2 4-4" /></>,
    standings: <><path d="M4 20h16M6 17v-6h3v6m2 0V4h3v13m2 0V8h3v9" /></>,
    search: <><circle cx="10" cy="10" r="6" /><path d="m15 15 5 5" /></>,
    teams: <><circle cx="9" cy="8" r="3" /><path d="M3.5 20v-2a5.5 5.5 0 0 1 11 0v2H3.5Z" /><path d="M16 5.2a3 3 0 0 1 0 5.6M17.5 14a4.5 4.5 0 0 1 3 4.2V20h-3" /></>,
    matches: <><path d="M4 4h16v16H4zM4 12h16M12 4v16" /><circle cx="12" cy="12" r="2.5" /></>,
    bracket: <><path d="M4 4h6v5H4zM4 15h6v5H4zM14 9.5h6v5h-6zM10 6.5h2v5.5h2M10 17.5h2V12" /></>,
    back: <path d="m15 18-6-6 6-6" />,
    chevron: <path d="m9 18 6-6-6-6" />,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    close: <path d="M5 5 19 19M19 5 5 19" />,
    logout: <><path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5" /><path d="M14 16l4-4-4-4M18 12H8" /></>,
    timer: <><circle cx="12" cy="13" r="8" /><path d="M12 9v5l3 2M9 2h6M12 2v3" /></>,
    celebrate: <><path d="m12 2 1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8L12 2Z" /><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16ZM4 16l.5 1.5L6 18l-1.5.5L4 20l-.5-1.5L2 18l1.5-.5L4 16Z" /></>
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

const crests = import.meta.glob('./assets/*.png', { eager: true, import: 'default' });

export function TeamMark({ team, large = false }) {
  const crest = crests[`./assets/${team.id}.png`];
  return <span aria-hidden="true" className={`club-mark ${large ? 'large' : ''} ${crest ? '' : 'coin-mark'}`}>
    {crest ? <img src={crest} alt="" /> : <b>C</b>}
  </span>;
}

export function matchLabel(match) {
  return match.round === 'final' ? 'Final' : `${roundNames[match.round]} ${match.number}`;
}

export function placeholder(match, side) {
  return match.round === 'final' ? `Winner of SF ${side === 'home' ? 1 : 2}` : 'Qualifier TBD';
}

export function penaltyLabel(result) {
  return Number.isInteger(result?.penaltyHome) && Number.isInteger(result?.penaltyAway)
    ? `Pens ${result.penaltyHome}–${result.penaltyAway}` : 'Pens';
}

export function MatchRow({ match, results, action }) {
  const result = results[match.id];
  const winner = winnerOf(match, results);
  const shared = isSharedTitle(result);
  const state = shared ? 'Joint champions' : isFinal(result) ? 'Full time' : result ? 'Live' : match.home && match.away ? 'Upcoming' : 'To be decided';
  return <article className="match-row">
    <div className="match-row-top"><span>{matchLabel(match)}</span><span className={`match-state ${result?.status === 'live' ? 'is-live' : ''}`}>{state}</span></div>
    <div className="match-row-main">
      {['home', 'score', 'away'].map(side => {
        if (side === 'score') return <div key={side} className="match-result">
          {shared ? <small>Prize shared</small> : result ? <><strong>{result.home} – {result.away}</strong>{isFinal(result) && winner && result.home === result.away && <small>{penaltyLabel(result)}</small>}</> : <span>vs</span>}
        </div>;
        const team = teamById[match[side]];
        return <div key={side} className={`match-side ${side} ${winner && winner === match[side] ? 'is-winner' : ''}`}>
          {team && <TeamMark team={team} />}<span>{team?.short || placeholder(match, side)}</span>
        </div>;
      })}
    </div>
    {action && <div className="match-row-action">{action}</div>}
  </article>;
}

export function RulesSummary({ finalResult }) {
  return <details className="rules-summary"><summary>Competition rules & prizes <Icon name="chevron" size={18} /></summary>
    <div className="rules-body">
      <p><strong>Format.</strong> Seven teams share one table. Each plays two league matches. The top four qualify for the semi-finals, and the winners meet in the final.</p>
      <p><strong>Match time.</strong> Two seven-minute halves. The opening match kicks off at 5:00 PM on Friday, 4 December.</p>
      <p><strong>Discipline.</strong> A yellow card carries a ₦1,000 fine and a red card ₦1,500. Unpaid fines or violent conduct can cost a team points.</p>
      <p><strong>Prizes.</strong> {isSharedTitle(finalResult) ? 'The joint champions shared the first- and second-place prize pool. The best-player prize is ₦10,000.' : 'Winners receive ₦80,000, runners-up ₦50,000, and best player ₦10,000.'}</p>
    </div>
  </details>;
}

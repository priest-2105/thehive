import React, { useState } from 'react';
import { Icon, MatchRow, RulesSummary, TeamMark, matchLabel, penaltyLabel, placeholder } from './match-ui.jsx';
import { isFinal, isSharedTitle, teamById, teams, winnerOf } from './tournament.js';

const publicTabs = ['fixtures', 'standings', 'teams', 'matches', 'bracket'];

export function readPublicRoute() {
  const [tab, id] = window.location.hash.slice(1).split('/');
  return {
    tab: publicTabs.includes(tab) ? tab : 'fixtures',
    team: tab === 'teams' ? teams.find(team => team.id === id) : null
  };
}

function TeamPicker({ selected, onChange }) {
  return <label className="team-picker"><span>Filter by team</span>
    <select value={selected} onChange={event => onChange(event.target.value)} aria-label="Filter fixtures by team">
      <option value="">All teams</option>
      {teams.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}
    </select>
  </label>;
}

function FeaturedMatch({ match, results }) {
  const live = results[match.id]?.status === 'live';
  return <section className="featured-match" aria-label={live ? 'Live match' : 'Next match'}>
    <div className="featured-head"><span className="featured-status">{live ? 'Live now' : 'Up next'}</span><span>{matchLabel(match)}</span></div>
    <div className="featured-teams">
      {[match.home, 'score', match.away].map(id => id === 'score'
        ? <strong key={id} className="featured-score">{live ? `${results[match.id].home} – ${results[match.id].away}` : 'VS'}</strong>
        : <a key={id} href={`#teams/${id}`}><TeamMark team={teamById[id]} large /><strong>{teamById[id].name}</strong></a>)}
    </div>
    <div className="featured-foot"><Icon name="timer" size={15} /> 7 minutes per half</div>
  </section>;
}

export function FixturesScreen({ matches, results }) {
  const [teamId, setTeamId] = useState('');
  const ready = matches.filter(match => match.home && match.away && !isFinal(results[match.id]));
  const next = ready.find(match => results[match.id]?.status === 'live') || ready[0];
  const visible = matches.filter(match => !teamId || [match.home, match.away].includes(teamId));
  return <div className="screen-content fixture-layout">
    <div className="fixture-intro"><div className="screen-title"><h1>Fixtures</h1><p>Friday, 4 December 2026 · Kickoff 5:00 PM</p></div>
      {next && <FeaturedMatch match={next} results={results} />}
      {isSharedTitle(results.f1) && <ChampionCard final={matches.find(match => match.id === 'f1')} results={results} />}
      <RulesSummary finalResult={results.f1} />
    </div>
    <section className="schedule"><div className="schedule-heading"><h2>Match schedule</h2><TeamPicker selected={teamId} onChange={setTeamId} /></div>
      {['league', 'semi', 'final'].map(round => {
        const group = visible.filter(match => match.round === round);
        if (!group.length) return null;
        return <section className="fixture-group" key={round}><div className="round-heading">
          <h3>{{ league: 'League stage', semi: 'Semi-finals', final: 'Final' }[round]}</h3><span>{group.length} {group.length === 1 ? 'match' : 'matches'}</span>
        </div><div className="row-stack">{group.map(match => <MatchRow key={match.id} match={match} results={results} />)}</div></section>;
      })}
    </section>
  </div>;
}

export function StandingsScreen({ standings, matches, results, admin = false, children }) {
  const TeamLabel = admin ? 'span' : 'a';
  const played = matches.filter(match => match.round === 'league' && isFinal(results[match.id])).length;
  const cutoff = standings[3].rank;
  const clearCutoff = standings.filter(row => row.rank <= cutoff).length === 4;
  return <div className="screen-content"><div className="screen-title"><h1>Standings</h1><p>{played} of 7 league matches complete · Top four advance</p></div>
    <div className="table-card"><table className="standings-table">
      <caption className="visually-hidden">League standings after completed matches</caption>
      <thead><tr><th scope="col" aria-label="Position">#</th><th scope="col">Team</th><th scope="col" aria-label="Played">P</th><th scope="col" aria-label="Goals for and against">GF–GA</th><th scope="col" aria-label="Goal difference">GD</th><th scope="col" aria-label="Points">Pts</th></tr></thead>
      <tbody>{standings.map(row => {
        const team = teamById[row.id];
        const qualified = results._semiDraw ? results._semiDraw.includes(row.id) : played === 7 && (row.rank < cutoff || (clearCutoff && row.rank === cutoff));
        return <tr key={row.id} className={qualified ? 'qualified' : ''}>
          <td>{played || row.deducted ? row.rank : '–'}</td>
          <th scope="row">
            <TeamLabel className="standings-team" href={admin ? undefined : `#teams/${team.id}`}>
              <TeamMark team={team} />
              <span>{team.short}{qualified && <small>Qualified</small>}</span>
            </TeamLabel>
          </th>
          <td>{row.played}</td><td>{row.scored}–{row.conceded}</td><td>{row.difference > 0 ? '+' : ''}{row.difference}</td><td><strong>{row.points}</strong></td>
        </tr>;
      })}</tbody>
    </table></div>
    <p className="table-note">Win 3 pts · Draw 1 pt · Loss 0 pts. Teams level on points are ranked by goal difference, then goals scored.</p>
    {standings.filter(row => row.deducted).map(row => <p className="table-note" key={row.id}>{teamById[row.id].name} · {row.deducted} {row.deducted === 1 ? 'point' : 'points'} deducted.</p>)}
    {played === 7 && !clearCutoff && !results._semiDraw && <p className="notice">Teams are level for the last qualifying place. The organiser will confirm the semi-finalists.</p>}
    {children}
  </div>;
}

const searchKey = value => value.toLocaleLowerCase().replace(/\s+/g, '');

export function TeamsScreen({ query, setQuery }) {
  const key = searchKey(query);
  const filtered = teams.filter(team => [team.name, ...team.players].some(name => searchKey(name).includes(key)));
  return <div className="screen-content"><div className="screen-title"><h1>Teams</h1><p>{teams.length} squads · {teams.reduce((count, team) => count + team.players.length, 0)} players</p></div>
    <label className="squad-search"><Icon name="search" size={20} /><input type="search" aria-label="Find a team or player" placeholder="Find a team or player" value={query} onChange={event => setQuery(event.target.value)} /></label>
    <div className="team-list">{filtered.map(team => {
      const found = key && team.players.filter(name => searchKey(name).includes(key));
      return <a className="team-list-item" key={team.id} href={`#teams/${team.id}`}><TeamMark team={team} large />
        <span className="team-list-copy"><strong>{team.name}</strong><small>{found?.length ? found.join(', ') : `Captain ${team.captain} · ${team.players.length} players`}</small></span><Icon name="chevron" size={18} />
      </a>;
    })}</div>
    {!filtered.length && <div className="empty-state"><h2>No teams found</h2><button className="text-button" onClick={() => setQuery('')}>Clear search</button></div>}
  </div>;
}

function teamStatus(teamId, fixtures, results, standings, leagueComplete) {
  const live = fixtures.find(match => results[match.id]?.status === 'live');
  if (live) return `Live · ${matchLabel(live)}`;
  const knockout = fixtures.filter(match => match.round !== 'league').at(-1);
  if (knockout) {
    if (isSharedTitle(results[knockout.id])) return 'Joint champions';
    const winner = winnerOf(knockout, results);
    if (!winner) return matchLabel(knockout);
    if (knockout.round === 'final') return winner === teamId ? 'Champions' : 'Runners-up';
    return winner === teamId ? 'Through to the final' : 'Out in the semi-finals';
  }
  if (!leagueComplete) return 'League record';
  const rank = standings.find(row => row.id === teamId).rank;
  if (results._semiDraw || rank > standings[3].rank) return 'Out after the league stage';
  return 'Awaiting semi-final pairings';
}

export function TeamDetail({ team, matches, results, standings, leagueComplete }) {
  const fixtures = matches.filter(match => [match.home, match.away].includes(team.id));
  const row = standings.find(item => item.id === team.id);
  return <div className="screen-content team-page"><a className="back-button" href="#teams"><Icon name="back" size={18} /> All teams</a>
    <div className="profile-head" style={{ '--team-color': team.color }}><TeamMark team={team} large /><div><h1>{team.name}</h1><p>Captain {team.captain}</p></div></div>
    <a className="team-standing" href="#standings"><span>{teamStatus(team.id, fixtures, results, standings, leagueComplete)}</span>
      <strong>{row.points} pts · {row.played} played <Icon name="chevron" size={16} /></strong></a>
    <div className="detail-section-title"><h2>Squad</h2><span>{team.players.length} players</span></div>
    <ul className="squad-roster">{team.players.map(player => <li key={player}>{player}{player === team.captain && <small>Captain</small>}</li>)}</ul>
    <div className="detail-section-title"><h2>Team fixtures</h2></div>
    <div className="row-stack">{fixtures.map(match => <MatchRow key={match.id} match={match} results={results} />)}</div>
  </div>;
}

export function MatchesScreen({ matches, results }) {
  const live = matches.filter(match => results[match.id]?.status === 'live');
  const completed = matches.filter(match => isFinal(results[match.id])).reverse();
  return <div className="screen-content"><div className="screen-title"><h1>Matches</h1><p>{completed.length} of {matches.length} matches complete</p></div>
    {[[live, 'Live now'], [completed, 'Results']].map(([group, label]) => group.length > 0 && <section key={label} className="fixture-group"><h2>{label}</h2><div className="row-stack">{group.map(match => <MatchRow key={match.id} match={match} results={results} />)}</div></section>)}
    {!live.length && !completed.length && <div className="empty-state"><div className="empty-icon"><Icon name="matches" size={32} /></div><h2>No scores yet</h2><p>Live scores appear here once scoring starts.</p><a className="text-button" href="#fixtures">View fixtures</a></div>}
  </div>;
}

function BracketCard({ match, results }) {
  const result = results[match.id], winner = winnerOf(match, results);
  const shared = isSharedTitle(result);
  return <div className="bracket-card"><div className="bracket-card-label">{matchLabel(match)}{result && (shared ? ' · Title shared' : isFinal(result) ? ' · Full time' : ' · Live')}</div>
    {['home', 'away'].map(side => <div className={`bracket-team ${winner && winner === match[side] ? 'is-winner' : ''}`} key={side}>
      <span>{teamById[match[side]]?.short || placeholder(match, side)}</span>{!shared && <strong>{result ? result[side] : '–'}</strong>}
    </div>)}
    {!shared && isFinal(result) && result.home === result.away && <small className="bracket-penalties">{penaltyLabel(result)}</small>}
  </div>;
}

function ChampionCard({ final, results }) {
  if (isSharedTitle(results.f1)) return <div className="champion-card">
    <span>Joint champions</span><strong>{teamById[final.home].name} &amp; {teamById[final.away].name}</strong><small>Prize shared</small>
  </div>;
  const champion = winnerOf(final, results);
  return <div className="champion-card"><span>Champion</span><strong>{champion ? teamById[champion].name : 'To be decided'}</strong></div>;
}

export function BracketScreen({ matches, results, admin = false }) {
  const final = matches.find(match => match.round === 'final');
  return <div className="screen-content"><div className="screen-title"><h1>Bracket</h1><p>The top four league teams meet in the semi-finals.</p></div>
    {!results._semiDraw && <div className="bracket-status">Semi-final pairings await confirmation.{!admin && <a className="text-button" href="#standings">View standings <Icon name="chevron" size={15} /></a>}</div>}
    <div className="bracket-flow"><div className="bracket-pair">{matches.filter(match => match.round === 'semi').map(match => <BracketCard key={match.id} match={match} results={results} />)}</div>
      <div className="branch-connector" aria-hidden="true"><span /></div>
      <section className="bracket-final"><BracketCard match={final} results={results} /></section>
      <ChampionCard final={final} results={results} />
    </div>
  </div>;
}

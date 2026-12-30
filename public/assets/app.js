(function () {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const labels = { draft: 'In Vorbereitung', running: 'Turnier läuft', paused: 'Turnier pausiert', completed: 'Turnier beendet' };
  const query = new URLSearchParams(location.search);
  let selected = /^\d+$/.test(query.get('turnier') || '') ? Number(query.get('turnier')) : null;
  let view = ['live', 'schedule', 'table', 'admin', 'archive', 'archive-detail', 'tv'].includes(query.get('ansicht')) ? query.get('ansicht') : 'live';
  let data = { archives: [], bracket: [], placements: [], tournaments: [], tournament: null, teams: [], matches: [], rounds: [], standings: [] };
  let auth = { user: null, csrf: '', setupRequired: false };
  let authMode = 'login';
  let etag = '', loading = false, busy = false, ready = false, timer, toastTimer;
  let editor = null, draft = null, manager = null;
  let scoreSaveTimer, savedScore = '';
  let scoreIndex = 0, colorEditor = null;
  let tvFitFrame, tvOwnFullscreen = false, tvOwnOrientation = false;
  const teamColors = { green: 'Grün', pink: 'Pink', yellow: 'Gelb', blue: 'Blau' };
  const main = $('#main'), scoreDialog = $('#score-dialog'), manageDialog = $('#manage-dialog');
  const t = () => data.tournament;
  const isKO = () => t()?.mode === 'knockout';
  const regularCount = () => t()?.ends_per_match ?? 3;
  const concealed = () => Boolean(t()?.scores_hidden && !(view === 'admin' && auth.user && data.adminView));
  const stateAction = () => view === 'admin' && auth.user ? 'admin_state' : 'state';
  const roundLabel = number => data.rounds.find(round => round.number === number)?.label || `Turnierrunde ${number}`;
  const winner = (ends, count = regularCount()) => {
    const base = totals(ends.slice(0, count));
    if (base[0] !== base[1]) return base[0] > base[1] ? 0 : 1;
    const decision = ends.slice(count).find(end => validEnd(end) && end[0] !== end[1]);
    return decision ? (decision[0] > decision[1] ? 0 : 1) : null;
  };
  const name = id => escape(data.teams.find(team => team.id === id)?.name || 'Team');
  const currentMatches = () => data.matches.filter(match => match.round === t()?.current_round);
  const allDone = () => currentMatches().length > 0 && currentMatches().every(match => match.status === 'completed');
  const validEnd = end => Array.isArray(end) && end.length === 2 && end.every(v => Number.isInteger(v) && [0, 3, 5, 6].includes(v)) && (end[0] === 0 || end[1] === 0);
  const totals = ends => ends.reduce((sum, end) => validEnd(end) ? [sum[0] + end[0], sum[1] + end[1]] : sum, [0, 0]);
  const button = (action, title, primary = false, disabled = false) => `<button class="button ${primary ? 'button-yellow' : 'button-outline'}" data-action="${action}" ${disabled ? 'disabled' : ''}>${title}</button>`;

  async function request(action, body, tag = '') {
    const url = new URL('api/index.php', location.href);
    url.searchParams.set('action', action);
    if (['state', 'admin_state'].includes(action) && selected) url.searchParams.set('id', String(selected));
    const response = await fetch(url, { method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', cache: 'no-store', headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json', 'X-CSRF-Token': auth.csrf }),
      ...(tag ? { 'If-None-Match': tag } : {})
    }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(15000) });
    if (response.status === 304) return { unchanged: true };
    let result;
    try { result = await response.json(); } catch { throw new Error('Der Server hat keine gültige Antwort geliefert. Bitte den Stand erneut laden.'); }
    if (!response.ok) { const error = new Error(result.error || 'Die Anfrage ist fehlgeschlagen.'); error.status = response.status; error.details = result; throw error; }
    return { value: result, etag: response.headers.get('ETag') || '' };
  }
  function connection(ok) {
    const element = $('#connection-status');
    element.classList.toggle('offline', !ok);
    element.textContent = ok ? '' : 'Verbindung unterbrochen · erneuter Versuch folgt';
    element.hidden = ok;
    const tvStatus = $('#tv-connection');
    if (tvStatus) tvStatus.hidden = ok;
  }
  async function load(force = false) {
    if (loading) {
      if (!force) return;
      await new Promise(resolve => { const check = () => loading ? setTimeout(check, 25) : resolve(); check(); });
      return load(true);
    }
    loading = true;
    let requestedSelection = selected;
    const requestedAction = stateAction();
    try {
      let result;
      try { result = await request(stateAction(), undefined, force ? '' : etag); }
      catch (error) {
        if (error.status !== 404 || !selected) throw error;
        selected = null; etag = '';
        requestedSelection = null;
        result = await request(stateAction());
        notify('Das gewählte Turnier ist nicht mehr verfügbar.');
      }
      if (requestedSelection !== selected || requestedAction !== stateAction()) return;
      if (!result.unchanged) {
        data = result.value; etag = result.etag;
        selected = t()?.id ?? null;
        ready = true; render();
      }
      connection(true);
      $('#page-error').hidden = true;
    } catch (error) {
      connection(false);
      if (!ready) {
        $('#page-error').textContent = message(error);
        $('#page-error').hidden = false;
        if (view === 'tv') render();
        else main.innerHTML = '<div class="empty-state">Der Turnierstand konnte noch nicht geladen werden. Die Anwendung versucht es automatisch erneut.</div>';
      }
    } finally { loading = false; }
  }
  function message(error) {
    return error.name === 'TimeoutError' || error instanceof TypeError ? 'Die Verbindung ist unterbrochen. Bitte den aktuellen Stand prüfen, bevor eine Aktion erneut gesendet wird.' : error.message;
  }
  function notify(text) {
    clearTimeout(toastTimer); $('#toast').textContent = text; $('#toast').hidden = false;
    toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 6000);
  }
  async function mutation(action, payload) {
    if (busy) throw new Error('Eine Aktion wird bereits gespeichert.');
    busy = true;
    document.body.setAttribute('aria-busy', 'true');
    const buttons = Array.from(document.querySelectorAll('button')).map(element => [element, element.disabled]);
    buttons.forEach(([element]) => { element.disabled = true; });
    try {
      const result = await request(action, payload);
      if (['login', 'setup', 'register', 'logout'].includes(action)) auth = result.value;
      else if (action === 'create') selected = result.value.id;
      else if (action === 'delete') selected = null;
      etag = '';
      await load(true);
      return result.value;
    } catch (error) {
      if (error.status === 401) {
        try { auth = (await request('session')).value; } catch { auth.user = null; }
        $('#logout-button').hidden = !auth.user;
      }
      throw error;
    } finally {
      buttons.forEach(([element, disabled]) => { if (element.isConnected) element.disabled = disabled; });
      busy = false; document.body.removeAttribute('aria-busy');
    }
  }

  const grouped = () => t()?.mode === 'groups';
  const roundCount = () => data.group?.totalRounds ?? data.rounds.length;
  const phase = () => !grouped() ? '' : (data.group?.started || data.rounds.some(r=>r.stage===1)) ? 'Endrunde' : 'Gruppenphase';
  const modeName = mode => ({groups:'Gruppenphase mit Endrunde', knockout:'K.-o. mit Spiel um Platz 3', round_robin:'Jeder gegen jeden'})[mode];
  const gameLabel = m => m.label ? ` · ${escape(m.label)}` : '';
  const decisionText = m => m.shootout ? `Stechen für ${name(m.shootout)}` : '';
  const sourceName = key => ['W','L'].includes(key[0]) ? `${key[0] === 'W' ? 'Sieger' : 'Verlierer'} Halbfinale ${key[1]}` : key.replace(/^R/, 'Rang ');
  function groupTables(tv = false) {
    const g = data.group;
    if (!g) return tv ? '' : '<p class="round-note">Die Gruppen werden mit dem Spielplan ausgelost.</p>';
    const n = data.teams.length;
    const qualified = new Set(n === 12 && g.ready ? g.ranking.slice(0,4).map(r=>r.id) : []);
    const block = (title, rows) => `<section class="${tv ? '' : 'panel group-panel'}"><div class="${tv ? '' : 'panel-heading'}"><h3>${title}</h3></div><div class="${tv ? '' : 'table-scroll'}"><table class="${tv ? 'tv-table' : ''}"><thead><tr><th>Pl.</th><th>Team</th><th>Sp.</th><th>Siege</th><th>Punkte</th></tr></thead><tbody>${rows.map(r=>{
      const mark = n===10 ? r.rank===1 : n===8 ? r.rank<=2 : qualified.has(r.id) || (!r.group && r.rank===1);
      const open = r.tied && g.complete;
      const note = open ? 'Gleichstand' : mark && !r.tied ? (n===10 ? 'Finale' : 'HF') : '';
      return `<tr class="${mark && !r.tied ? 'qualifies' : ''}"><td>${r.rank}</td><td>${r.group ? `<b>${r.group}${r.groupRank}</b> · ` : ''}${escape(r.name)}${note ? ` <small class="${open ? 'tie-mark' : 'qual-mark'}">${note}</small>` : ''}${r.manual ? ' <small>entschieden</small>' : ''}</td><td>${r.played}</td><td class="wins">${r.wins}</td><td>${r.points}</td></tr>`;
    }).join('')}</tbody></table></div></section>`;
    const podium = data.placements.length ? `<section id="final-table" class="${tv ? '' : 'panel'}"><div class="${tv ? '' : 'panel-heading'}"><h3>Abschlusstabelle</h3></div><ol class="${tv ? 'tv-placements' : 'podium-list group-podium'}">${data.placements.map(r=>`<li><span class="rank">${r.rank}</span><strong>${escape(r.name)}</strong></li>`).join('')}</ol></section>` : '';
    const tables = Object.entries(g.tables).map(([k,rows])=>block(`Gruppe ${k}`,rows)).join('');
    const ranking = g.ranking.length ? block('Vorrundenrangliste',g.ranking) : '';
    if (tv) return `<section class="tv-ranking">${podium || (g.started && ranking) || tables}</section>`;
    const hint = n===10 ? 'Gleiche Gruppenplätze spielen gegeneinander. Die Ersten spielen im Finale.' : n===8 ? 'Platz 1 und 2 jeder Gruppe erreichen das Halbfinale (HF).' : 'Die Gruppensieger und der beste Zweite erreichen das Halbfinale (HF).';
    return `<div class="group-overview"><nav class="group-links"><a href="#group-tables">Gruppenphase</a><a href="#final-games">Endrunde</a>${podium ? '<a href="#final-table">Abschlusstabelle</a>' : ''}</nav>${podium}<div id="group-tables">${heading(g.ready ? 'Gruppenphase · Endstand' : 'Gruppenphase · vorläufig',hint)}<div class="group-grid">${tables}</div></div>${ranking}${finalGames()}</div>`;
  }
  function finalGames() {
    const g = data.group;
    const slots = Object.values(g.slots);
    function game(s) {
      const match = data.matches.find(m=>m.slot===s.key);
      const score = match && match.status!=='planned' ? totals(match.ends) : null;
      return `<article class="bracket-game ${s.key==='P1'?'gold-game':''}"><div class="bracket-game-heading"><strong>${s.label}</strong><small>Runde ${s.round} · Bahn ${s.lane}</small></div>${(match && s.pair[0]!==match.a ? [1,0] : [0,1]).map(i=>{
        const src=s.sources[i];
        const id=s.pair[i];
        return `<div class="bracket-team ${id && s.winner===id?'bracket-winner':''}"><span>${id ? `<small>${sourceName(src)} · </small>${name(id)}` : sourceName(src)}</span>${score ? `<strong>${score[match.a===id?0:1]}</strong>` : ''}</div>`;
      }).join('')}${match?.shootout ? `<p class="round-note">${decisionText(match)}</p>` : ''}</article>`;
    }
    const grid = rows => `<div class="group-grid">${rows.map(game).join('')}</div>`;
    const semis = slots.filter(s=>s.key.startsWith('H'));
    return `<section id="final-games">${heading(g.started?'Endrunde':'Endrunde · Vorschau')}${semis.length ? `<div class="group-tree">${grid(semis)}${grid([g.slots.P1,g.slots.P3])}</div><h3>Weitere Platzierungsspiele</h3>${grid(slots.filter(s=>Number(s.key.slice(1))>=5))}` : grid(slots)}</section>`;
  }
  function review(title, items, confirmLabel) {
    const dialog = $('#review-dialog');
    $('#review-title').textContent = title;
    $('#review-list').innerHTML = items.map(text=>`<li>${escape(text)}</li>`).join('');
    $('#review-confirm').textContent = confirmLabel;
    return new Promise(resolve=>{
      dialog.returnValue = '';
      dialog.onclose = ()=>resolve(dialog.returnValue === 'yes');
      dialog.showModal();
    });
  }
  function chooseOrder(ties) {
    const dialog = $('#order-dialog');
    const form = dialog.querySelector('form');
    $('#order-fields').innerHTML = ties.map((tie,i)=>`<fieldset><legend>${tie.scope==='R'?'Vorrundenrangliste':'Gruppe '+tie.scope}</legend>${tie.ids.map((_,j)=>`<label class="form-field">Platz ${tie.rank+j}<select required name="tie${i}"><option value="">Team wählen</option>${tie.ids.map(id=>`<option value="${id}">${name(id)}</option>`).join('')}</select></label>`).join('')}</fieldset>`).join('');
    $('#order-error').textContent='';
    return new Promise(resolve=>{
      dialog.onclose=()=>resolve(null);
      form.onsubmit=event=>{
        event.preventDefault();
        const fields=new FormData(form), orders={};
        for (const [i,tie] of ties.entries()) {
          const ids=fields.getAll(`tie${i}`).map(Number);
          if (new Set(ids).size!==tie.ids.length) { $('#order-error').textContent='Bitte jedes Team genau einmal auswählen.'; return; }
          orders[tie.key]=ids;
        }
        resolve(orders);
        dialog.close();
      };
      dialog.showModal();
    });
  }
  async function submitResult(payload) {
    while (true) {
      try { return await mutation('score', payload); }
      catch (error) {
        const {affected,confirmation,ties} = error.details || {};
        if (affected) {
          if (!await review(error.message,affected,'Korrigieren und Spiele zurücksetzen')) throw new Error('Korrektur abgebrochen. Die Ergebnisse bleiben erhalten.');
          payload.confirmChanges=confirmation;
        } else if (ties) {
          const orders=await chooseOrder(ties);
          if (!orders) throw new Error('Korrektur abgebrochen. Die Ergebnisse bleiben erhalten.');
          payload.orders={...payload.orders,...orders};
        } else throw error;
      }
    }
  }

  function badge(match) {
    const type = match.status === 'completed' ? 'done' : match.status === 'live' ? 'live' : 'planned';
    const text = match.status === 'completed' ? 'Beendet' : match.status === 'live' ? (t()?.status === 'paused' ? 'Pausiert' : 'Läuft gerade') : 'Geplant';
    return `<span class="badge badge-${type}">${text}</span>`;
  }
  function card(match, editable = false) {
    const hidden = concealed(), ends = match.ends || [];
    const score = totals(ends);
    const avatar = id => escape((data.teams.find(team => team.id === id)?.name || '').split(' ').map(word => word[0] || '').join('').slice(0, 2).toLocaleUpperCase('de'));
    const teamCircle = (side, id) => {
      const color = match.colors?.[side], colorClass = Object.hasOwn(teamColors, color) ? ` team-color-${color}` : '';
      const canChoose = editable && match.round === t()?.current_round && ['running', 'paused'].includes(t()?.status);
      return canChoose ? `<button type="button" class="team-avatar color-trigger${colorClass}" data-color-match="${match.id}" data-color-side="${side}" aria-label="Farbe für ${name(id)} wählen: ${teamColors[color] || 'Keine Farbe'}" title="Teamfarbe wählen">${avatar(id)}<svg class="color-edit-icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor"/><circle cx="5" cy="5" r="1" fill="white"/><circle cx="10" cy="5" r="1" fill="white"/><circle cx="5" cy="10" r="1" fill="white"/></svg></button>` : `<span class="team-avatar${colorClass}" aria-label="${teamColors[color] || 'Keine Teamfarbe'}">${avatar(id)}</span>`;
    };
    return `<article class="match-card" aria-label="Bahn ${match.lane}: ${name(match.a)} gegen ${name(match.b)}"><div class="card-top"><span class="lane-label"><span class="lane-icon" aria-hidden="true">${match.lane}</span>Bahn ${match.lane}${gameLabel(match)}</span>${badge(match)}</div><div class="scoreboard"><div class="team">${teamCircle(0, match.a)}<div class="team-name">${name(match.a)}</div></div>${hidden ? '<span class="matchup-versus">GEGEN</span>' : `<div class="score" aria-label="${score[0]} zu ${score[1]}">${score[0]}<em>:</em>${score[1]}</div>`}<div class="team">${teamCircle(1, match.b)}<div class="team-name">${name(match.b)}</div></div></div>${hidden ? '' : `<div class="ends-strip">${ends.map((end, index) => `<span class="end-chip">${index < regularCount() ? `D${index + 1}` : `E${index - regularCount() + 1}`}<strong>${validEnd(end) ? `${end[0]} : ${end[1]}` : '– : –'}</strong></span>`).join('')}</div>`}<div class="card-bottom"><span class="starting-team"><strong>${match.shootout ? decisionText(match) : match.status === 'completed' ? `${name(match.a)} hat begonnen` : match.startingTeam === null ? 'Alle Durchgänge erfasst' : `${name(match.startingTeam || match.a)} beginnt`}</strong></span>${editable && match.status !== 'planned' ? `<button class="button ${match.status === 'completed' ? 'button-outline' : 'button-yellow'} match-action" data-edit="${match.id}">${match.status === 'completed' ? 'Ergebnis korrigieren' : 'Ergebnis eintragen'}</button>` : ''}</div></article>`;
  }
  function heading(title, subtitle = '', actions = '') {
    return `<div class="section-heading"><div><h2>${title}</h2>${subtitle ? `<p>${subtitle}</p>` : ''}</div>${actions}</div>`;
  }
  function table(compact = false) {
    if (concealed()) return privacyNote();
    if (grouped()) return groupTables();
    if (isKO()) return `<section class="panel"><div class="panel-heading"><h3>Platzierungen</h3></div>${data.placements.length ? `<ol class="podium-list">${data.placements.map(row => `<li><span class="rank">${row.rank}</span><strong>${escape(row.name)}</strong></li>`).join('')}</ol>` : '<p class="round-note">Die Platzierungen stehen nach den Finalspielen fest.</p>'}</section>`;
    return `<section class="panel" aria-label="Aktuelle Turniertabelle">${compact ? '<div class="panel-heading"><h3>Tabelle</h3><button class="text-button" data-view="table">Alle Details</button></div>' : ''}<div class="table-scroll"><table><caption class="sr-only">Platzierung nach Siegen und Gesamtpunkten aus abgeschlossenen Begegnungen.</caption><thead><tr><th scope="col">Platz</th><th scope="col">Team</th><th scope="col">Spiele</th><th scope="col">Siege</th><th scope="col">Punkte</th></tr></thead><tbody>${data.standings.map(row => `<tr class="${row.rank === 1 && data.matches.some(m => m.status === 'completed') ? 'leader' : ''}"><td><span class="rank">${row.rank}</span></td><td>${escape(row.name)}</td><td>${row.played}</td><td class="wins">${row.wins}</td><td>${row.points}</td></tr>`).join('')}</tbody></table></div><p class="table-note">Siege entscheiden. Bei Gleichstand zählen die Gesamtpunkte.<br>Gleiche Siege und Punkte = geteilter Platz.</p></section>`;
  }
  function upcoming() {
    const next = t().status === 'draft' ? 1 : t().current_round + 1;
    const matches = data.matches.filter(m => m.round === next);
    const nextRound = data.rounds.find(round => round.number === next);
    return `<section class="panel"><div class="panel-heading"><h3>Als Nächstes</h3>${nextRound ? `<span class="section-tag">Runde ${next}</span>` : ''}</div>${matches.map(match => `<div class="next-game"><div>${match.label ? `<small>${escape(match.label)}</small><br>` : ''}<strong>${name(match.a)} <span class="versus">gegen</span><br>${name(match.b)}</strong></div><span class="lane-number" aria-label="Bahn ${match.lane}">B${match.lane}</span></div>`).join('')}${matches.length ? '' : `<p class="round-note">${grouped() && next<=roundCount() ? 'Die nächsten Paarungen stehen nach der Entscheidung fest.' : nextRound ? 'Paarungen folgen nach Abschluss der vorherigen K.-o.-Stufe.' : t().status === 'draft' ? 'Noch kein Spielplan vorhanden.' : 'Keine weiteren Begegnungen geplant.'}</p>`}</section>`;
  }
  function privacyNote() {
    return '<p class="privacy-note">Die Ergebnisse bleiben bis zur Veröffentlichung durch die Spielleitung verborgen.</p>';
  }
  function archive() {
    return (data.archives.length ? `<div class="archive-grid">${data.archives.map(entry => `<button class="archive-card" data-archive="${entry.id}"><span class="badge badge-done">Abgeschlossen</span><span class="archive-title">${escape(entry.name)}</span><span class="archive-meta">${escape(new Intl.DateTimeFormat('de-DE', { dateStyle: 'long' }).format(new Date(entry.event_date + 'T12:00:00')))} · ${entry.team_count} Teams</span><span class="archive-meta">${modeName(entry.mode)}</span><span class="archive-open">Turnier ansehen</span></button>`).join('')}</div>` : '<div class="empty-state">Noch keine abgeschlossenen Turniere.</div>');
  }
  function archiveDetail() {
    const back = '<div class="archive-detail-context"><button type="button" class="button button-outline" data-archive-back aria-label="Zurück zu allen abgeschlossenen Turnieren"><span aria-hidden="true">←</span>Zurück zur Übersicht</button></div>';
    const date = new Intl.DateTimeFormat('de-DE', { dateStyle: 'long' }).format(new Date(t().event_date + 'T12:00:00'));
    return back + `<p class="archive-detail-meta">${escape(date)} · ${modeName(t().mode)}</p>` +
      (concealed() ? privacyNote() : (isKO() || grouped() ? '' : heading('Abschlusstabelle')) + table() + `<section class="archive-detail-results">${heading(isKO() ? 'Turnierbaum und Ergebnisse' : 'Alle Begegnungen')}${schedule()}</section>`);
  }
  function bracket(editable = false) {
    if (concealed() || !data.bracket.length) return '';
    const total = Math.max(...data.bracket.map(node => node.stage));
    const label = stage => ['Finale', 'Halbfinale', 'Viertelfinale', 'Achtelfinale'][total - stage] || `K.-o.-Runde ${stage}`;
    return `<div class="bracket-scroll"><div class="bracket-grid">${Array.from({ length: total }, (_, index) => {
      const stage = index + 1;
      return `<section class="bracket-stage"><h3>${label(stage)}</h3>${data.bracket.filter(node => node.stage === stage).map(node => {
        const match = data.matches.find(match => match.id === node.match_id);
        const score = match ? totals(match.ends || []) : null;
        return `<article class="bracket-game ${node.kind === 'bronze' ? 'bronze-game' : ''}"><div class="bracket-game-heading"><strong>${node.kind === 'bronze' ? 'Spiel um Platz 3' : stage === total ? 'Finale' : `Spiel ${node.position}`}</strong><span class="badge badge-${node.status === 'completed' || node.status === 'bye' ? 'done' : 'planned'}">${node.status === 'bye' ? 'Freilos' : match?.status === 'live' ? (t().status === 'paused' ? 'Pausiert' : 'Läuft') : node.status === 'completed' ? 'Beendet' : 'Offen'}</span></div>${(match ? [match.a, match.b] : [node.team_a, node.team_b]).map((id, side) => {
          const fallback = node.status === 'bye' ? 'Freilos' : stage > 1 ? `${node.kind === 'bronze' ? 'Verlierer' : 'Sieger'} ${label(stage - 1)} ${node.kind === 'bronze' ? side + 1 : 2 * node.position - 1 + side}` : 'Noch offen';
          const points = score && match.status !== 'planned' && id ? score[match.a === id ? 0 : 1] : null;
          return `<div class="bracket-team ${node.winner === id && id ? 'bracket-winner' : ''}"><span>${id ? name(id) : escape(fallback)}</span>${points !== null ? `<strong>${points}</strong>` : ''}</div>`;
        }).join('')}${editable && match && match.status !== 'planned' ? `<button class="text-button" data-edit="${match.id}">${match.status === 'completed' ? 'Korrigieren' : 'Ergebnis eintragen'}</button>` : ''}</article>`;
      }).join('')}</section>`;
    }).join('')}</div></div>`;
  }
  function live() {
    const matches = currentMatches().filter(m => m.status === 'live');
    const completed = data.matches.filter(m => m.status === 'completed');
    const title = t().status === 'completed' ? 'Turnier beendet' : t().status === 'draft' ? 'Vorbereitung' : t().status === 'paused' ? 'Spielpause' : 'Aktuelle Spiele';
    return heading(title, phase(), tvLaunch()) +
      (matches.length ? `<div class="matches-grid">${matches.map(m => card(m)).join('')}</div>` : `<div class="empty-state">${t().status === 'draft' ? 'Das Turnier wurde noch nicht gestartet.' : t().status === 'completed' ? 'Alle Begegnungen sind abgeschlossen. Die endgültige Tabelle steht fest.' : 'Alle Spiele dieser Runde sind beendet. Die Spielleitung gibt den nächsten Abschnitt frei.'}</div>`) +
      (concealed() ? privacyNote() + `<div class="concealed-upcoming">${upcoming()}</div>` : grouped() ? upcoming()+groupTables() : `<div class="live-bottom">${table(true)}${upcoming()}</div>`) +
      (!concealed() && completed.length ? `<div class="section-heading completed-heading"><h2>Abgeschlossene Spiele</h2><button class="text-button" data-view="schedule">Zum Spielplan</button></div><div class="matches-grid">${completed.slice(-2).map(m => card(m)).join('')}</div>` : '');
  }
  function tvLaunch() {
    return '<button type="button" class="button tv-launch" data-tv-open aria-label="TV-Vollbildansicht öffnen" title="TV-Vollbildansicht öffnen"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M8 3H3v5M16 3h5v5M21 16v5h-5M8 21H3v-5"/></svg></button>';
  }
  function tvTeam(id, color, points = null) {
    const colorClass = Object.hasOwn(teamColors, color) ? ` team-color-${color}` : '';
    return `<div class="tv-team"><span class="tv-team-dot${colorClass}" aria-hidden="true"></span><span class="tv-team-name">${name(id)}</span>${points === null ? '' : `<strong class="tv-points">${points}</strong>`}</div>`;
  }
  function tvMatch(match) {
    const hidden = concealed(), score = hidden ? null : totals(match.ends || []);
    const starter = match.shootout ? decisionText(match) : match.status === 'completed' ? 'Beendet' : match.startingTeam === null ? 'Alle Durchgänge erfasst' : `${name(match.startingTeam || match.a)} beginnt`;
    return `<article class="tv-match"><div class="tv-match-label"><strong>Bahn ${match.lane}${gameLabel(match)}</strong><span>${match.status === 'completed' ? 'Beendet' : t()?.status === 'paused' ? 'Pausiert' : 'Läuft'}</span></div>${tvTeam(match.a, match.colors?.[0], score?.[0] ?? null)}${tvTeam(match.b, match.colors?.[1], score?.[1] ?? null)}<p class="tv-starter">${starter}</p></article>`;
  }
  function tvStandings() {
    if (grouped()) return groupTables(true);
    if (isKO()) return `<section class="tv-ranking"><h2>Platzierungen</h2>${data.placements.length ? `<ol class="tv-placements">${data.placements.map(row => `<li><span>${row.rank}.</span><strong>${escape(row.name)}</strong></li>`).join('')}</ol>` : '<p class="tv-empty">Die Platzierungen stehen nach den Finalspielen fest.</p>'}</section>`;
    const size = data.standings.length > 40 ? Math.ceil(data.standings.length / 3) : data.standings.length > 16 ? Math.ceil(data.standings.length / 2) : data.standings.length;
    const groups = size ? Array.from({ length: Math.ceil(data.standings.length / size) }, (_, index) => data.standings.slice(index * size, (index + 1) * size)) : [];
    return `<section class="tv-ranking ${data.standings.length > 16 ? 'tv-ranking-dense' : ''}"><h2>${t()?.status === 'completed' ? 'Abschlusstabelle' : 'Tabelle'}</h2><div class="tv-ranking-groups" style="--tv-ranking-columns:${Math.max(1, groups.length)}">${groups.map(rows => `<table class="tv-table"><thead><tr><th>Pl.</th><th>Team</th><th>Sp.</th><th>Siege</th><th>Punkte</th></tr></thead><tbody>${rows.map(row => `<tr><td>${row.rank}</td><td>${escape(row.name)}</td><td>${row.played}</td><td>${row.wins}</td><td>${row.points}</td></tr>`).join('')}</tbody></table>`).join('')}</div></section>`;
  }
  function tv() {
    const tournament = t(), hidden = concealed(), matches = tournament ? currentMatches() : [];
    const next = tournament?.status === 'draft' ? 1 : (tournament?.current_round || 0) + 1;
    const upcomingMatches = data.matches.filter(match => match.round === next);
    const columns = matches.length > 16 ? 6 : matches.length > 8 ? 4 : matches.length > 4 ? 3 : matches.length > 2 ? 2 : 1;
    const nextColumns = upcomingMatches.length > 16 ? 6 : upcomingMatches.length > 8 ? 4 : upcomingMatches.length > 4 ? 3 : upcomingMatches.length > 1 ? 2 : 1;
    const offline = $('#connection-status').classList.contains('offline');
    const title = tournament?.name || 'Eisstockturnier';
    const subtitle = tournament ? `${labels[tournament.status]}${grouped()?' · '+phase():''}${tournament.current_round ? ` · Runde ${tournament.current_round} von ${roundCount()}` : ''}` : 'SSC Trappenberg';
    return `<div class="tv-stage"><button type="button" class="tv-close" data-tv-close aria-label="TV-Ansicht schließen"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M5 5l14 14M19 5L5 19"/></svg></button><div class="tv-board" id="tv-board"><header class="tv-header"><img src="assets/club-logo.svg" alt="SSC Trappenberg"><div><h1>${escape(title)}</h1><p>${escape(subtitle)}</p></div></header>${tournament ? `<div class="tv-layout ${hidden ? 'tv-layout-hidden' : ''}"><div class="tv-games"><section class="tv-current ${matches.length <= 2 ? 'tv-current-large' : matches.length > 8 ? 'tv-current-dense' : ''}"><h2>${tournament.status === 'completed' ? 'Letzte Spiele' : 'Aktuelle Runde'}</h2>${matches.length ? `<div class="tv-matches" style="--tv-match-columns:${columns}">${matches.map(tvMatch).join('')}</div>` : `<p class="tv-empty">${tournament.status === 'draft' ? 'Das Turnier wurde noch nicht gestartet.' : tournament.status === 'completed' ? 'Das Turnier ist beendet.' : 'Die nächste Runde wird vorbereitet.'}</p>`}</section><section class="tv-upcoming"><h2>Als Nächstes${upcomingMatches.length ? ` · ${escape(roundLabel(next))}` : ''}</h2>${upcomingMatches.length ? `<div class="tv-next-grid" style="--tv-next-columns:${nextColumns}">${upcomingMatches.map(match => `<div class="tv-next-game"><strong>Bahn ${match.lane}${gameLabel(match)}</strong><span>${name(match.a)} <span class="tv-versus">gegen</span> ${name(match.b)}</span></div>`).join('')}</div>` : `<p class="tv-empty">${tournament.status === 'completed' ? 'Keine weiteren Begegnungen.' : grouped() && next<=roundCount() ? 'Paarungen folgen nach der Entscheidung.' : data.rounds.some(round => round.number === next) ? 'Die nächsten Paarungen stehen nach Abschluss der vorherigen K.-o.-Stufe fest.' : 'Keine weiteren Begegnungen geplant.'}</p>`}</section></div>${hidden ? '' : tvStandings()}</div>${hidden ? '<p class="tv-privacy">Die Ergebnisse sind ausgeblendet.</p>' : ''}` : `<p class="tv-no-tournament">${!ready ? offline ? 'Verbindung unterbrochen. Der Turnierstand wird erneut geladen.' : 'Der Turnierstand wird geladen…' : 'Zurzeit läuft kein Turnier.'}</p>`}<footer class="tv-footer"><span id="tv-connection" ${offline ? '' : 'hidden'}>Verbindung unterbrochen · der Stand wird erneut geladen.</span></footer></div></div>`;
  }
  function fitTv() {
    if (view !== 'tv') return;
    cancelAnimationFrame(tvFitFrame);
    tvFitFrame = requestAnimationFrame(() => {
      const board = $('#tv-board');
      if (!board || view !== 'tv') return;
      const portrait = innerHeight > innerWidth;
      const width = portrait ? innerHeight : innerWidth, height = portrait ? innerWidth : innerHeight;
      document.body.classList.toggle('tv-portrait', portrait);
      board.style.setProperty('--tv-vw', `${width / 100}px`);
      board.style.minHeight = '0';
      board.style.transform = 'translate(-50%, -50%)';
      let low = .01, high = Math.min(1, width / 1000);
      // Reflow into a wider logical canvas before reducing text further.
      // This keeps the full TV width in use even with many teams or long names.
      for (let pass = 0; pass < 9; pass++) {
        const candidate = (low + high) / 2;
        board.style.width = `${width / candidate}px`;
        board.style.setProperty('--tv-close-space', `${80 / candidate}px`);
        if (board.scrollHeight * candidate <= height && board.scrollWidth * candidate <= width + 1) low = candidate;
        else high = candidate;
      }
      board.style.width = `${width / low}px`;
      board.style.minHeight = `${height / low}px`;
      board.style.setProperty('--tv-close-space', `${80 / low}px`);
      const scale = Math.min(low, width / board.scrollWidth, height / board.scrollHeight);
      board.style.transform = `translate(-50%, -50%) rotate(${portrait ? 90 : 0}deg) scale(${scale})`;
    });
  }
  async function closeTv() {
    view = 'live'; etag = ''; render();
    if (tvOwnOrientation) {
      try { screen.orientation?.unlock(); } catch { /* Rotation is restored by the browser where supported. */ }
      tvOwnOrientation = false;
    }
    if (tvOwnFullscreen && document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    tvOwnFullscreen = false;
    main.querySelector('[data-tv-open]')?.focus({ preventScroll: true });
    await load(true);
  }
  async function openTv() {
    view = 'tv'; etag = ''; render();
    main.querySelector('[data-tv-close]')?.focus({ preventScroll: true });
    if (!document.fullscreenElement && document.fullscreenEnabled && document.documentElement.requestFullscreen) {
      try {
        await document.documentElement.requestFullscreen();
        if (view === 'tv') tvOwnFullscreen = true;
        else if (document.fullscreenElement) await document.exitFullscreen();
      } catch { /* The viewport layout also works when fullscreen is unavailable. */ }
    }
    if (view === 'tv' && typeof screen.orientation?.lock === 'function') {
      try {
        await screen.orientation.lock('landscape');
        if (view === 'tv') tvOwnOrientation = true;
        else screen.orientation.unlock();
      } catch { /* The landscape canvas is rotated when native locking is unavailable. */ }
    }
    await load(true);
  }
  function schedule(editable = false) {
    if (concealed()) return privacyNote() + `<div class="matches-grid">${currentMatches().filter(m => m.status === 'live').map(m => card(m)).join('')}</div><div class="concealed-upcoming">${upcoming()}</div>`;
    if (!data.rounds.length) return '<div class="empty-state">Der Spielplan wurde noch nicht erstellt.</div>';
    return (isKO() ? bracket(editable) : grouped() && !editable && data.group && view==='schedule' ? finalGames() : '') + data.rounds.map(round => {
      const matches = data.matches.filter(m => m.round === round.number);
      const pending = Object.values(data.group?.slots || {}).filter(s=>s.round===round.number && s.pair.includes(null));
      const waiting = pending.length ? [] : data.teams.filter(team => !matches.some(m => m.a === team.id || m.b === team.id));
      return `<section class="round-block ${round.number === t().current_round ? 'current' : ''}"><div class="round-header"><h3>${escape(round.label || `Turnierrunde ${round.number}`)}</h3><span class="badge ${round.status === 'completed' ? 'badge-done' : round.status === 'running' ? 'badge-live' : 'badge-planned'}">${round.status === 'completed' ? 'Abgeschlossen' : round.status === 'running' ? 'Aktuelle Runde' : 'Ausstehend'}</span></div>${pending.map(s=>`<p class="round-note">Bahn ${s.lane} · ${s.label} · ${s.sources.map((src,i)=>s.pair[i]?name(s.pair[i]):sourceName(src)).join(' gegen ')}</p>`).join('')}${matches.length || pending.length ? '' : '<p class="round-note">Die Paarungen werden nach der vorherigen K.-o.-Stufe ergänzt.</p>'}${matches.map(match => {
        const score = totals(match.ends);
        const canAssign = editable && match.status !== 'completed' && match.ends.every(end => !validEnd(end));
        return `<div class="schedule-match"><span class="schedule-lane">Bahn ${match.lane}${match.label?`<br><small>${escape(match.label)}</small>`:""}${match.shootout?`<br><small>${decisionText(match)}</small>`:""}</span><strong class="left-team">${name(match.a)}</strong><span class="schedule-score">${match.status === 'planned' ? '– : –' : `${score[0]} : ${score[1]}`}</span><strong class="right-team">${name(match.b)}</strong>${badge(match)}${editable ? `<div class="schedule-actions">${match.status !== 'planned' ? `<button class="text-button" data-edit="${match.id}">${match.status === 'completed' ? 'Korrigieren' : 'Ergebnis eintragen'}</button>` : ''}${canAssign ? `<button class="text-button" data-lane="${match.id}">Bahn ändern</button>` : ''}</div>` : ''}</div>`;
      }).join('')}${waiting.length ? `<p class="waiting">Spielfrei: ${waiting.map(team => escape(team.name)).join(' · ')}</p>` : ''}</section>`;
    }).join('');
  }
  function admin() {
    if (!auth.user) return login();
    if (!data.adminView) return '<div class="empty-state">Spielleitung wird geladen…</div>';
    if (!t()) return heading('Spielleitung', `Angemeldet als ${escape(auth.user.username)}`) + '<div class="empty-state"><p>Noch kein Turnier vorhanden.</p><button class="button button-yellow" data-create>Erstes Turnier erstellen</button></div>';
    const visibilityPanel = `<div class="visibility-panel"><div><h3>${t().scores_hidden ? 'Öffentliche Ergebnisse sind ausgeblendet' : 'Öffentliche Ergebnisse sind sichtbar'}</h3><p>Die Spielleitung sieht weiterhin alle Ergebnisse.</p></div>${button('visibility', t().scores_hidden ? 'Ergebnisse veröffentlichen' : 'Ergebnisse ausblenden', true)}</div>`;
    let controls = '';
    if (t().status === 'draft') controls = button('configure', 'Turnier bearbeiten') + button('generate', grouped() ? (data.rounds.length ? 'Neu auslosen' : 'Gruppen auslosen') : data.rounds.length ? 'Spielplan neu erstellen' : 'Spielplan erstellen', !data.rounds.length) + button('start', 'Turnier starten', true, !data.rounds.length);
    else if (t().status !== 'completed') controls = (t().status === 'paused' ? button('resume', 'Turnier fortsetzen') : '') + button(t().current_round === roundCount() ? 'finish' : 'next', t().current_round === roundCount() ? 'Turnier abschließen' : 'Nächste Runde starten', true, !allDone() || (t().status === 'paused' && t().current_round !== roundCount()));
    if (data.group?.complete && !data.group.started && t().status==='running') {
      controls = data.group.ready ? button('finals','Endrunde starten',true) : button('decide','Gleichstand entscheiden',true);
    }
    return heading('Spielleitung', `Angemeldet als ${escape(auth.user.username)}`) +
      `<div class="admin-toolbar"><div><h3>${grouped() && t().status==='running' ? phase() : labels[t().status]}</h3><p>${t().status === 'draft' ? `${data.teams.length} Teams · ${t().lane_count} Bahnen${roundCount()?` · ${roundCount()} Runden`:''}` : `Runde ${t().current_round} von ${roundCount()}`}</p></div><div class="toolbar-actions">${controls}</div></div>` +
      (t().status === 'draft' ? '<p class="admin-help">Vor dem Turnierstart können Teams und Bahnen bearbeitet werden. Bitte den erstellten Spielplan prüfen und anschließend das Turnier starten.</p>' : `<div class="matches-grid">${currentMatches().map(match => card(match, true)).join('')}</div><p class="admin-help">${t().status === 'completed' ? 'Abgeschlossene Ergebnisse können weiterhin korrigiert werden.' : t().status === 'paused' ? 'Das Turnier ist pausiert. Ergebnisse können erfasst und korrigiert werden.' : data.group?.complete && !data.group.started ? (data.group.ready ? 'Bitte die Vorschau der Endrunde prüfen.' : 'Bitte die markierten Gleichstände entscheiden.') : allDone() ? 'Alle Begegnungen dieser Runde sind abgeschlossen. Der nächste Abschnitt kann freigegeben werden.' : 'Der nächste Rundenstart wird erst freigegeben, wenn alle Begegnungen dieser Runde abgeschlossen sind.'}</p>`) +
      `${grouped() ? (t().status==='running'?upcoming():'') + groupTables() : ''}${visibilityPanel}<details class="management-details" ${t().status === 'draft' ? 'open' : ''}><summary>Spielplan &amp; Ergebniskorrekturen</summary>${schedule(true)}</details><details class="management-details"><summary>Teams umbenennen</summary><p class="below-note">Der Name ändert sich auch in allen bereits gespielten Begegnungen.</p>${data.teams.map(team => `<div class="team-management"><span>${escape(team.name)}</span><button class="text-button" data-rename="${team.id}">Umbenennen</button></div>`).join('')}</details><details class="management-details danger-zone"><summary>Turnier löschen</summary><p>Das Turnier mit allen Teams, Ergebnissen und Korrekturvermerken dauerhaft entfernen.</p><button class="button button-outline" data-action="delete">Turnier löschen…</button></details>`;
  }
  function login() {
    const register = authMode === 'register';
    return heading('Spielleitung') + `<section class="panel auth-panel"><div class="auth-switch" role="group" aria-label="Anmeldung oder Registrierung"><button type="button" data-auth-mode="login" aria-pressed="${!register}">Anmelden</button><button type="button" data-auth-mode="register" aria-pressed="${register}">Registrieren</button></div><form id="login-form" data-mode="${authMode}">${register ? `<label class="form-field">Vereinsschlüssel<input name="registrationKey" type="password" autocomplete="off" required><small>Den Schlüssel erhältst du von der Vereinsleitung.</small></label>` : ''}<label class="form-field">Benutzername<input name="username" autocomplete="username" required minlength="3" maxlength="80" pattern="[a-zA-Z0-9._-]+"></label><label class="form-field">Passwort<input name="password" type="password" autocomplete="${register ? 'new-password' : 'current-password'}" required ${register ? 'minlength="12"' : ''}></label>${register ? '<label class="form-field">Passwort wiederholen<input name="passwordRepeat" type="password" autocomplete="new-password" required minlength="12"></label><p class="small-note">Mindestens 12 Zeichen. Bitte ein langes, einzigartiges Passwort verwenden.</p>' : ''}<p id="login-error" class="error" role="alert"></p><button class="button button-yellow" type="submit">${register ? 'Registrieren' : 'Anmelden'}</button></form>${!register && auth.setupRequired ? '<p class="small-note">Noch kein Spielleiterkonto vorhanden. Unter „Registrieren“ kannst du das erste Konto anlegen.</p>' : ''}</section>`;
  }
  function render() {
    const expandedSections = Array.from(main.querySelectorAll('details'), element => element.open);
    const tvHadFocus = document.activeElement?.hasAttribute('data-tv-close');
    const tournament = t();
    if (tournament?.status === 'completed' && !['archive', 'admin', 'tv'].includes(view)) view = 'archive-detail';
    if (view === 'archive-detail' && tournament?.status !== 'completed') view = 'archive';
    if (concealed() && view === 'table') view = 'live';
    document.body.classList.toggle('tv-mode', view === 'tv');
    if (view !== 'tv') document.body.classList.remove('tv-portrait');
    $('#table-nav').textContent = isKO() ? 'Platzierungen' : grouped() ? 'Tabellen' : 'Tabelle';
    $('#table-nav').hidden = concealed();
    document.querySelector('[data-view="schedule"]').textContent = concealed() ? 'Begegnungen' : isKO() ? 'Turnierbaum' : 'Spielplan';
    document.querySelector('.tournament-picker').hidden = view === 'archive' || view === 'archive-detail';
    $('#logout-button').hidden = !auth.user;
    document.querySelectorAll('[data-create]').forEach(element => { element.hidden = !auth.user; });
    document.querySelectorAll('[data-view]').forEach(element => {
      if (element.dataset.view === (view === 'archive-detail' ? 'archive' : view === 'tv' ? 'live' : view)) element.setAttribute('aria-current', 'page'); else element.removeAttribute('aria-current');
    });
    $('#event-title').textContent = tournament?.name || 'Eisstockturniere';
    $('#tournament-status').textContent = tournament ? labels[tournament.status] : 'Turnierübersicht';
    $('#team-meta').textContent = tournament ? `${data.teams.length} Teams` : '';
    $('#lane-meta').textContent = tournament ? `${tournament.lane_count} ${tournament.lane_count === 1 ? 'Bahn' : 'Bahnen'}` : '';
    $('#round-meta').textContent = tournament ? tournament.current_round ? `Turnierrunde ${tournament.current_round} / ${roundCount()}` : roundCount() ? `${roundCount()} Runden geplant` : '' : '';
    if (view === 'archive') {
      $('#event-title').textContent = 'Abgeschlossene Turniere.';
      $('#tournament-status').textContent = 'Turnierarchiv';
      ['#team-meta', '#lane-meta', '#round-meta'].forEach(selector => { $(selector).textContent = ''; });
    }
    const picker = $('#tournament-select');
    picker.innerHTML = (tournament?.status === 'completed' && data.tournaments.length ? '<option value="" selected>Aktuelles Turnier wählen…</option>' : '') + (data.tournaments.length ? data.tournaments.map(entry => `<option value="${entry.id}" ${entry.id === selected ? 'selected' : ''}>${escape(entry.name)} · ${labels[entry.status]}</option>`).join('') : '<option>Kein aktuelles Turnier vorhanden</option>');
    picker.disabled = !data.tournaments.length;
    const keepLogin = view === 'admin' && !auth.user && $('#login-form')?.dataset.mode === authMode;
    if (!keepLogin) {

      main.innerHTML = (view === 'tv' ? tv() : view === 'archive' ? archive() : view === 'archive-detail' ? archiveDetail() : view === 'admin' ? admin() : !tournament ? (view === 'live' ? heading('Live-Spiele', '', tvLaunch()) : '') + '<div class="empty-state"><p>Aktuell läuft kein Turnier.</p><button class="button button-outline" data-view="archive">Abgeschlossene Turniere ansehen</button></div>' : view === 'schedule' ? heading(concealed() ? 'Begegnungen' : isKO() ? 'Turnierbaum' : 'Spielplan') + schedule() : view === 'table' ? (concealed() ? live() : heading(isKO() ? 'Platzierungen' : grouped() ? 'Tabellen' : 'Tabelle') + table()) : live());
    }
    main.querySelectorAll('details').forEach((element, index) => { if (expandedSections[index] !== undefined) element.open = expandedSections[index]; });
    const url = new URL(location.href);
    if (selected && view !== 'archive') url.searchParams.set('turnier', String(selected)); else url.searchParams.delete('turnier');
    if (view === 'live') url.searchParams.delete('ansicht'); else url.searchParams.set('ansicht', view);
    history.replaceState(null, '', url);
    document.title = `${tournament?.name || 'Eisstockturnier'} · SSC Trappenberg`;
    if (view === 'tv') {
      fitTv();
      if (tvHadFocus) main.querySelector('[data-tv-close]')?.focus({ preventScroll: true });
    }
  }
  function scoreFields() {
    const count = editor.regularEnds;
    const index = scoreIndex, end = draft[index], hasNext = index < draft.length - 1;
    const canAdvance = draft.slice(0, index + 1).every(validEnd);
    $('#score-fields').innerHTML = `<fieldset data-score-index="${index}"><legend>${index < count ? `Wertungsdurchgang ${index + 1} von ${count}` : `Entscheidungsdurchgang ${index - count + 1}`}</legend><p class="end-starter"><strong>${name(index % 2 === 0 ? editor.a : editor.b)} beginnt</strong></p>${[editor.a, editor.b].map((id, side) => `<div class="picker-row"><span class="picker-label">${name(id)}</span><div class="point-options" role="group" aria-label="Punkte für ${name(id)} im Durchgang ${index + 1}">${[0, 3, 5, 6].map(value => `<button type="button" class="point-option" data-end="${index}" data-side="${side}" data-value="${value}" aria-pressed="${end[side] === value}">${value}</button>`).join('')}</div></div>`).join('')}<p class="end-total">${validEnd(end) ? `Erfasst: ${end[0]} : ${end[1]}` : 'Noch kein Ergebnis erfasst.'} <button type="button" class="text-button" data-clear="${index}" aria-label="Durchgang ${index + 1} leeren">Leeren</button>${index >= count ? `<button type="button" class="text-button" data-remove-decision="${index}">Entscheidungsdurchgang entfernen</button>` : ''}</p></fieldset><div class="score-step-navigation"><button type="button" class="button button-outline" data-score-prev ${index === 0 ? 'disabled' : ''}>Vorheriger Durchgang</button>${hasNext ? `<button type="button" class="button button-yellow" data-score-next ${canAdvance ? '' : 'disabled'}>${editor.status === 'completed' ? 'Nächster Durchgang' : 'Durchgang abschließen'}</button>` : ''}</div>` + (!hasNext && isKO() && draft.every(validEnd) && winner(draft, count) === null && draft.length < 255 ? '<button class="button button-outline add-decision" type="button" data-add-decision>Entscheidungsdurchgang hinzufügen</button>' : '') + (index < count && draft.length > count ? `<button type="button" class="text-button" data-remove-decision="${count}">Entscheidungsdurchgänge entfernen</button>` : '') + `<div class="dialog-total"><span>Gesamtstand</span><strong>${totals(draft).join(' : ')}</strong></div>`;
    $('#finish-match').hidden = !(draft.every(validEnd) && (editor.status === 'completed' || !hasNext) && (!isKO() || winner(draft, count) !== null));
    if (editor.slot && draft.every(validEnd) && winner(draft,count)===null) {
      $('#score-fields').insertAdjacentHTML('beforeend',`<label class="form-field">Sieger nach Stechen<select required id="shootout"><option value="">Team wählen</option>${[editor.a,editor.b].map(id=>`<option value="${id}" ${editor.shootout===id?'selected':''}>${name(id)}</option>`).join('')}</select></label>`);
      $('#shootout').onchange = e=>{editor.shootout=Number(e.target.value)||null;};
    }
  }
  async function moveScoreStep(direction) {
    if (busy) return;
    const next = scoreIndex + direction;
    if (next < 0 || next >= draft.length || (direction > 0 && !draft.slice(0, next).every(validEnd))) return;
    if (editor.conflict) return;
    if (editor.status !== 'completed' && JSON.stringify(draft) !== savedScore && !await saveScore(false, true)) return;
    if (direction > 0 && editor.status !== 'completed') {
      scoreDialog.close();
      notify('Durchgang gespeichert.');
      main.querySelector(`[data-edit="${editor.id}"]`)?.focus({ preventScroll: true });
      return;
    }
    scoreIndex = next;
    scoreFields();
    $('#score-fields legend').scrollIntoView({ block: 'nearest' });
  }
  function openScore(id) {
    const match = data.matches.find(m => m.id === id);
    if (!match || match.status === 'planned' || !auth.user) return;
    editor = { ...match, tournamentId: t().id, regularEnds: regularCount() };
    scoreDialog.dataset.matchId = String(match.id);
    draft = match.ends.map(end => [...end]);
    scoreIndex = match.status === 'completed' ? 0 : draft.findIndex(end => !validEnd(end));
    if (scoreIndex < 0) scoreIndex = draft.length - 1;
    clearTimeout(scoreSaveTimer);
    savedScore = JSON.stringify(draft);
    $('#score-title').textContent = `${data.teams.find(team => team.id === match.a).name} gegen ${data.teams.find(team => team.id === match.b).name}`;
    $('#score-error').textContent = '';
    $('#save-progress').hidden = true;
    $('#score-save-status').textContent = match.status === 'completed' ? 'Korrekturen am Ende bestätigen.' : 'Änderungen werden automatisch gespeichert.';
    $('#finish-match').textContent = match.status === 'completed' ? 'Korrektur speichern' : 'Begegnung abschließen';
    scoreFields(); scoreDialog.showModal();
  }
  function queueScoreSave() {
    clearTimeout(scoreSaveTimer);
    $('#score-save-status').textContent = editor.status === 'completed' ? 'Korrektur noch nicht gespeichert.' : 'Noch nicht gespeichert…';
    if (editor.status !== 'completed' && !editor.conflict) scoreSaveTimer = setTimeout(() => saveScore(false, true), 400);
  }
  async function closeScore() {
    if (busy) return;
    clearTimeout(scoreSaveTimer);
    if (JSON.stringify(draft) !== savedScore) {
      if (editor.status === 'completed' || editor.conflict) {
        if (!window.confirm('Nicht gespeicherte Änderungen verwerfen?')) return;
      } else if (!await saveScore(false, true)) return;
    }
    scoreDialog.close();
  }
  async function saveScore(finish, automatic = false) {
    if (busy || editor.conflict) return false;
    if (finish && !draft.every(validEnd)) { $('#score-error').textContent = 'Bitte alle Durchgänge erfassen. Ein 0:0 muss ausdrücklich ausgewählt werden.'; return; }
    if (finish && isKO() && winner(draft, editor.regularEnds) === null) { $('#score-error').textContent = 'Im K.-o.-System ist eine Entscheidung nötig. Bitte einen weiteren Entscheidungsdurchgang hinzufügen.'; return; }
    clearTimeout(scoreSaveTimer);
    $('#score-save-status').textContent = 'Wird gespeichert…';
    $('#score-error').textContent = '';
    try {
      const result = await submitResult({ id: editor.tournamentId, matchId: editor.id, matchVersion: editor.version, ends: draft, finish, shootout:finish && $('#shootout') ? Number($('#shootout').value) : null });
      editor.version = result.matchVersion;
      savedScore = JSON.stringify(draft);
      $('#score-save-status').textContent = 'Gespeichert';
      $('#save-progress').hidden = true;
      if (finish || !automatic) {
        scoreDialog.close(); notify(finish ? 'Begegnung gespeichert.' : 'Zwischenstand gespeichert.');
        main.querySelector(`[data-edit="${editor.id}"]`)?.focus({ preventScroll: true });
      }
      return true;
    } catch (error) {
      $('#score-save-status').textContent = 'Nicht gespeichert';
      editor.conflict = error.status === 409;
      $('#score-error').textContent = editor.conflict ? 'Der Stand wurde inzwischen geändert. Bitte die Eingabe schließen und das Ergebnis erneut öffnen.' : message(error);
      $('#save-progress').hidden = editor.conflict || editor.status==='completed';
      if (editor.conflict) await load(true);
      return false;
    }
  }
  function openManage(kind, id) {
    if (!auth.user) return;
    manager = { kind, tournamentId: t()?.id, version: t()?.version, id };
    $('#manage-error').textContent = '';
    let title = '', fields = '', submit = 'Speichern';
    if (kind === 'create' || kind === 'configure') {
      const configure = kind === 'configure';
      title = configure ? 'Turnier bearbeiten' : 'Ein neues Turnier.';
      const today = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Berlin' }).format(new Date());
      fields = `<label class="form-field">Turniername<input name="name" required maxlength="160" value="${configure ? escape(t().name) : ''}" placeholder="Zum Beispiel: Eisstockcup Trappenberg"></label><div class="form-columns"><label class="form-field">Datum<input name="date" type="date" required min="2000-01-01" max="2199-12-31" value="${configure ? t().event_date : today}"></label><label class="form-field">Verfügbare Bahnen<input name="lanes" type="number" min="1" max="32" step="1" required value="${configure ? t().lane_count : 2}"></label></div><label class="form-field">Turniermodus<select name="mode"><option value="round_robin" ${configure && t().mode === 'round_robin' ? 'selected' : ''}>Jeder gegen jeden</option><option value="knockout" ${configure && t().mode === 'knockout' ? 'selected' : ''}>K.-o. mit Spiel um Platz 3</option><option value="groups" ${configure && grouped() ? 'selected' : ''}>Gruppenphase mit Endrunde</option></select><small>Vor dem Start frei wählbar. Gruppen und K.-o.-Paarungen werden ausgelost.</small></label><label class="form-field">Durchgänge pro Begegnung<input name="endsPerMatch" type="number" min="1" max="30" step="1" required value="${configure ? t().ends_per_match : 3}"><small>So viele Durchgänge werden pro Begegnung gespielt.</small></label><label class="form-field">Teams<textarea name="teams" required rows="8" placeholder="Ein Team pro Zeile">${configure ? data.teams.map(team => escape(team.name)).join('\n') : ''}</textarea><small id="team-hint">2 bis 64 Teams, jeweils ein Team pro Zeile.</small></label><p id="round-preview" class="round-preview" role="status" aria-live="polite"></p>${configure && data.matches.length ? '<label class="checkbox-field"><input name="confirmReset" type="checkbox" required>Den vorhandenen Spielplan verwerfen. Anschließend bitte einen neuen Spielplan erstellen.</label>' : ''}`;
      submit = configure ? 'Änderungen speichern' : 'Turnier erstellen';
    } else if (kind === 'rename_team') {
      title = 'Team umbenennen';
      fields = `<label class="form-field">Teamname<input name="name" required maxlength="100" value="${name(id)}"></label><p class="small-note">Ergebnisse und Begegnungen bleiben dem Team zugeordnet.</p>`;
    } else if (kind === 'assign_lane') {
      const match = data.matches.find(m => m.id === id);
      manager.matchVersion = match.version;
      title = 'Bahn zuordnen';
      fields = `<p class="dialog-note">${name(match.a)} gegen ${name(match.b)} · Runde ${match.round}</p><label class="form-field">Bahn<select name="lane">${Array.from({ length: t().lane_count }, (_, i) => `<option value="${i + 1}" ${match.lane === i + 1 ? 'selected' : ''}>Bahn ${i + 1}</option>`).join('')}</select></label><p class="small-note">Ist die Bahn in dieser Runde belegt, werden die beiden Begegnungen getauscht. Das geht nur vor ihrer ersten Ergebniseingabe.</p>`;
    } else if (kind === 'delete') {
      title = 'Turnier endgültig löschen';
      fields = `<p class="dialog-note">Alle Teams, Ergebnisse und Korrekturvermerke dieses Turniers werden gelöscht. Diese Aktion lässt sich nicht rückgängig machen.</p><label class="form-field">Zur Bestätigung den Turniernamen eingeben:<strong>${escape(t().name)}</strong><input name="confirmName" required autocomplete="off"></label>`;
      submit = 'Endgültig löschen';
    }
    $('#manage-title').textContent = title; $('#manage-fields').innerHTML = fields; $('#manage-submit').textContent = submit;
    if (kind === 'create' || kind === 'configure') updateRoundPreview();
    manageDialog.showModal();
  }
  function updateRoundPreview() {
    const preview = $('#round-preview');
    if (!preview) return;
    const form = $('#manage-form'), teams = form.elements.teams.value.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
    const n = teams.length, lanes = Number(form.elements.lanes.value);
    const groups = form.elements.mode.value === 'groups';
    $('#team-hint').textContent=(groups?'8, 10 oder 12':'2 bis 64')+' Teams, jeweils ein Team pro Zeile.';
    const invalid = groups && ![8,10,12].includes(n) ? 'Die Gruppenphase mit Endrunde ist nur mit 8, 10 oder 12 Teams möglich.' : '';
    form.elements.teams.setCustomValidity(invalid);
    if (invalid) { preview.textContent=invalid; return; }
    if (n < 2 || n > 64 || !Number.isInteger(lanes) || lanes < 1 || lanes > 32) { preview.textContent = 'Für die Vorschau 2 bis 64 Teams und 1 bis 32 Bahnen wählen.'; return; }
    if (new Set(teams.map(value => value.toLocaleLowerCase('de'))).size !== n) { preview.textContent = 'Für die Vorschau unterschiedliche Teamnamen eintragen.'; return; }
    if (groups) {
      const count = n===12 ? 3 : 2, size=n/count;
      const games=n*(size-1)/2, finals=n/2+(n===10?0:2);
      const rounds=Math.ceil(games/Math.min(lanes,2*count))+Math.max(n===10?1:2,Math.ceil(finals/lanes));
      const format=n===10?'Gleiche Gruppenplätze spielen direkt um die Plätze 1 bis 10.':(n===8?'Die besten zwei jeder Gruppe spielen über Kreuz im Halbfinale.':'Die drei Ersten und der beste Zweite spielen im Halbfinale.')+' Danach folgen Platzierungsspiele und Finale.';
      preview.textContent=`${count} Gruppen mit je ${size} Teams · Jeder gegen jeden. ${format} ${games+finals} Spiele · ${rounds} Turnierrunden · ${n===10?'5':'4 bis 5'} Spiele pro Team`;
      return;
    }
    let rounds;
    if (form.elements.mode.value === 'round_robin') {
      const games = n * (n - 1) / 2;
      rounds = Math.max(n % 2 ? n : n - 1, Math.ceil(games / Math.min(lanes, Math.floor(n / 2))));
    } else {
      const size = 2 ** Math.ceil(Math.log2(n)), stages = Math.log2(size);
      rounds = Math.ceil((n - size / 2) / lanes);
      for (let stage = 2; stage <= stages; stage++) rounds += Math.ceil((size / 2 ** stage + (stage === stages && n >= 4 ? 1 : 0)) / lanes);
    }
    preview.textContent = `${rounds} ${rounds === 1 ? 'Turnierrunde' : 'Turnierrunden'}`;
  }
  function openColor(id, side) {
    const match = data.matches.find(match => match.id === id);
    if (!auth.user || !match || match.round !== t()?.current_round) return;
    colorEditor = { ...match, tournamentId: t().id, side };
    $('#color-title').textContent = `Teamfarbe: ${data.teams.find(team => team.id === (side === 0 ? match.a : match.b)).name}`;
    $('#color-error').textContent = '';
    $('#color-options').innerHTML = Object.entries(teamColors).map(([color, label]) => `<button type="button" class="color-choice" data-set-color="${color}" aria-pressed="${match.colors?.[side] === color}"><span class="color-swatch team-color-${color}" aria-hidden="true"></span>${label}</button>`).join('');
    $('#color-dialog').showModal();
  }
  document.addEventListener('click', async event => {
    const target = event.target.closest('button');
    if (!target || target.disabled || busy) return;
    if (target.hasAttribute('data-tv-open')) await openTv();
    else if (target.hasAttribute('data-tv-close')) await closeTv();
    else if (target.dataset.view) {
      const returnToActive = ['archive', 'archive-detail'].includes(view) && ['live', 'schedule', 'table'].includes(target.dataset.view) && t()?.status === 'completed';
      view = target.dataset.view; etag = '';
      if (returnToActive) selected = null; else render();
      await load(true); main.focus({ preventScroll: true });
    }
    else if (target.dataset.archive) { selected = Number(target.dataset.archive); view = 'archive-detail'; etag = ''; await load(true); main.focus({ preventScroll: true }); }
    else if (target.hasAttribute('data-archive-back')) { selected = null; view = 'archive'; etag = ''; render(); await load(true); main.focus({ preventScroll: true }); }
    else if (target.dataset.authMode) { authMode = target.dataset.authMode; render(); }
    else if (target.hasAttribute('data-score-next')) await moveScoreStep(1);
    else if (target.hasAttribute('data-score-prev')) await moveScoreStep(-1);
    else if (target.hasAttribute('data-color-match')) openColor(Number(target.dataset.colorMatch), Number(target.dataset.colorSide));
    else if (target.hasAttribute('data-set-color')) {
      const colors = [...(colorEditor.colors || [null, null])]; colors[colorEditor.side] = target.dataset.setColor;
      try { await mutation('colors', { id: colorEditor.tournamentId, matchId: colorEditor.id, matchVersion: colorEditor.version, colors }); $('#color-dialog').close(); }
      catch (error) { $('#color-error').textContent = message(error); if (error.status === 409) await load(true); }
    }
    else if (target.hasAttribute('data-add-decision')) { draft.push([null, null]); scoreIndex = draft.length - 1; scoreFields(); $('#score-error').textContent = ''; queueScoreSave(); }
    else if (target.hasAttribute('data-remove-decision')) { const index = Number(target.dataset.removeDecision); if (index < editor.regularEnds || index >= draft.length) return; if (draft.slice(index).some(validEnd) && !window.confirm('Diesen und alle folgenden Entscheidungsdurchgänge aus der Eingabe entfernen?')) return; draft = draft.slice(0, index); scoreIndex = Math.min(scoreIndex, draft.length - 1); scoreFields(); $('#score-error').textContent = ''; queueScoreSave(); }
    else if (target.hasAttribute('data-close')) { if (target.closest('dialog') === scoreDialog) await closeScore(); else target.closest('dialog').close(); }
    else if (target.hasAttribute('data-create')) openManage('create');
    else if (target.dataset.edit) openScore(Number(target.dataset.edit));
    else if (target.dataset.rename) openManage('rename_team', Number(target.dataset.rename));
    else if (target.dataset.lane) openManage('assign_lane', Number(target.dataset.lane));
    else if (target.hasAttribute('data-end')) {
      const index = Number(target.dataset.end), side = Number(target.dataset.side), value = Number(target.dataset.value);
      draft[index][side] = value;
      if (value > 0 || draft[index][1 - side] === null) draft[index][1 - side] = 0;
      scoreFields(); $('#score-error').textContent = '';
      queueScoreSave();
      scoreDialog.querySelector(`[data-end="${index}"][data-side="${side}"][data-value="${value}"]`).focus({ preventScroll: true });
    } else if (target.hasAttribute('data-clear')) {
      const index = Number(target.dataset.clear); draft[index] = [null, null]; scoreFields();
      queueScoreSave();
      scoreDialog.querySelector(`[data-clear="${index}"]`).focus({ preventScroll: true });
    } else if (target.dataset.action) {
      const action = target.dataset.action;
      if (['configure', 'delete'].includes(action)) { openManage(action); return; }
      const identity = {id:t().id,version:t().version};
      if (action==='decide') {
        const orders=await chooseOrder(data.group.ties);
        if (!orders) return;
        try { await mutation('decide',{...identity,orders}); } catch(error) { notify(message(error)); await load(true); }
        return;
      }
      if (action==='finals') {
        const preview=Object.values(data.group.slots).map(s=>`${s.label} · Runde ${s.round}, Bahn ${s.lane}\n${s.sources.map((src,i)=>data.teams.find(team=>team.id===s.pair[i])?.name || sourceName(src)).join(' gegen ')}`);
        if (!await review('Endrunde prüfen',preview,'Endrunde starten')) return;
      }
      const confirmReset = action === 'generate' && data.matches.length > 0;
      if (confirmReset && !window.confirm('Den vorhandenen Spielplan ersetzen?')) return;
      if (action === 'start' && !window.confirm('Turnier starten? Teams und Bahnanzahl werden danach festgeschrieben.')) return;
      try { await mutation(action, { id: t().id, version: t().version, confirmReset: Boolean(confirmReset), ...(action === 'visibility' ? { hidden: !t().scores_hidden } : {}) }); notify('Turnierstand gespeichert.'); }
      catch (error) { notify(message(error)); if (error.status === 409) await load(true); }
    } else if (target.id === 'logout-button') {
      try { await mutation('logout', {}); render(); notify('Du bist abgemeldet.'); } catch (error) { notify(message(error)); }
    }
  });
  document.addEventListener('submit', async event => {
    if (event.target.id !== 'login-form') return;
    event.preventDefault(); if (busy) return;
    const fields = Object.fromEntries(new FormData(event.target));
    if (authMode === 'register' && fields.password !== fields.passwordRepeat) { $('#login-error').textContent = 'Die beiden Passwörter stimmen nicht überein.'; return; }
    try { await mutation(authMode === 'register' ? 'register' : 'login', fields); render(); notify('Du bist als Spielleitung angemeldet.'); }
    catch (error) { const errorElement = $('#login-error'); if (errorElement) errorElement.textContent = message(error); }
  });
  $('#score-form').addEventListener('submit', event => { event.preventDefault(); saveScore(true); });
  $('#save-progress').addEventListener('click', () => saveScore(false, true));
  $('#manage-fields').addEventListener('input', updateRoundPreview);
  $('#manage-fields').addEventListener('change', updateRoundPreview);
  $('#manage-form').addEventListener('submit', async event => {
    event.preventDefault(); if (busy) return;
    const fields = Object.fromEntries(new FormData(event.target));
    let payload = { id: manager.tournamentId, version: manager.version };
    if (['create', 'configure'].includes(manager.kind)) payload = { ...payload, name: fields.name, date: fields.date, lanes: Number(fields.lanes), mode: fields.mode, endsPerMatch: Number(fields.endsPerMatch), teams: fields.teams.split(/\r?\n/).map(value => value.trim()).filter(Boolean), confirmReset: Boolean(fields.confirmReset) };
    else if (manager.kind === 'rename_team') payload = { ...payload, teamId: manager.id, name: fields.name };
    else if (manager.kind === 'assign_lane') payload = { ...payload, matchId: manager.id, matchVersion: manager.matchVersion, lane: Number(fields.lane) };
    else payload.confirmName = fields.confirmName;
    view = 'admin';
    etag = '';
    try { await mutation(manager.kind, payload); manageDialog.close(); render(); notify(manager.kind === 'delete' ? 'Turnier gelöscht.' : 'Änderungen gespeichert.'); }
    catch (error) { $('#manage-error').textContent = message(error); if (error.status === 409) await load(true); }
  });
  $('#tournament-select').addEventListener('change', async event => { if (busy || !event.target.value) return; selected = Number(event.target.value); etag = ''; await load(true); });
  scoreDialog.addEventListener('cancel', event => { event.preventDefault(); closeScore(); });
  manageDialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  $('#color-dialog').addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  async function tick() {
    if (!document.hidden && !busy) await load();
    timer = setTimeout(tick, 5000);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { clearTimeout(timer); tick(); } });
  window.addEventListener('online', () => load(true));
  window.addEventListener('resize', fitTv);
  screen.orientation?.addEventListener?.('change', fitTv);
  document.addEventListener('keydown', event => { if (view === 'tv' && event.key === 'Escape') { event.preventDefault(); closeTv(); } });
  window.addEventListener('beforeunload', event => { if (busy || scoreDialog.open || manageDialog.open) { event.preventDefault(); event.returnValue = ''; } });
  if (view === 'tv') render();
  (async () => {
    try { auth = (await request('session')).value; }
    catch (error) { $('#page-error').textContent = message(error); $('#page-error').hidden = false; }
    await load(true); tick();
  })();
})();

(function () {
  'use strict';
  const { validEnd, complete, totals, standings, demo } = window.SSC;
  let state = demo();
  let view = 'live';
  let editing = null;
  let draft = null;
  let toastTimer;
  const main = document.getElementById('main');
  const dialog = document.getElementById('score-dialog');
  const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const team = id => state.teams.find(t => t.id === id);
  const name = id => escape(team(id).name);
  const initials = id => escape(team(id).name.split(' ').map(word => word[0]).join('').slice(0, 2).toUpperCase());
  const currentMatches = () => state.matches.filter(m => m.round === state.round);
  const allDone = () => currentMatches().length > 0 && currentMatches().every(m => m.status === 'completed');
  const badge = match => {
    const type = match.status === 'completed' ? 'done' : match.status === 'live' ? 'live' : 'planned';
    const label = match.status === 'completed' ? 'Beendet' : match.status === 'live' ? (state.paused ? 'Pausiert' : 'Läuft gerade') : 'Geplant';
    return `<span class="badge badge-${type}">${label}</span>`;
  };
  function card(match, editable = false) {
    const score = totals(match.ends);
    const entered = match.ends.filter(validEnd).length;
    return `<article class="match-card" aria-label="Bahn ${match.lane}: ${name(match.a)} gegen ${name(match.b)}">
      <div class="card-top"><span class="lane-label"><span class="lane-icon" aria-hidden="true">${match.lane}</span> Bahn ${match.lane}</span>${badge(match)}</div>
      <div class="scoreboard"><div class="team"><span class="team-avatar" aria-hidden="true">${initials(match.a)}</span><div class="team-name">${name(match.a)}</div></div><div class="score" aria-label="${score[0]} zu ${score[1]}">${score[0]}<em>:</em>${score[1]}</div><div class="team"><span class="team-avatar" aria-hidden="true">${initials(match.b)}</span><div class="team-name">${name(match.b)}</div></div></div>
      <div class="ends-strip">${match.ends.map((end, i) => `<span class="end-chip">D${i + 1}<strong>${validEnd(end) ? `${end[0]} : ${end[1]}` : '– : –'}</strong></span>`).join('')}</div>
      <div class="card-bottom"><span>${match.status === 'completed' ? '<strong>Endergebnis</strong>' : `<strong>Durchgang ${Math.min(entered + 1, 3)}</strong> von 3`}</span><span>Turnierrunde ${match.round}</span>${editable ? `<button class="button ${match.status === 'completed' ? 'button-outline' : 'button-yellow'} match-action" data-edit="${match.id}">${match.status === 'completed' ? 'Ergebnis korrigieren' : 'Ergebnis eintragen'}</button>` : ''}</div>
    </article>`;
  }
  function table(compact = false) {
    const rows = standings(state.teams, state.matches);
    return `<section class="panel" aria-label="Aktuelle Turniertabelle">${compact ? '<div class="panel-heading"><h3>Die aktuelle Tabelle</h3><button class="text-button" data-view="table">Alle Details</button></div>' : ''}<div class="table-scroll"><table><caption class="sr-only">Platzierung nach Siegen und erzielten Gesamtpunkten. Nur abgeschlossene Spiele zählen.</caption><thead><tr><th scope="col">Platz</th><th scope="col">Team</th><th scope="col">Spiele</th><th scope="col">Siege</th><th scope="col">Punkte</th></tr></thead><tbody>${rows.map(row => `<tr class="${row.rank === 1 ? 'leader' : ''}"><td><span class="rank">${row.rank}</span></td><td>${escape(row.name)}</td><td>${row.played}</td><td class="wins">${row.wins}</td><td>${row.points}</td></tr>`).join('')}</tbody></table></div><p class="table-note">Siege entscheiden. Bei Gleichstand zählen die Gesamtpunkte.<br>Gleiche Siege und Punkte = geteilter Platz.</p></section>`;
  }
  function upcoming() {
    const nextRound = state.round + 1;
    const matches = state.matches.filter(m => m.round === nextRound);
    return `<section class="panel"><div class="panel-heading"><h3>Als Nächstes</h3><span class="section-tag">${matches.length ? `Runde ${nextRound}` : 'Finale Runde'}</span></div>${matches.map(match => `<div class="next-game"><div><strong>${name(match.a)} <span class="versus">gegen</span><br>${name(match.b)}</strong><span>Nach Abschluss der aktuellen Runde</span></div><span class="lane-number" aria-label="Bahn ${match.lane}">B${match.lane}</span></div>`).join('')}<p class="round-note">${matches.length ? 'Gemeinsamer Rundenstart, sobald alle Spiele beendet sind.' : 'Danach sind alle Begegnungen gespielt.'}</p></section>`;
  }
  function heading(title, subtitle, tag = '') {
    return `<div class="section-heading"><div><h2>${title}</h2><p>${subtitle}</p></div>${tag ? `<span class="section-tag">${tag}</span>` : ''}</div>`;
  }
  function live() {
    const liveMatches = currentMatches().filter(m => m.status === 'live');
    const completed = state.matches.filter(m => m.status === 'completed');
    return heading(state.finished ? 'Das Turnier ist beendet.' : state.paused ? 'Eine kurze Spielpause.' : 'Die aktuellen Spiele.', 'Mitfiebern, Ergebnisse verfolgen, gemeinsam dabei sein.', `Runde ${state.round} / ${state.roundCount}`) +
      (liveMatches.length ? `<div class="matches-grid">${liveMatches.map(m => card(m)).join('')}</div>` : `<div class="empty-state">${state.finished ? 'Alle Begegnungen sind abgeschlossen. Die endgültige Tabelle steht fest.' : 'Alle Spiele dieser Runde sind beendet. Die Spielleitung kann die nächste Runde freigeben.'}</div>`) +
      `<div class="live-bottom">${table(true)}${upcoming()}</div><p class="below-note">Vorschau mit Beispieldaten. In der fertigen Anwendung wird die Anzeige automatisch aktualisiert.</p>` +
      (completed.length ? `<div class="section-heading completed-heading"><h2>Bereits abgepfiffen.</h2><button class="text-button" data-view="schedule">Zum vollständigen Spielplan</button></div><div class="matches-grid">${completed.slice(-2).map(m => card(m)).join('')}</div>` : '');
  }
  function schedule() {
    return heading('Der Spielplan.', 'Jedes Team trifft einmal auf jedes andere. Alle Runden im Überblick.', `${state.matches.length} Begegnungen`) +
      Array.from({ length: state.roundCount }, (_, i) => {
        const number = i + 1;
        const matches = state.matches.filter(m => m.round === number);
        const waiting = state.teams.filter(t => !matches.some(m => m.a === t.id || m.b === t.id));
        const done = matches.every(m => m.status === 'completed');
        const active = number === state.round && !state.finished;
        return `<section class="round-block ${active ? 'current' : ''}"><div class="round-header"><h3>Turnierrunde ${number}</h3><span class="badge ${active ? 'badge-live' : done ? 'badge-done' : 'badge-planned'}">${active ? (state.paused ? 'Pausiert' : 'Aktuelle Runde') : done ? 'Abgeschlossen' : 'Ausstehend'}</span></div>${matches.map(m => {
          const score = totals(m.ends);
          return `<div class="schedule-match"><span class="schedule-lane">Bahn ${m.lane}</span><strong class="left-team">${name(m.a)}</strong><span class="schedule-score">${m.status === 'planned' ? '– : –' : `${score[0]} : ${score[1]}`}</span><strong class="right-team">${name(m.b)}</strong>${badge(m)}</div>`;
        }).join('')}${waiting.length ? `<p class="waiting">Spielfrei: ${waiting.map(t => escape(t.name)).join(' · ')}</p>` : ''}</section>`;
      }).join('');
  }
  function admin() {
    const current = currentMatches();
    const completed = state.matches.filter(m => m.status === 'completed' && m.round !== state.round);
    const remaining = current.filter(m => m.status !== 'completed').length;
    return heading('Alles im Blick.', 'Spiele betreuen, Ergebnisse eintragen und gemeinsam die nächste Runde starten.', 'Spielleitung · Demo') +
      '<p class="admin-notice"><strong>Interaktive Designvorschau.</strong> Dieser Bereich ist mit Beispieldaten offen zugänglich. Änderungen bleiben nur bis zum Neuladen erhalten. Die fertige Spielleitung erhält eine geschützte Anmeldung.</p>' +
      `<div class="admin-toolbar"><div><h3>${state.finished ? 'Turnier abgeschlossen' : `Turnierrunde ${state.round} von ${state.roundCount}`}</h3><p>${state.finished ? 'Alle Ergebnisse sind in der Tabelle berücksichtigt.' : remaining ? `${remaining} ${remaining === 1 ? 'Begegnung läuft' : 'Begegnungen laufen'} noch. ${state.lanes - current.filter(m => m.status === 'live').length} von ${state.lanes} Bahnen frei.` : 'Alle Begegnungen dieser Runde sind abgeschlossen.'}</p></div><div class="toolbar-actions"><button class="button button-outline" data-pause ${state.finished ? 'disabled' : ''}>${state.paused ? 'Turnier fortsetzen' : 'Turnier pausieren'}</button><button class="button button-yellow" data-next ${!allDone() || state.paused || state.finished ? 'disabled' : ''}>${state.round === state.roundCount ? 'Turnier abschließen' : 'Nächste Runde starten'}</button></div></div>` +
      `<div class="matches-grid">${current.map(m => card(m, true)).join('')}</div>` +
      `<p class="admin-help">${state.finished ? 'Ergebnisse bleiben für Korrekturen erreichbar.' : state.paused ? 'Das Turnier ist pausiert. Zum Start der nächsten Runde bitte fortsetzen.' : remaining ? 'Erst wenn alle Begegnungen abgeschlossen sind, wird der Start der nächsten Runde freigegeben.' : 'Die nächste Runde ist bereit. Der Start erfolgt durch die Spielleitung.'}</p>` +
      (completed.length ? `<div class="section-heading completed-heading"><h2>Ergebnisse korrigieren.</h2></div><div class="matches-grid">${completed.map(m => card(m, true)).join('')}</div>` : '') +
      '<p class="below-note"><button class="text-button" data-reset>Beispieldaten zurücksetzen</button></p>';
  }
  function render() {
    document.querySelectorAll('[data-view]').forEach(button => {
      if (button.dataset.view === view) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    document.getElementById('tournament-status').textContent = state.finished ? 'Turnier beendet' : state.paused ? 'Turnier pausiert' : 'Turnier läuft';
    document.getElementById('round-meta').textContent = `Turnierrunde ${state.round} / ${state.roundCount}`;
    main.innerHTML = view === 'schedule' ? schedule() : view === 'table' ? heading('Wer hat die Nase vorn?', 'Entscheidend sind die Siege, dann die erzielten Gesamtpunkte.', 'Live-Tabelle · Beispiel') + table() + '<p class="below-note">Zwischenstände laufender Begegnungen zählen erst nach dem Abschluss zur Tabelle.</p>' : view === 'admin' ? admin() : live();
  }
  function fields() {
    const match = state.matches.find(m => m.id === editing);
    const score = totals(draft);
    document.getElementById('score-fields').innerHTML = draft.map((end, index) => `<fieldset><legend>Wertungsdurchgang ${index + 1} von 3</legend>${[0, 1].map(side => `<div class="picker-row"><span class="picker-label">${name(side ? match.b : match.a)}</span><div class="point-options" role="group" aria-label="Punkte für ${name(side ? match.b : match.a)} im Durchgang ${index + 1}">${[0, 3, 5, 6].map(value => `<button type="button" class="point-option" data-end="${index}" data-side="${side}" data-value="${value}" aria-pressed="${end[side] === value}">${value}</button>`).join('')}</div></div>`).join('')}<p class="end-total">${validEnd(end) ? `Erfasst: ${end[0]} : ${end[1]}` : 'Noch kein Ergebnis erfasst.'} <button type="button" class="text-button" data-clear="${index}" aria-label="Durchgang ${index + 1} leeren">Leeren</button></p></fieldset>`).join('') + `<div class="dialog-total"><span>Gesamtstand</span><strong>${score[0]} : ${score[1]}</strong></div>`;
  }
  function openScore(id) {
    const match = state.matches.find(m => m.id === id);
    if (!match || match.status === 'planned') return;
    editing = id;
    draft = match.ends.map(end => [...end]);
    document.getElementById('dialog-title').textContent = `${team(match.a).name} gegen ${team(match.b).name}`;
    document.getElementById('score-error').textContent = '';
    document.getElementById('save-progress').hidden = match.status === 'completed';
    document.getElementById('finish-match').textContent = match.status === 'completed' ? 'Korrektur übernehmen' : 'Begegnung abschließen';
    fields();
    dialog.showModal();
  }
  function notify(message) {
    const toast = document.getElementById('toast');
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.hidden = false;
    toastTimer = setTimeout(() => { toast.hidden = true; }, 5000);
  }
  function save(finish) {
    const match = state.matches.find(m => m.id === editing);
    if (!match) return;
    if ((finish || match.status === 'completed') && !complete(draft)) {
      document.getElementById('score-error').textContent = 'Bitte alle drei Durchgänge erfassen. Ein 0:0 muss ausdrücklich ausgewählt werden.';
      return;
    }
    if (!draft.every(end => validEnd(end) || (end[0] === null && end[1] === null))) return;
    match.ends = draft.map(end => [...end]);
    if (finish) match.status = 'completed';
    dialog.close();
    render();
    const opener = main.querySelector(`[data-edit="${match.id}"]`);
    if (opener) opener.focus({ preventScroll: true });
    notify(finish ? 'Ergebnis in der Vorschau übernommen. Die Tabelle ist aktualisiert.' : 'Zwischenstand in der Vorschau übernommen.');
  }
  document.addEventListener('click', event => {
    const target = event.target.closest('button');
    if (!target || target.disabled) return;
    if (target.dataset.view) {
      view = target.dataset.view;
      render();
      main.focus({ preventScroll: true });
    } else if (target.hasAttribute('data-edit')) openScore(Number(target.dataset.edit));
    else if (target.hasAttribute('data-close')) dialog.close();
    else if (target.hasAttribute('data-end')) {
      const index = Number(target.dataset.end), side = Number(target.dataset.side), value = Number(target.dataset.value);
      draft[index][side] = value;
      if (value > 0 || draft[index][1 - side] === null) draft[index][1 - side] = 0;
      fields();
      document.getElementById('score-error').textContent = '';
      dialog.querySelector(`[data-end="${index}"][data-side="${side}"][data-value="${value}"]`).focus({ preventScroll: true });
    } else if (target.hasAttribute('data-clear')) {
      const index = Number(target.dataset.clear);
      draft[index] = [null, null]; fields();
      dialog.querySelector(`[data-clear="${index}"]`).focus({ preventScroll: true });
    } else if (target.hasAttribute('data-pause')) {
      state.paused = !state.paused; render();
      main.querySelector('[data-pause]').focus({ preventScroll: true });
      notify(state.paused ? 'Turnier in der Vorschau pausiert.' : 'Turnier in der Vorschau fortgesetzt.');
    } else if (target.hasAttribute('data-next') && allDone() && !state.paused && !state.finished) {
      if (state.round === state.roundCount) { state.finished = true; }
      else { state.round++; currentMatches().forEach(m => { m.status = 'live'; }); }
      render(); main.focus({ preventScroll: true });
      notify(state.finished ? 'Das Beispielturnier ist abgeschlossen.' : `Turnierrunde ${state.round} ist gestartet.`);
    } else if (target.hasAttribute('data-reset') && window.confirm('Alle Änderungen in der Vorschau zurücksetzen?')) {
      state = demo(); render(); main.focus({ preventScroll: true }); notify('Beispieldaten zurückgesetzt.');
    }
  });
  document.getElementById('score-form').addEventListener('submit', event => { event.preventDefault(); save(true); });
  document.getElementById('save-progress').addEventListener('click', () => save(false));
  render();
})();

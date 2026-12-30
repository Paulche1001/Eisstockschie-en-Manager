<?php
declare(strict_types=1);
require __DIR__ . '/boot.php';
esm_headers();
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache');
?>
<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#064B86">
  <meta name="description" content="Eisstockturniere beim SSC Trappenberg: aktuelle Spiele, Spielplan und Tabelle live verfolgen.">
  <title>Eisstockturnier · SSC Trappenberg</title>
  <link rel="icon" type="image/svg+xml" sizes="any" href="assets/eisstock-icon.svg">
  <link rel="stylesheet" href="assets/styles.css?v=20">
  <script defer src="assets/app.js?v=18"></script>
  <script defer src="assets/rules-guide.js?v=2"></script>
</head>
<body>
  <a class="skip-link" href="#main">Zum Inhalt</a>
  <header class="hero">
    <svg class="polygons" viewBox="0 0 1440 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path fill="#0874B8" d="M0 0h1440v420H0z"/><path fill="#064B86" d="M0 0h580L330 420H0z"/><path fill="#075c99" d="m580 0 280 420H330z"/><path fill="#0B8ACD" d="m580 0 860 120-580 300z"/><path fill="#097ec0" d="m1440 120-220 300H860z"/><path fill="#064B86" opacity=".55" d="m1440 120 0 300h-220z"/><path fill="#0c92d5" opacity=".45" d="m1000 0 440 120-860-120z"/></svg>
    <div class="shell hero-inner">
      <div class="brand-row">
        <div class="brand"><?php if (is_file(__DIR__ . '/assets/club-logo.svg')): ?><img class="club-logo club-logo-original" src="assets/club-logo.svg" alt="SSC Trappenberg e. V."><?php elseif (is_file(__DIR__ . '/assets/club-logo.png')): ?><img class="club-logo" src="assets/club-logo.png" alt="SSC Trappenberg"><?php else: ?><div class="logo-placeholder" aria-label="Platzhalter für das originale Vereinslogo">LOGO</div><?php endif; ?></div>
        <div class="header-actions">
          <button type="button" class="button button-glass rules-launch" id="rules-launch" aria-haspopup="dialog" aria-controls="rules-dialog"><span class="rules-icon" aria-hidden="true">?</span>Spielregeln</button>
          <button class="button button-glass" data-view="admin">Spielleitung</button>
          <button class="button button-glass" id="logout-button" hidden>Abmelden</button>
        </div>
      </div>
      <div class="hero-title-row"><h1 id="event-title">Eisstockturnier</h1></div>
      <div class="tournament-meta"><span class="status-pill" id="tournament-status">Turnierübersicht</span><span id="team-meta"></span><span id="lane-meta"></span><span id="round-meta"></span></div>
    </div>
  </header>
  <nav class="navigation" aria-label="Turniernavigation"><div class="shell nav-inner"><div class="nav-links"><button data-view="live" aria-current="page">Live-Spiele</button><button data-view="schedule">Spielplan</button><button data-view="table" id="table-nav">Tabelle</button><button data-view="archive">Abgeschlossene Turniere</button></div><span id="connection-status" class="connection-status" role="status" hidden></span></div></nav>
  <div class="shell tournament-picker"><label for="tournament-select">Aktuelle Turniere</label><select id="tournament-select" disabled><option>Turniere werden geladen…</option></select><button class="button button-outline" data-create hidden>Neues Turnier</button></div>
  <p id="page-error" class="shell page-error" role="alert" hidden></p>
  <main id="main" class="shell main" tabindex="-1"><div class="empty-state">Der Turnierstand wird geladen…</div></main>
  <noscript><p class="shell page-error">Bitte JavaScript aktivieren, um Spielstände und Tabellen anzuzeigen.</p></noscript>
  <footer class="shell footer"><strong>SSC Trappenberg e. V.</strong></footer>
  <dialog id="rules-dialog" aria-labelledby="rules-title">
    <header class="dialog-heading rules-heading">
      <h2 id="rules-title">Wie wird gespielt?</h2>
      <button type="button" class="close-button" id="rules-close" aria-label="Spielregeln schließen" autofocus>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false">
          <path d="M6 6l12 12M18 6L6 18"/>
        </svg>
      </button>
    </header>
    <div id="rules-slide" class="rules-slide" tabindex="0" role="region" aria-labelledby="rules-slide-title"></div>
    <footer class="rules-footer">
      <div id="rules-progress" class="rules-progress" role="group" aria-label="Zu einem Slide springen"></div>
      <div class="rules-controls">
        <button type="button" class="button button-outline" id="rules-back">Zurück</button>
        <button type="button" class="button button-yellow" id="rules-next">Weiter</button>
      </div>
      <p class="sr-only" id="rules-status" role="status"></p>
    </footer>
  </dialog>
  <dialog id="score-dialog" aria-labelledby="score-title"><form id="score-form"><div class="dialog-heading"><div><p class="eyebrow">ERGEBNIS ERFASSEN</p><h2 id="score-title">Begegnung</h2></div><button type="button" class="close-button" data-close aria-label="Ergebniseingabe schließen">×</button></div><p id="score-save-status" class="score-save-status" role="status" aria-live="polite"></p><div id="score-fields"></div><p id="score-error" class="error" role="alert"></p><div class="dialog-actions"><button type="button" class="button button-outline" id="save-progress" hidden>Erneut speichern</button><button type="submit" class="button button-yellow" id="finish-match">Begegnung abschließen</button></div></form></dialog>
  <dialog id="manage-dialog" aria-labelledby="manage-title"><form id="manage-form"><div class="dialog-heading"><h2 id="manage-title">Turnier verwalten</h2><button type="button" class="close-button" data-close aria-label="Dialog schließen">×</button></div><div id="manage-fields"></div><p id="manage-error" class="error" role="alert"></p><div class="dialog-actions"><button type="button" class="button button-outline" data-close>Abbrechen</button><button type="submit" class="button button-yellow" id="manage-submit">Speichern</button></div></form></dialog>
  <dialog id="review-dialog" aria-labelledby="review-title">
    <form method="dialog">
      <h2 id="review-title"></h2>
      <ul id="review-list"></ul>
      <div class="dialog-actions"><button type="submit" class="button button-outline" value="cancel">Abbrechen</button><button type="submit" class="button button-yellow" value="yes" id="review-confirm"></button></div>
    </form>
  </dialog>
  <dialog id="order-dialog" aria-labelledby="order-title">
    <form>
      <h2 id="order-title">Gleichstand entscheiden</h2>
      <p>Siege und Punkte sind gleich. Lege die Reihenfolge der betroffenen Teams fest.</p>
      <div id="order-fields"></div><p id="order-error" role="alert" class="error"></p>
      <div class="dialog-actions"><button type="button" class="button button-outline" data-close>Abbrechen</button><button class="button button-yellow">Reihenfolge übernehmen</button></div>
    </form>
  </dialog>
  <dialog id="color-dialog" aria-labelledby="color-title"><div class="dialog-heading"><h2 id="color-title">Teamfarbe</h2><button type="button" class="close-button" data-close aria-label="Farbauswahl schließen">×</button></div><div id="color-options" class="color-options"></div><p id="color-error" class="error" role="alert"></p></dialog>
  <div id="toast" class="toast" role="status" aria-live="polite" hidden></div>
</body>
</html>

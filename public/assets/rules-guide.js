(function () {
  'use strict';

  const launcher = document.getElementById('rules-launch');
  const dialog = document.getElementById('rules-dialog');
  const slide = document.getElementById('rules-slide');
  const back = document.getElementById('rules-back');
  const next = document.getElementById('rules-next');

  function diagram(label, contents, viewBox = '-105 -105 210 210') {
    return `<svg class="rules-diagram" role="img" aria-label="${label}" viewBox="${viewBox}">${contents}</svg>`;
  }

  function target() {
    return `<circle r="94" fill="#0874b8" stroke="#064b86" stroke-width="1.5"/>
      <circle r="75" fill="white"/>
      <circle r="20" fill="#cc3547"/>
      <circle r="5" fill="white"/>`;
  }

  function stock(x, y, team) {
    const [rim, body, grip] = team === 'blue'
      ? ['#073c6c', '#1683cf', '#dcf4ff']
      : ['#7a1526', '#d7374b', '#ffeaed'];
    return `<g transform="translate(${x} ${y})" class="rules-stock rules-stock-${team}">
      <circle r="11" fill="${rim}"/>
      <circle r="8.5" fill="${body}"/>
      <path d="M-5 -3a6 6 0 0 1 5 -3" fill="none" stroke="white" stroke-opacity=".65" stroke-linecap="round"/>
      <circle r="3" fill="${grip}"/>
    </g>`;
  }

  function validityMark(x, y, valid) {
    const symbol = valid ? 'M-4 0l3 3 6-7' : 'M-4 -4l8 8m0-8l-8 8';
    const color = valid ? '#166447' : '#ae2338';
    return `<g transform="translate(${x} ${y})">
      <circle r="10" fill="white" stroke="${color}" stroke-width="1.5"/>
      <path d="${symbol}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    </g>`;
  }

  function numberedMark(x, y, number) {
    return `<g transform="translate(${x} ${y})">
      <circle r="8" fill="white" stroke="#163550" stroke-width="1.2"/>
      <text class="rules-number" y="0.35em">${number}</text>
    </g>`;
  }

  function scoringExample(count, points) {
    const blue = [[-24, -4], [20, 29], [-38, 32]];
    const red = [[43, -42], [-22, -68]];
    const contents = target() + blue.slice(0, count).map(([x, y]) => stock(x, y, 'blue')).join('')
      + red.map(([x, y]) => stock(x, y, 'red')).join('');
    const label = count === 1 ? 'Ein blauer Eisstock liegt' : `${count} blaue Eisstöcke liegen`;
    return `<figure>
      ${diagram(label + ' näher am Mittelpunkt als alle roten Eisstöcke.', contents)}
      <figcaption><strong>${points} Punkte</strong> für Blau</figcaption>
    </figure>`;
  }

  const slides = [
    {
      title: 'Das Ziel',
      content: () => `
        <p>Versuche, deine Eisstöcke möglichst nah am Mittelpunkt der Zielscheibe zu platzieren. Dabei darfst du auch andere Eisstöcke verschieben oder aus der Zielscheibe schießen.</p>
        <div class="rules-art">${diagram('Ein blauer Eisstock gleitet in Richtung Mittelpunkt. Ein roter Eisstock liegt bereits auf der Zielscheibe.', target() + stock(-45, -26, 'red') + `
          <path d="M148 68L32 14" stroke="#526d80" stroke-width="1.6" stroke-dasharray="4 5" fill="none"/>
          <path d="M42 13L32 14l6 8" stroke="#163550" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
          <g class="rules-glide">${stock(32, 14, 'blue')}</g>`, '-110 -110 282 220')}</div>
        <p class="rules-note">Die Ringe dienen der Orientierung. Für die Punkte zählt der Abstand zum Mittelpunkt.</p>`
    },
    {
      title: 'So läuft ein Satz ab',
      content: () => `
        <ul class="rules-steps">
          <li>Jede Mannschaft spielt vier Eisstöcke pro Satz.</li>
          <li>Die Mannschaften spielen immer abwechselnd.</li>
          <li>Im ersten Satz beginnt das erstgenannte Team.</li>
          <li>Nach jedem Satz wechselt das Startrecht.</li>
        </ul>
        <div class="rules-art rules-sequence">${diagram('Acht Würfe in der Reihenfolge Blau, Rot, Blau, Rot, Blau, Rot, Blau, Rot.', Array.from({ length: 8 }, (_, i) => {
          const x = 20 + i * 40;
          return stock(x, 20, i % 2 === 0 ? 'blue' : 'red') + `<text class="rules-number" x="${x}" y="48">${i + 1}</text>`;
        }).join(''), '0 0 320 58')}</div>`
    },
    {
      title: 'Welche Eisstöcke zählen?',
      content: () => `
        <p>Ein Eisstock zählt nur, wenn er vollständig innerhalb der Zielscheibe liegt.</p>
        <div class="rules-art">${diagram('Der blaue Eisstock liegt ganz innerhalb der Begrenzung und zählt. Die roten Eisstöcke liegen auf der Begrenzung oder außerhalb und zählen nicht.', target()
          + stock(-35, 23, 'blue') + validityMark(-53, 41, true)
          + stock(89, -29, 'red') + validityMark(114, -29, false)
          + stock(108, 57, 'red') + validityMark(133, 57, false), '-110 -110 264 220')}</div>`
    },
    {
      title: 'Die Punktevergabe',
      content: () => `
        <p>Nur die Mannschaft, deren Eisstock am nächsten zum Mittelpunkt liegt, erhält Punkte.</p>
        <p>Es zählen ihre Eisstöcke, die näher liegen als der beste gegnerische Eisstock.</p>
        <div class="rules-examples">${scoringExample(1, 3)}${scoringExample(2, 5)}${scoringExample(3, 6)}</div>
        <dl class="rules-scoring">
          <div><dt>1 Eisstock</dt><dd>3 Punkte</dd></div>
          <div><dt>2 Eisstöcke</dt><dd>5 Punkte (3 + 2)</dd></div>
          <div><dt>3 Eisstöcke</dt><dd>6 Punkte (3 + 2 + 1)</dd></div>
          <div><dt>4 Eisstöcke</dt><dd>Weiterhin 6 Punkte</dd></div>
        </dl>`
    },
    {
      title: 'Auf den Abstand kommt es an!',
      content: () => {
        const positions = [[-23, -8, 'blue'], [16, -43, 'red'], [54, 22, 'blue']];
        const lines = positions.map(([x, y]) => `<line x2="${x}" y2="${y}"/>`).join('');
        const stocks = positions.map(([x, y, team], i) => stock(x, y, team) + numberedMark(x + (i === 0 ? -17 : 17), y - 11, i + 1)).join('');
        return `<div class="rules-art">${diagram('Der nächste Eisstock ist blau, der zweitnächste rot und der drittnächste blau. Gestrichelte Linien zeigen die Abstände zum Mittelpunkt.', target()
          + `<g fill="none" stroke="#42617a" stroke-width="1.4" stroke-dasharray="3 3">${lines}</g><circle r="4" fill="white"/>` + stocks)}</div>
          <p class="rules-result">Blau <strong>3:0</strong> Rot</p>
          <p>Obwohl Blau zwei Eisstöcke auf der Zielscheibe hat, erhält Blau nur 3 Punkte. Der rote Eisstock liegt näher als der zweite blaue Eisstock.</p>
          <p class="rules-note">Sind keine gültigen Eisstöcke vorhanden oder liegen die besten Eisstöcke beider Teams exakt gleich weit vom Mittelpunkt entfernt, endet der Satz 0:0. Bei unklaren Abständen wird nachgemessen.</p>`;
      }
    },
    {
      title: 'Wer gewinnt?',
      content: () => `
        <p>Die Punkte aus allen gespielten Sätzen werden addiert. Die Mannschaft mit den meisten Gesamtpunkten gewinnt.</p>
        <table class="rules-results">
          <caption class="sr-only">Beispielergebnis nach drei Sätzen</caption>
          <thead><tr><th scope="col">Satz</th><th scope="col" class="rules-blue-text">Blau</th><th scope="col" class="rules-red-text">Rot</th></tr></thead>
          <tbody>
            <tr><th scope="row">Satz 1</th><td>3</td><td>0</td></tr>
            <tr><th scope="row">Satz 2</th><td>0</td><td>5</td></tr>
            <tr><th scope="row">Satz 3</th><td>6</td><td>0</td></tr>
          </tbody>
          <tfoot><tr><th scope="row">Gesamt</th><td class="rules-winning-total">9</td><td>5</td></tr></tfoot>
        </table>
        <p class="rules-result rules-winner">Blau gewinnt <strong>9:5</strong></p>`
    }
  ];

  let index = 0;
  const dots = slides.map(({ title }, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', `Slide ${i + 1} von ${slides.length} – ${title}`);
    button.addEventListener('click', () => showSlide(i));
    return button;
  });
  document.getElementById('rules-progress').append(...dots);

  function showSlide(position) {
    if (position < 0 || position >= slides.length) return;
    index = position;
    const current = slides[index];
    slide.innerHTML = `<h3 id="rules-slide-title">${current.title}</h3>${current.content()}`;
    slide.scrollTop = 0;
    back.disabled = index === 0;
    next.textContent = index === slides.length - 1 ? 'Verstanden' : 'Weiter';
    dots.forEach((dot, i) => {
      if (i === index) dot.setAttribute('aria-current', 'step');
      else dot.removeAttribute('aria-current');
    });
    document.getElementById('rules-status').textContent = `Slide ${index + 1} von ${slides.length} – ${current.title}`;
  }

  launcher.addEventListener('click', () => {
    if (dialog.open) return;
    showSlide(0);
    dialog.showModal();
  });
  document.getElementById('rules-close').addEventListener('click', () => dialog.close());
  back.addEventListener('click', () => {
    showSlide(index - 1);
    if (back.disabled) next.focus({ preventScroll: true });
  });
  next.addEventListener('click', () => {
    if (index === slides.length - 1) dialog.close();
    else showSlide(index + 1);
  });

  dialog.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!direction) return;
    event.preventDefault();
    showSlide(index + direction);
    if (back.disabled && event.target === back) next.focus({ preventScroll: true });
  });

  let swipeStart = null;
  slide.addEventListener('touchstart', event => {
    swipeStart = event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  slide.addEventListener('touchend', event => {
    const start = swipeStart;
    swipeStart = null;
    if (!start || event.touches.length) return;
    const end = Array.from(event.changedTouches).find(touch => touch.identifier === start.identifier);
    if (!end) return;
    const dx = end.clientX - start.clientX;
    const dy = end.clientY - start.clientY;
    if (Math.abs(dx) >= 50 && Math.abs(dx) >= 1.5 * Math.abs(dy)) showSlide(index + (dx < 0 ? 1 : -1));
  }, { passive: true });
  slide.addEventListener('touchcancel', () => { swipeStart = null; });
  dialog.addEventListener('close', () => { swipeStart = null; });
})();

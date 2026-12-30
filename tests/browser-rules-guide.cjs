'use strict';
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { withBrowser } = require('./browser-tools.cjs');

const root = path.resolve(__dirname, '..');
const php = process.env.PHP_PATH || path.join(root, '.qa/runtime/php/php.exe');
const html = execFileSync(php, ['public/index.php'], { cwd: root, encoding: 'utf8' });
let posts = 0;
let livePoints = null;
const stats = { teams: [], matches: [], rounds: [], standings: [], bracket: [], placements: [], tournaments: [], archives: [] };
const archived = { id: 1, name: 'Archivcup', event_date: '2026-12-19', status: 'completed', mode: 'round_robin', scores_hidden: false };
const running = { ...archived, id: 2, name: 'Live-Cup', status: 'running', lane_count: 1, current_round: 1, ends_per_match: 1 };
const types = { 'app.js': 'text/javascript', 'rules-guide.js': 'text/javascript', 'styles.css': 'text/css', 'club-logo.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1');
  if (request.method !== 'GET') posts++;
  if (url.pathname === '/cup/') {
    response.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self'; img-src 'self' data:");
    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    return response.end(html);
  }
  if (url.pathname === '/cup/api/index.php') {
    response.setHeader('Content-Type', 'application/json');
    if (url.searchParams.get('action') === 'session') return response.end('{"user":null,"csrf":"","setupRequired":false}');
    if (livePoints !== null) {
      return response.end(JSON.stringify({
        ...stats,
        tournament: running,
        tournaments: [running],
        teams: [{ id: 1, name: 'Blau' }, { id: 2, name: 'Rot' }],
        rounds: [{ number: 1, status: 'running' }],
        matches: [{ id: 1, a: 1, b: 2, round: 1, lane: 1, status: 'live', ends: [[livePoints, 0]], startingTeam: 1 }]
      }));
    }
    return response.end(JSON.stringify({ ...stats, archives: [archived], tournament: url.searchParams.has('id') ? archived : null }));
  }
  const file = url.pathname.substring('/cup/assets/'.length);
  if (url.pathname.startsWith('/cup/assets/') && Object.hasOwn(types, file)) {
    response.setHeader('Content-Type', types[file]);
    return response.end(readFileSync(path.join(root, 'public/assets', file)));
  }
  response.writeHead(404).end();
});

async function run() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/cup/`;
  try {
    await withBrowser(async ({ newPage, errors }) => {
      const page = await newPage();
      const open = '#rules-dialog[open]';
      const showing = n => page.wait(`document.querySelector('#rules-progress button:nth-child(${n})')?.getAttribute('aria-current')==='step'`);
      const go = n => page.click(`#rules-progress button:nth-child(${n})`);
      const key = async keyName => {
        const event = { key: keyName, code: keyName, windowsVirtualKeyCode: { Escape: 27, ArrowRight: 39 }[keyName] };
        await page.command('Input.dispatchKeyEvent', { ...event, type: 'keyDown' });
        await page.command('Input.dispatchKeyEvent', { ...event, type: 'keyUp' });
      };

      await page.viewport(1366, 768);
      for (const [route, heading] of [
        ['', '.empty-state button'], ['?ansicht=schedule', '.empty-state button'], ['?ansicht=table', '.empty-state button'],
        ['?ansicht=archive', '.archive-card'], ['?ansicht=archive-detail&turnier=1', '.archive-detail-context']
      ]) {
        await page.navigate(base + route);
        await page.wait(`document.querySelector(${JSON.stringify(heading)})`);
        assert.ok(await page.evaluate("!document.querySelector('#rules-dialog').open && document.querySelector('#rules-launch').nextElementSibling.matches('[data-view=admin]')"));
        const url = await page.evaluate('location.href');
        await page.click('#rules-launch');
        await showing(1);
        assert.ok(await page.evaluate(`(() => {
          const r = document.querySelector('${open}').getBoundingClientRect();
          return r.width < innerWidth && Math.abs(r.x + r.width / 2 - innerWidth / 2) <= 1
            && Math.abs(r.y + r.height / 2 - innerHeight / 2) <= 1;
        })()`));
        await page.click('#rules-close');
        assert.equal(await page.evaluate('location.href'), url);
      }

      await page.click('#rules-launch');
      await showing(1);
      assert.ok(await page.evaluate(`(() => {
        const button = document.querySelector('#rules-close').getBoundingClientRect();
        const icon = document.querySelector('#rules-close svg').getBoundingClientRect();
        return button.width === button.height
          && Math.abs(button.left + button.width / 2 - icon.left - icon.width / 2) < .5
          && Math.abs(button.top + button.height / 2 - icon.top - icon.height / 2) < .5;
      })()`));
      assert.equal(await page.evaluate("getComputedStyle(document.querySelector('.rules-glide')).animationName"), 'rules-glide');
      await page.command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      assert.equal(await page.evaluate("getComputedStyle(document.querySelector('.rules-glide')).animationName"), 'none');
      await page.click('#rules-next');
      await showing(2);
      assert.deepEqual(await page.evaluate("Array.from(document.querySelectorAll('.rules-stock'), g => g.classList.contains('rules-stock-blue'))"), [true, false, true, false, true, false, true, false]);
      await key('ArrowRight');
      await showing(3);

      const distances = `svg => Array.from(svg.querySelectorAll('.rules-stock'), g => {
        const { e, f } = g.transform.baseVal.getItem(0).matrix;
        return { blue: g.classList.contains('rules-stock-blue'), radius: Math.hypot(e,f) };
      })`;
      const validity = await page.evaluate(`(${distances})(document.querySelector('.rules-diagram')).map(({radius}) => [radius+11 < 94,radius-11 > 94])`);
      assert.deepEqual(validity, [[true, false], [false, false], [false, true]]);
      await go(4);
      await showing(4);
      const scores = await page.evaluate(`Array.from(document.querySelectorAll('.rules-examples svg'), svg => {
        const stocks = (${distances})(svg);
        const nearestRed = Math.min(...stocks.filter(stock => !stock.blue).map(stock => stock.radius));
        return stocks.filter(stock => stock.blue && stock.radius < nearestRed).length;
      })`);
      assert.deepEqual(scores, [1, 2, 3]);
      assert.ok(await page.evaluate("document.querySelector('#rules-slide').scrollHeight <= document.querySelector('#rules-slide').clientHeight + 1"));
      await page.screenshot('rules-desktop-points.png');
      await go(5);
      const distanceOrder = await page.evaluate(`(${distances})(document.querySelector('.rules-diagram')).sort((a,b) => a.radius-b.radius).map(stock => stock.blue)`);
      assert.deepEqual(distanceOrder, [true, false, true]);
      await page.click('#rules-next');
      await showing(6);
      assert.equal(await page.evaluate("document.querySelector('#rules-next').textContent"), 'Verstanden');
      assert.deepEqual(await page.evaluate("Array.from(document.querySelectorAll('.rules-results td'), cell => cell.textContent)"), ['3','0','0','5','6','0','9','5']);
      await page.click('#rules-next');
      assert.equal(await page.evaluate(`Boolean(document.querySelector('${open}'))`), false);
      await page.click('#rules-launch');
      await showing(1);
      await key('Escape');
      await page.wait("!document.getElementById('rules-dialog').open");

      await page.navigate(base);
      await page.wait("document.querySelector('.empty-state button')");
      await page.command('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      for (const [width, height] of [[320,568], [390,844], [844,390]]) {
        await page.viewport(width, height);
        assert.ok(await page.evaluate(`(() => {
          const button = document.querySelector('#rules-launch');
          const a = button.getBoundingClientRect(), b = button.nextElementSibling.getBoundingClientRect();
          return a.right <= b.left && a.top === b.top && b.right <= innerWidth;
        })()`));
        await page.click('#rules-launch');
        for (let i = 1; i <= 6; i++) {
          await go(i);
          await showing(i);
          assert.ok(await page.evaluate(`(() => {
            const slide = document.querySelector('#rules-slide');
            const dialog = document.querySelector('${open}');
            const box = dialog.getBoundingClientRect();
            const fullscreen = box.width === innerWidth && box.height === innerHeight;
            return fullscreen && slide.clientHeight > 30 && slide.scrollWidth <= slide.clientWidth
              && dialog.querySelector('.rules-footer').getBoundingClientRect().bottom <= innerHeight+1
              && document.querySelector('#rules-close').getBoundingClientRect().top >= 0;
          })()`), `Slide ${i} in ${width} × ${height}`);
        }
        await page.click('#rules-close');
      }

      await page.viewport(390, 844);
      await page.click('#rules-launch');
      await showing(1);
      async function swipe(from, to) {
        for (const [type, touchPoints] of [
          ['touchStart', [{ x: from[0], y: from[1] }]],
          ['touchMove', [{ x: to[0], y: to[1] }]],
          ['touchEnd', []]
        ]) await page.command('Input.dispatchTouchEvent', { type, touchPoints });
      }
      await swipe([300,200], [90,204]);
      await showing(2);
      await swipe([90,200], [300,204]);
      await showing(1);
      await go(4);
      await swipe([200,410], [204,190]);
      await showing(4);
      await page.wait("document.querySelector('#rules-slide').scrollTop > 0");
      await go(5);
      assert.equal(await page.evaluate("document.querySelector('#rules-slide').scrollTop"), 0);
      await page.screenshot('rules-mobile-distance.png');

      livePoints = 3;
      await page.navigate(base);
      await page.wait("document.querySelector('.score')?.textContent==='3:0'");
      await page.click('#rules-launch');
      await go(4);
      livePoints = 5;
      await page.wait("document.querySelector('.score')?.textContent==='5:0'");
      await showing(4);
      assert.ok(await page.evaluate("document.getElementById('rules-dialog').open"));
      assert.deepEqual(errors, []);
      assert.equal(posts, 0);
    });
    console.log('Spielregeln im Browser geprüft: öffentliche Ansichten, sechs Slides, Wertungsabstände, Tastatur, Wischgesten und mobile Darstellung.');
  } finally {
    server.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });

'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validEnd, complete, totals, standings, demo } = require('../entwurf/assets/rules.js');

test('ausschließlich bestätigte Punktepaare sind gültig', () => {
  const validPairs = new Set(['0:0', '3:0', '5:0', '6:0', '0:3', '0:5', '0:6']);
  for (let a = -1; a <= 7; a++) for (let b = -1; b <= 7; b++) {
    assert.equal(validEnd([a, b]), validPairs.has(`${a}:${b}`), `${a}:${b}`);
  }
  for (const value of [[null, null], [0, null], ['3', 0], [0, NaN], [0, 0, 0], null]) assert.equal(validEnd(value), false);
});

test('ein leeres Ergebnis ist kein Nullergebnis; genau drei Durchgänge erforderlich', () => {
  assert.equal(complete([[0, 0], [0, 0], [null, null]]), false);
  assert.equal(complete([[0, 0], [0, 0], [0, 0]]), true);
  assert.equal(complete([[0, 0], [0, 0]]), false);
  assert.deepEqual(totals([[6, 0], [0, 5], [3, 0]]), [9, 5]);
});

test('Gesamtpunktzahl gewinnt, nicht die Anzahl gewonnener Durchgänge', () => {
  const teams = [{ id: 1, name: 'A' }, { id: 2, name: 'B' }];
  const rows = standings(teams, [{ a: 1, b: 2, status: 'completed', ends: [[5, 0], [0, 3], [0, 3]] }]);
  assert.equal(rows[0].id, 2);
  assert.equal(rows[0].wins, 1);
  assert.equal(rows[0].points, 6);
  assert.equal(rows[1].wins, 0);
});

test('Unentschieden gibt beiden Punkte, aber keinen Sieg und denselben Platz', () => {
  const teams = [{ id: 1, name: 'A' }, { id: 2, name: 'B' }];
  const rows = standings(teams, [{ a: 1, b: 2, status: 'completed', ends: [[6, 0], [0, 3], [0, 3]] }]);
  assert.deepEqual(rows.map(r => [r.played, r.wins, r.points, r.rank]), [[1, 0, 6, 1], [1, 0, 6, 1]]);
});

test('Live-Ergebnisse zählen nicht; Korrekturen berechnen Siege und Punkte neu', () => {
  const teams = [{ id: 1, name: 'A' }, { id: 2, name: 'B' }];
  const match = { a: 1, b: 2, status: 'live', ends: [[6, 0], [6, 0], [6, 0]] };
  assert.deepEqual(standings(teams, [match]).map(r => r.played), [0, 0]);
  match.status = 'completed';
  assert.equal(standings(teams, [match])[0].id, 1);
  match.ends = [[0, 5], [0, 3], [0, 0]];
  const rows = standings(teams, [match]);
  assert.equal(rows[0].id, 2);
  assert.equal(rows[0].wins, 1);
  assert.equal(rows[0].points, 8);
  assert.equal(rows[1].wins, 0);
  assert.equal(rows[1].points, 0);
});

test('Siege haben Vorrang vor Gesamtpunkten; Gleichplatzierte werden gleich behandelt', () => {
  const teams = [0, 1, 2, 3].map(id => ({ id, name: String(id) }));
  const matches = [
    { a: 0, b: 2, status: 'completed', ends: [[3, 0], [0, 0], [0, 0]] },
    { a: 1, b: 3, status: 'completed', ends: [[3, 0], [0, 0], [0, 0]] },
    { a: 2, b: 3, status: 'completed', ends: [[6, 0], [0, 3], [0, 3]] }
  ];
  assert.deepEqual(standings(teams, matches).map(r => [r.id, r.wins, r.points, r.rank]), [[0, 1, 3, 1], [1, 1, 3, 1], [2, 0, 6, 3], [3, 0, 6, 3]]);
});

test('fester Beispielplan enthält alle Paarungen genau einmal und keine Bahn- oder Teamkonflikte', () => {
  const state = demo();
  assert.equal(state.matches.length, state.teams.length * (state.teams.length - 1) / 2);
  const pairs = new Set();
  for (let round = 1; round <= state.roundCount; round++) {
    const teams = new Set(), lanes = new Set();
    const matches = state.matches.filter(m => m.round === round);
    assert.ok(matches.length <= state.lanes);
    for (const match of matches) {
      const key = [match.a, match.b].sort().join(':');
      assert.ok(!pairs.has(key)); pairs.add(key);
      assert.ok(!teams.has(match.a)); assert.ok(!teams.has(match.b));
      teams.add(match.a); teams.add(match.b);
      assert.ok(!lanes.has(match.lane)); lanes.add(match.lane);
    }
  }
  assert.deepEqual(standings(state.teams, state.matches).map(r => r.rank), [1, 1, 3, 3, 5, 5]);
});

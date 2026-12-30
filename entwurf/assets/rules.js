(function (root) {
  'use strict';
  const allowed = [0, 3, 5, 6];
  function validEnd(end) {
    return Array.isArray(end) && end.length === 2 &&
      end.every(value => Number.isInteger(value) && allowed.includes(value)) &&
      (end[0] === 0 || end[1] === 0);
  }
  function complete(ends) {
    return Array.isArray(ends) && ends.length === 3 && ends.every(validEnd);
  }
  function totals(ends) {
    return ends.reduce((sum, end) => {
      if (validEnd(end)) { sum[0] += end[0]; sum[1] += end[1]; }
      return sum;
    }, [0, 0]);
  }
  function standings(teams, matches) {
    const rows = teams.map(team => ({ ...team, played: 0, wins: 0, points: 0 }));
    const byId = new Map(rows.map(row => [row.id, row]));
    for (const match of matches) {
      if (match.status !== 'completed') continue;
      if (!complete(match.ends)) throw new Error('Abgeschlossene Begegnung ist unvollständig.');
      const a = byId.get(match.a), b = byId.get(match.b);
      if (!a || !b || a === b) throw new Error('Ungültige Teampaarung.');
      const score = totals(match.ends);
      a.played++; b.played++;
      a.points += score[0]; b.points += score[1];
      if (score[0] > score[1]) a.wins++;
      if (score[1] > score[0]) b.wins++;
    }
    rows.sort((a, b) => b.wins - a.wins || b.points - a.points || a.name.localeCompare(b.name, 'de'));
    rows.forEach((row, index) => {
      const previous = rows[index - 1];
      row.rank = previous && previous.wins === row.wins && previous.points === row.points ? previous.rank : index + 1;
    });
    return rows;
  }
  function demo() {
    const names = ['Stockfreunde', 'Die Eisbrecher', 'SSC Blau', 'SSC Gelb', 'Team Bergblick', 'Die Stockschützen'];
    const teams = names.map((name, id) => ({ id, name }));
    const rounds = [
      [[0, 5], [1, 4]], [[2, 3]], [[0, 4], [5, 3]], [[1, 2]],
      [[0, 3], [4, 2]], [[5, 1]], [[0, 2], [3, 1]], [[4, 5]],
      [[0, 1], [2, 5]], [[3, 4]]
    ];
    let id = 0;
    const matches = rounds.flatMap((pairs, index) => pairs.map(([a, b], lane) => ({
      id: ++id, a, b, round: index + 1, lane: lane + 1,
      status: index < 2 ? 'completed' : index === 2 ? 'live' : 'planned',
      ends: index === 0 ? [[6, 0], [0, 3], [3, 0]] : index === 1 ? [[6, 0], [0, 3], [0, 3]] :
        index === 2 && lane === 0 ? [[3, 0], [0, 6], [null, null]] :
        index === 2 ? [[0, 5], [null, null], [null, null]] : [[null, null], [null, null], [null, null]]
    })));
    return { teams, matches, round: 3, roundCount: rounds.length, lanes: 2, paused: false };
  }
  const api = { allowed, validEnd, complete, totals, standings, demo };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SSC = api;
})(typeof window !== 'undefined' ? window : globalThis);

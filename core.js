// Change-ringing core: place notation, methods, touches, truth. Works in browser and node.
(function (root) {
  'use strict';

  // ---- place notation ----
  // "x" or "-" = cross (no places). Digits = places made. '.' separates. ',' separates symmetric sections.
  // 'A'..: 0=10, E=11, T=12. We support up to 8 bells here but handle chars generally.
  const CH = '1234567890ET';
  function tokens(s) {
    const out = []; let cur = '';
    for (const c of s) {
      if (c === 'x' || c === 'X' || c === '-') { if (cur) out.push(cur); cur = ''; out.push('x'); }
      else if (c === '.') { if (cur) out.push(cur); cur = ''; }
      else cur += c;
    }
    if (cur) out.push(cur);
    return out;
  }
  function tokToPlaces(t) {
    if (t === 'x') return [];
    return [...t].map(c => CH.indexOf(c) + 1);
  }
  // parse into array of arrays of places (1-based)
  function parsePN(str) {
    str = str.replace(/\s+/g, '');
    if (str[0] === '&') {
      const parts = str.slice(1).split(',');
      const sym = tokens(parts[0]).map(tokToPlaces);
      const out = sym.concat(sym.slice(0, -1).reverse());
      for (const p of parts.slice(1)) out.push(...tokens(p).map(tokToPlaces));
      return out;
    }
    const secs = str.split(',').map(s => s.trim());
    const out = [];
    for (const sec of secs) {
      const el = tokens(sec).map(tokToPlaces);
      if (secs.length > 1 && !sec.startsWith('&')) {
        // symmetric section
        const full = el.concat(el.slice(0, -1).reverse());
        out.push(...full);
      } else out.push(...el);
    }
    return out;
  }
  function applyChange(row, places, n) {
    const r = row.slice();
    const set = new Set(places);
    let i = 0;
    while (i < n) {
      if (set.has(i + 1)) { i++; continue; }
      if (i + 1 < n && !set.has(i + 2)) { const t = r[i]; r[i] = r[i + 1]; r[i + 1] = t; i += 2; }
      else i++;
    }
    return r;
  }
  function validChange(places, n) {
    // gaps between places must be even-sized
    const set = new Set(places);
    let run = 0;
    for (let i = 1; i <= n; i++) {
      if (set.has(i)) { if (run % 2) return false; run = 0; } else run++;
    }
    return run % 2 === 0;
  }

  // ---- methods ----
  // callAt: index inside the lead of the change the call modifies.
  const METHODS = [
    { id: 'rounds6', name: 'Rounds', stage: 6, pn: '123456', practice: true, calls: false,
      blurb: 'No changes at all: six bells ringing 1 2 3 4 5 6 over and over. Start here to feel the rhythm, the handstroke gap and the timing window.' },
    { id: 'hunt5', name: 'Plain Hunt Doubles', stage: 5, pn: '5.1.5.1.5.1.5.1.5.1', calls: false,
      blurb: 'Where every ringer starts. Everybody hunts: up to the back, then down to the front, never stopping. Five bells, a course of ten changes.' },
    { id: 'hunt6', name: 'Plain Hunt Minor', stage: 6, pn: 'x16x16x16x16x16x16', calls: false,
      blurb: 'The same weave on six bells. Look for your bell in the line: a straight diagonal run, a pause at the back or front, then back again.' },
    { id: 'pbmin', name: 'Plain Bob Minimus', stage: 4, pn: 'x14x14,12', callAt: 'end', bob: [1, 4], single: [1, 2, 3, 4],
      blurb: 'Four bells and the simplest of all methods. The treble hunts; the others dodge in pairs. Twenty-four rows, and every one different.' },
    { id: 'pbdoub', name: 'Plain Bob Doubles', stage: 5, pn: '5.1.5.1.5,125', callAt: 'end', bob: [1, 4, 5], single: [1, 2, 5],
      blurb: 'The method most ringers learn first. Treble hunts; the rest hunt, dodge, and make the long “places” at the back. Bobs and singles turn a 40-row course into a touch of 120.' },
    { id: 'grandsire5', name: 'Grandsire Doubles', stage: 5, pn: '3,1.5.1.5.1', callAt: 'start', bob: [1], single: [1, 2, 3],
      blurb: 'Older than Plain Bob and odder: no bell is in charge. The calls land right at the start of the lead. Said to be the first method ever written down properly (1650).' },
    { id: 'pbminor', name: 'Plain Bob Minor', stage: 6, pn: 'x16x16x16,12', callAt: 'end', bob: [1, 4], single: [1, 2, 3, 4],
      blurb: 'Six bells and the classic ring of a village church. Twelve changes to a lead, five leads to a plain course of 60.' },
    { id: 'pbtrip', name: 'Plain Bob Triples', stage: 7, pn: '7.1.7.1.7.1.7,127', callAt: 'end', bob: [1, 4, 7], single: [1, 2, 3, 6, 7],
      blurb: 'Seven bells, with the tenor covering behind. Fourteen changes to a lead, a plain course of 84. Hard to keep your place.' },
    { id: 'pbmajor', name: 'Plain Bob Major', stage: 8, pn: 'x18x18x18x18,12', callAt: 'end', bob: [1, 4], single: [1, 2, 3, 4],
      blurb: 'The full octave: eight bells in the major scale. Sixteen changes to a lead, 112 to a plain course. The summit of this tower.' }
    ,
    { id: 'cammin', name: 'Cambridge Surprise Minor', stage: 6, pn: 'x36x14x12x36x14x56,12', callAt: 'end', bob: [1, 4], single: [1, 2, 3, 4],
      blurb: 'A famous “Surprise” method: the treble weaves in and out and every bell makes places in every row. Twenty-four rows a lead, 120 in a plain course. Ring-only: it is a test of memory.' },
    { id: 'cammajor', name: 'Cambridge Surprise Major', stage: 8, pn: 'x38x14x1258x36x14x58x16x78,12', callAt: 'end', bob: [1, 4], single: [1, 2, 3, 4],
      blurb: 'The most rung Surprise method in the world. Thirty-two rows to the lead, 224 to the plain course. If you can ring this you can ring in most towers on earth.' }
  ];

  function buildMethod(m) {
    const n = m.stage;
    const seq = parsePN(m.pn);
    const lead = seq.slice();
    const callIdx = m.callAt === 'start' ? 0 : lead.length - 1;
    return Object.assign({}, m, { lead, callIdx, n, leadLen: lead.length });
  }
  const BUILT = {};
  METHODS.forEach(m => { BUILT[m.id] = buildMethod(m); });

  function rounds(n) { return Array.from({ length: n }, (_, i) => i + 1); }
  const key = r => r.join('');
  function isRounds(r) { for (let i = 0; i < r.length; i++) if (r[i] !== i + 1) return false; return true; }

  // generate the rows of a touch.
  // calls: array indexed by lead number, each ''|'b'|'s'. Stops when rounds recurs (at any row, true ringers stop at rounds)
  // or when the calls list is exhausted (plus finishing the lead) with `runOut` leads after last, until round.
  // Returns {rows, callsAt:[{row, lead, type}], came: bool(round), falseAt: index|-1, leads}
  function generate(m, calls, opts) {
    opts = opts || {};
    const n = m.n;
    const maxLeads = opts.maxLeads || (calls.length + (opts.extra == null ? 0 : opts.extra));
    let row = rounds(n);
    const rows = [row];
    const seen = new Map(); seen.set(key(row), 0);
    let falseAt = -1, came = false;
    const callsAt = [];
    let lead = 0;
    outer:
    while (lead < Math.max(maxLeads, 1)) {
      const call = calls[lead] || '';
      for (let i = 0; i < m.leadLen; i++) {
        let pl = m.lead[i];
        if (i === m.callIdx && call === 'b') pl = m.bob;
        else if (i === m.callIdx && call === 's') pl = m.single;
        if (i === m.callIdx && call) callsAt.push({ row: rows.length - (m.callAt === 'start' ? 0 : 0), lead, type: call });
        row = applyChange(row, pl, n);
        rows.push(row);
        const k = key(row);
        if (isRounds(row)) { came = true; break outer; }
        if (seen.has(k)) { if (falseAt < 0) falseAt = rows.length - 1; }
        else seen.set(k, rows.length - 1);
      }
      lead++;
    }
    return { rows, callsAt, came, falseAt, leads: lead, length: rows.length - 1 };
  }

  // lengths of plain course
  function plainCourse(m) {
    const calls = new Array(40).fill('');
    return generate(m, calls, { maxLeads: 40 });
  }

  // DFS to find a true touch that comes round with row count in [minRows,maxRows]
  function findTouch(m, minRows, maxRows, budget) {
    budget = budget || 400000;
    const n = m.n;
    let nodes = 0;
    const calls = [];
    let found = null;
    const startRow = rounds(n);
    function rec(row, seen, len, lead) {
      if (found || nodes > budget) return;
      for (const c of ['', 'b', 's']) {
        if (c && !m.bob) continue;
        calls[lead] = c;
        let r = row, ok = true, cameRound = false;
        const added = [];
        let l = len;
        for (let i = 0; i < m.leadLen; i++) {
          let pl = m.lead[i];
          if (i === m.callIdx && c === 'b') pl = m.bob; else if (i === m.callIdx && c === 's') pl = m.single;
          r = applyChange(r, pl, n); l++; nodes++;
          const k = key(r);
          if (isRounds(r)) { cameRound = true; break; }
          if (seen.has(k)) { ok = false; break; }
          seen.add(k); added.push(k);
        }
        if (ok && cameRound) {
          if (l >= minRows && l <= maxRows) { found = calls.slice(0, lead + 1); }
        } else if (ok && l < maxRows) {
          rec(r, seen, l, lead + 1);
        }
        for (const k of added) seen.delete(k);
        if (found) return;
        calls.length = lead;
      }
    }
    rec(startRow, new Set([key(startRow)]), 0, 0);
    return found;
  }

  // call-name helper
  function leadName(m, lead) { return lead + 1; }

  const api = { parsePN, applyChange, validChange, METHODS, BUILT, generate, plainCourse, findTouch, rounds, isRounds, key };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Core = api;
})(typeof self !== 'undefined' ? self : this);

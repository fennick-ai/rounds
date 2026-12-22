(function () {
  'use strict';
  const C = Core, A = Audio2;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const TEMPOS = [['Slow', 0.36], ['Steady', 0.28], ['Brisk', 0.22]];
  const TARGETS = { pbdoub: 120, grandsire5: 60, pbminor: 120, pbtrip: 200, pbmajor: 200 };
  const COMPOSE_OK = id => !!TARGETS[id];
  const MAXLEADS = 40, CELLS = 36;
  const BLUE = '#5aa0ff', BRASS = '#d4a24a', ROPE = '#b2402f';

  // ---------- persistence ----------
  let save = { best: {}, comps: {}, done: {}, opts: { line: true, voice: true, tempo: 1 } };
  try { const s = JSON.parse(localStorage.getItem('rounds.v1')); if (s) save = Object.assign(save, s); } catch (e) {}
  const persist = () => { try { localStorage.setItem('rounds.v1', JSON.stringify(save)); } catch (e) {} };

  const S = { id: 'hunt5', bell: 1, tempo: save.opts.tempo || 1, touch: 'plain', line: save.opts.line !== false, voice: save.opts.voice !== false };
  const M = () => C.BUILT[S.id];

  // ---------- screens ----------
  let currentScreen = 'home';
  function show(name) {
    currentScreen = name;
    $$('.screen').forEach(s => s.classList.toggle('active', s.id === name));
    window.scrollTo(0, 0);
    if (name === 'home') { refreshHome(); heroLoop(); }
  }
  document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); show(g.dataset.go); } });
  $('#aboutLink').onclick = e => { e.preventDefault(); show('about'); };

  // ---------- diagrams ----------
  function fitCanvas(cv, cssW, cssH) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
    cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px';
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); return c;
  }
  // rows: array of rows; traces: [{bell,color,width}]
  function drawDiagram(cv, rows, n, traces, o) {
    o = o || {};
    const cw = o.cw || 26, rh = o.rh || 18;
    const W = n * cw + 20, H = rows.length * rh + 10;
    const c = fitCanvas(cv, W, H); cv.style.width = '100%'; cv.style.height = 'auto'; cv.style.maxWidth = W + 'px';
    c.fillStyle = o.bg || '#efe3c8'; c.fillRect(0, 0, W, H);
    c.font = `${Math.round(rh * 0.7)}px Georgia`; c.textAlign = 'center'; c.textBaseline = 'middle';
    const px = (r, b) => 10 + rows[r].indexOf(b) * cw + cw / 2, py = r => 5 + r * rh + rh / 2;
    for (const t of traces) {
      c.strokeStyle = t.color; c.lineWidth = t.width || 2.4; c.lineJoin = 'round'; c.beginPath();
      for (let r = 0; r < rows.length; r++) { const x = px(r, t.bell), y = py(r); r ? c.lineTo(x, y) : c.moveTo(x, y); }
      c.stroke();
    }
    for (let r = 0; r < rows.length; r++) for (let i = 0; i < n; i++) {
      const b = rows[r][i]; const tr = traces.find(t => t.bell === b);
      if (tr) { c.fillStyle = tr.color; c.beginPath(); c.arc(10 + i * cw + cw / 2, py(r), rh * 0.46, 0, 7); c.fill(); }
      c.fillStyle = tr ? '#fff' : '#7a6a50'; if (b === 1 && !tr) c.fillStyle = ROPE;
      c.fillText(b, 10 + i * cw + cw / 2, py(r));
    }
  }
  function leadRows(m, calls) {
    const g = C.generate(m, calls || [''], { maxLeads: 1 });
    return g.rows;
  }
  // mini diagram for cards
  function miniLine(cv, m) {
    const rows = leadRows(m), n = m.n, W = 220, H = 46;
    const c = fitCanvas(cv, W, H); cv.style.width = '100%'; cv.style.height = '46px';
    c.clearRect(0, 0, W, H);
    const px = (r, b) => 8 + rows[r].indexOf(b) / (n - 1) * (W - 16), py = r => 3 + r / (rows.length - 1) * (H - 6);
    // draw sideways: time on x, place on y
    const X = r => 8 + r / (rows.length - 1) * (W - 16), Y = (b, r) => 5 + rows[r].indexOf(b) / (n - 1) * (H - 10);
    const bells = [1, 2];
    const cols = [ROPE, BLUE];
    for (let k = 0; k < bells.length; k++) {
      c.strokeStyle = cols[k]; c.lineWidth = 2; c.beginPath();
      for (let r = 0; r < rows.length; r++) r ? c.lineTo(X(r), Y(bells[k], r)) : c.moveTo(X(r), Y(bells[k], r));
      c.stroke();
    }
  }

  // ---------- home ----------
  function starsFor(id) {
    let best = 0; for (const k in save.best) if (k.startsWith(id + '|')) best = Math.max(best, save.best[k]);
    return best;
  }
  function refreshHome() {
    const g = $('#methodGrid'); g.innerHTML = '';
    for (const mm of C.METHODS) {
      const b = document.createElement('button'); b.className = 'card';
      const st = starsFor(mm.id);
      b.innerHTML = `<div class="stg">${mm.stage} bells · ${mm.practice ? 'practice' : C.BUILT[mm.id].leadLen + ' rows/lead'}</div><h3>${mm.name}</h3><div class="stars">${'★'.repeat(st)}${save.done[mm.id] ? ' ✎' : ''}</div><p>${mm.blurb.split('. ')[0]}.</p><canvas></canvas>`;
      b.onclick = () => openSetup(mm.id);
      g.appendChild(b); miniLine(b.querySelector('canvas'), C.BUILT[mm.id]);
    }
  }

  // hero bells animation
  const hero = $('#heroBells');
  let heroOn = false;
  function bellPath(c, L) {
    c.beginPath(); c.moveTo(-0.07 * L, 0);
    c.bezierCurveTo(-0.1 * L, 0.35 * L, -0.17 * L, 0.6 * L, -0.34 * L, 0.9 * L);
    c.lineTo(-0.37 * L, L); c.lineTo(0.37 * L, L); c.lineTo(0.34 * L, 0.9 * L);
    c.bezierCurveTo(0.17 * L, 0.6 * L, 0.1 * L, 0.35 * L, 0.07 * L, 0); c.closePath();
  }
  function drawBell(c, x, y, L, ang, label, hi, glow) {
    c.save(); c.translate(x, y);
    if (glow > 0) { c.fillStyle = `rgba(255,220,140,${glow * 0.22})`; c.beginPath(); c.arc(0, L * 0.3, L * 0.7, 0, 7); c.fill(); }
    c.rotate(ang);
    bellPath(c, L);
    const g = c.createLinearGradient(-L * .4, 0, L * .4, 0);
    g.addColorStop(0, hi ? '#6f9fe0' : '#8c6420'); g.addColorStop(.45, hi ? '#bcd7ff' : '#f0cb78'); g.addColorStop(1, hi ? '#35639e' : '#6b4a14');
    c.fillStyle = g; c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#0006'; c.stroke();
    c.fillStyle = '#0005'; c.fillRect(-0.36 * L, 0.86 * L, 0.72 * L, 0.03 * L);
    c.fillStyle = '#5a3e12'; c.fillRect(-0.12 * L, -0.05 * L, 0.24 * L, 0.07 * L);
    c.restore();
    if (label != null) {
      c.save(); c.translate(x, y); c.rotate(ang); c.fillStyle = hi ? '#0b2a52' : '#3a2606'; c.font = `bold ${Math.round(L * 0.34)}px Georgia`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.translate(0, L * 0.58); c.rotate(-ang); c.fillText(label, 0, 0); c.restore();
    }
  }
  function heroLoop() {
    if (heroOn) return; heroOn = true;
    const c = hero.getContext('2d'), W = hero.width, H = hero.height;
    function f(ts) {
      if (currentScreen !== 'home') { heroOn = false; return; }
      c.clearRect(0, 0, W, H);
      const t = ts / 1000, n = 8;
      // rounds then a plain-hunt-ish shuffle visually: phase offsets by position
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5) * W / n, L = 92;
        const ph = t * 1.6 - i * 0.3;
        const ang = Math.cos(ph) * 1.25;
        drawBell(c, x, 52, L, ang, 8 - i, false, 0);
      }
      requestAnimationFrame(f);
    }
    requestAnimationFrame(f);
  }

  // ---------- setup ----------
  function chips(el, items, sel, fn) {
    el.innerHTML = '';
    items.forEach(([label, val, dis], i) => {
      const b = document.createElement('button'); b.className = 'chip' + (val === sel ? ' on' : ''); b.textContent = label; b.disabled = !!dis;
      b.onclick = () => { fn(val); }; el.appendChild(b);
    });
  }
  function openSetup(id) {
    S.id = id; const m = M();
    if (S.bell > m.n) S.bell = 1;
    S.touch = 'plain';
    show('setup'); renderSetup();
  }
  function composedOK(id) {
    const calls = save.comps[id]; if (!calls) return false;
    const g = C.generate(C.BUILT[id], calls, { maxLeads: MAXLEADS });
    return g.came && g.falseAt < 0 && calls.some(x => x);
  }
  function renderSetup() {
    const m = M();
    $('#sName').textContent = m.name; $('#sBlurb').textContent = m.blurb;
    chips($('#bellPick'), Array.from({ length: m.n }, (_, i) => [String(i + 1) + (i === 0 ? ' (treble)' : i === m.n - 1 ? ' (tenor)' : ''), i + 1]), S.bell, v => { S.bell = v; renderSetup(); });
    chips($('#tempoPick'), TEMPOS.map(([l, v], i) => [l, i]), S.tempo, v => { S.tempo = v; save.opts.tempo = v; persist(); renderSetup(); });
    const items = [['Plain course', 'plain']];
    if (m.bob && COMPOSE_OK(m.id)) items.push(['My composed touch', 'composed', !composedOK(m.id)]);
    if (S.touch === 'composed' && !composedOK(m.id)) S.touch = 'plain';
    chips($('#touchPick'), items, S.touch, v => { S.touch = v; renderSetup(); });
    $('#optLine').classList.toggle('on', S.line); $('#optVoice').classList.toggle('on', S.voice);
    $('#btnCompose').style.display = COMPOSE_OK(m.id) ? '' : 'none'; $('#btnConduct').style.display = COMPOSE_OK(m.id) ? '' : 'none';
    const st = save.best[`${m.id}|${S.bell}|${S.touch}`];
    $('#bestLine').textContent = st ? `Your best on bell ${S.bell}: ${'★'.repeat(st)}${'☆'.repeat(3 - st)}` : (m.bob ? '' : 'Plain hunt has no calls. Just hold your place.');
    const rows = S.touch === 'composed' ? C.generate(m, save.comps[m.id], { maxLeads: MAXLEADS }).rows.slice(0, m.leadLen + 1) : leadRows(m);
    drawDiagram($('#diagram').firstChild || $('#diagram').appendChild(document.createElement('canvas')), rows, m.n,
      [{ bell: 1, color: ROPE, width: 2 }, ...(S.bell !== 1 ? [{ bell: S.bell, color: '#1f5fc0', width: 3.2 }] : [])], { cw: 40, rh: 24 });
  }
  $('#optLine').onclick = () => { S.line = !S.line; save.opts.line = S.line; persist(); renderSetup(); };
  $('#optVoice').onclick = () => { S.voice = !S.voice; save.opts.voice = S.voice; persist(); renderSetup(); };
  $('#btnRing').onclick = () => startRing('ring');
  $('#btnListen').onclick = () => startRing('listen');
  $('#btnConduct').onclick = () => startRing('conduct');
  $('#btnCompose').onclick = () => { openCompose(); };

  // ---------- method lab ----------
  const LAB = { n: 6, pn: 'x16x16x16,12', bell: 2 };
  const LABPRE = {
    'Plain Hunt': { 4: 'x14x14x14x14', 5: '5.1.5.1.5.1.5.1.5.1', 6: 'x16x16x16x16x16x16', 7: '7.1.7.1.7.1.7.1.7.1.7.1.7.1', 8: 'x18x18x18x18x18x18x18x18' },
    'Plain Bob': { 4: 'x14x14,12', 5: '5.1.5.1.5,125', 6: 'x16x16x16,12', 7: '7.1.7.1.7.1.7,127', 8: 'x18x18x18x18,12' },
    'Cambridge': { 6: 'x36x14x12x36x14x56,12', 8: 'x38x14x1258x36x14x58x16x78,12' },
    'Little Bob': { 8: 'x14x14x14,18' },
    'Reverse Canterbury': { 5: '3.1.5.1.5,12' }
  };
  function labEval() {
    const out = { ok: false, msg: '' };
    if (/[^1-8xX\-.,&\s]/.test(LAB.pn)) { out.msg = 'Only digits 1–8, x, -, . , and & are allowed.'; return out; }
    let seq; try { seq = C.parsePN(LAB.pn); } catch (e) { out.msg = 'Could not read that notation.'; return out; }
    if (!seq.length) { out.msg = 'Enter some place notation.'; return out; }
    for (let i = 0; i < seq.length; i++) {
      if (seq[i].some(p => p > LAB.n)) { out.msg = `Change ${i + 1} mentions a place beyond ${LAB.n} bells.`; return out; }
      if (!C.validChange(seq[i], LAB.n)) { out.msg = `Change ${i + 1} (${seq[i].length ? seq[i].join('') : 'x'}) isn’t a legal change on ${LAB.n} bells: unplaced bells must pair up.`; return out; }
    }
    const m = { id: 'custom', name: 'Your method', stage: LAB.n, n: LAB.n, lead: seq, leadLen: seq.length, callIdx: seq.length - 1, blurb: 'A method you wrote in the Method Lab.' };
    const g = C.generate(m, [], { maxLeads: 60 });
    out.m = m; out.g = g; out.seq = seq;
    const hunts = Array.from({ length: LAB.n }, (_, i) => i + 1).filter(b => { const rows = g.rows.slice(0, seq.length + 1); const p = rows.map(r => r.indexOf(b)); return p.every((v, i) => !i || Math.abs(v - p[i - 1]) <= 1); });
    if (g.falseAt >= 0 && !g.came) out.msg = `It repeats a row at row ${g.falseAt} without coming round: false as a plain course.`;
    else if (!g.came) out.msg = 'It doesn’t come back to rounds within 60 leads.';
    else if (g.length < 4) out.msg = 'That method barely changes anything. Add more changes.';
    else { out.ok = true; out.msg = `Lead length ${seq.length}. Plain course of ${g.length} rows (${g.leads + 1} leads) comes round${g.falseAt >= 0 ? ', but repeats a row (false)' : ' and is true'}.`; if (g.falseAt >= 0) out.ok = false; }
    return out;
  }
  function renderLab() {
    chips($('#labStage'), [4, 5, 6, 7, 8].map(n => [String(n), n]), LAB.n, v => { LAB.n = v; if (LAB.bell > v) LAB.bell = 2; renderLab(); });
    chips($('#labBell'), Array.from({ length: LAB.n }, (_, i) => [String(i + 1), i + 1]), LAB.bell, v => { LAB.bell = v; renderLab(); });
    chips($('#labPre'), Object.keys(LABPRE).map(k => [k, k, !LABPRE[k][LAB.n]]), null, k => { LAB.pn = LABPRE[k][LAB.n]; $('#labPN').value = LAB.pn; renderLab(); });
    const r = labEval(), st = $('#labStatus');
    st.className = 'status ' + (r.ok ? 'ok' : 'bad'); st.textContent = r.msg;
    $('#labRing').disabled = !r.ok;
    const d = $('#labDiag'); d.innerHTML = '';
    if (r.m) {
      const rows = r.g.rows.slice(0, Math.min(r.g.rows.length, r.seq.length + 1));
      const cv2 = document.createElement('canvas'); d.appendChild(cv2);
      drawDiagram(cv2, rows, LAB.n, [{ bell: 1, color: ROPE, width: 2 }, ...(LAB.bell !== 1 ? [{ bell: LAB.bell, color: '#1f5fc0', width: 3.2 }] : [])], { cw: 40, rh: Math.max(14, Math.min(24, 520 / rows.length)) });
    }
  }
  $('#labPN').addEventListener('input', e => { LAB.pn = e.target.value; renderLab(); });
  $$('[data-go="lab"]').forEach(b => b.addEventListener('click', () => { $('#labPN').value = LAB.pn; renderLab(); }));
  $('#labRing').onclick = () => {
    const r = labEval(); if (!r.ok) return;
    C.BUILT.custom = r.m; S.id = 'custom'; S.bell = Math.min(LAB.bell, LAB.n); S.touch = 'plain';
    show('setup'); renderSetup();
  };

  // ---------- composer ----------
  let cCalls = [];
  function openCompose() {
    const m = M();
    cCalls = (save.comps[m.id] || []).slice(); while (cCalls.length < CELLS) cCalls.push('');
    $('#cName').textContent = 'Compose: ' + m.name;
    const t = TARGETS[m.id];
    $('#cGoal').textContent = `Goal: a true touch of at least ${t} rows that comes round to rounds. ` + (m.n === 5 ? 'On five bells there are only 120 possible rows in all.' : '');
    show('compose'); renderCompose();
  }
  function evalCompose() {
    const m = M();
    const g = C.generate(m, cCalls, { maxLeads: MAXLEADS });
    return g;
  }
  function renderCompose() {
    const m = M(), g = evalCompose(), t = TARGETS[m.id];
    const used = g.came ? g.leads + 1 : g.falseAt >= 0 ? Math.floor((g.falseAt - 1) / m.leadLen) + 1 : g.leads;
    const badLead = g.falseAt >= 0 ? Math.floor((g.falseAt - 1) / m.leadLen) : -1;
    const box = $('#leadCells'); box.innerHTML = '';
    cCalls.forEach((c, i) => {
      const b = document.createElement('button');
      b.className = 'lc' + (c === 'b' ? ' b' : c === 's' ? ' s' : '') + (i >= used ? ' dim' : '') + (i === badLead ? ' bad' : '');
      b.innerHTML = `<small>${i + 1}</small>${c === 'b' ? 'B' : c === 's' ? 'S' : '–'}`;
      b.onclick = () => { cCalls[i] = c === '' ? 'b' : c === 'b' ? 's' : ''; renderCompose(); };
      box.appendChild(b);
    });
    const len = g.length, st = $('#cStatus'), bar = $('#meterBar');
    const full = Math.max(t, 1) * 1.25;
    bar.style.width = Math.min(100, len / full * 100) + '%';
    $('#meterTarget').style.left = (t / full * 100) + '%';
    bar.className = g.falseAt >= 0 ? 'false' : g.came ? '' : 'open';
    const callsMade = cCalls.filter(x => x).length;
    let ok = false;
    if (g.falseAt >= 0) {
      const dup = g.rows[g.falseAt], first = g.rows.findIndex((r, i) => i < g.falseAt && C.key(r) === C.key(dup));
      st.className = 'status bad';
      st.innerHTML = `<b>False</b> at row ${g.falseAt}: <code>${dup.join('')}</code> already rang at row ${first}. Change a call in or before lead ${badLead + 1}. (${g.falseAt - 1} true rows so far)`;
    } else if (!g.came) {
      st.className = 'status'; st.textContent = `${len} rows so far, not back to rounds yet.`;
    } else if (len >= t) {
      ok = true; st.className = 'status ok';
      st.innerHTML = `<b>True touch of ${len} rows, and it comes round.</b> Goal reached with ${callsMade} call${callsMade === 1 ? '' : 's'}. ${len >= 120 && m.n === 5 ? 'That is every possible row.' : ''}`;
    } else {
      st.className = 'status'; st.textContent = `True, and it comes round in ${len} rows. That’s ${t - len} short of the goal.`;
    }
    $('#cRing').disabled = !(g.came && g.falseAt < 0);
    // rows listing
    $('#cRows').textContent = g.rows.slice(0, 500).map((r, i) => (i === g.falseAt ? '!' : ' ') + r.join('')).join('\n');
    if (g.came && g.falseAt < 0) {
      save.comps[m.id] = trim(cCalls); if (ok) save.done[m.id] = true; persist();
    }
  }
  function trim(a) { const b = a.slice(); while (b.length && !b[b.length - 1]) b.pop(); return b; }
  $('#cClear').onclick = () => { cCalls = cCalls.map(() => ''); renderCompose(); };
  $('#cHint').onclick = () => {
    const m = M(), t = TARGETS[m.id];
    const f = C.findTouch(m, t, Math.round(t * 1.7), 600000);
    if (!f) { $('#cStatus').textContent = 'No luck finding one within my search budget. Try a different set of calls.'; return; }
    cCalls = Array.from({ length: CELLS }, (_, i) => f[i] || ''); renderCompose();
  };
  $('#cRing').onclick = () => { S.touch = 'composed'; renderSetup(); show('setup'); startRing('ring'); };

  // ---------- ringing ----------
  const R = { on: false };
  const cv = $('#stage');
  let cx, W, H, DPR = 1;
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = W * DPR; cv.height = H * DPR;
    cx = cv.getContext('2d'); cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', () => { if (R.on) resize(); });

  function Trow(r, I, n) { return r * n * I + Math.floor(r / 2) * I; }

  function buildSeq(m, calls, I, bell) {
    const n = m.n;
    let g = C.generate(m, calls, { maxLeads: MAXLEADS });
    const rounds = C.rounds(n);
    if (m.practice) g = { rows: Array.from({ length: 21 }, () => rounds), callsAt: [], length: 20, falseAt: -1, came: true };
    const seq = [rounds, rounds, rounds, rounds].concat(g.rows.slice(1), [rounds, rounds, rounds]);
    const pos = seq.map(r => { const p = []; r.forEach((b, i) => p[b] = i); return p; });
    const T = seq.map((_, r) => Trow(r, I, n));
    const callRows = {};
    for (const e of g.callsAt) callRows[e.row + 3] = e.type;
    const strikes = [];
    seq.forEach((row, r) => row.forEach((b, i) => strikes.push({ r, b, p: i, t: T[r] + i * I })));
    const my = seq.map((row, r) => ({ r, p: pos[r][bell], t: T[r] + pos[r][bell] * I, res: null }));
    const bellT = Array.from({ length: n + 1 }, () => []);
    seq.forEach((row, r) => row.forEach((b, i) => bellT[b].push(T[r] + i * I)));
    return { g, seq, pos, T, callRows, strikes, my, bellT, endT: T[seq.length - 1] + n * I + 1.6 };
  }
  function startRing(mode) {
    clearTimeout(R.tm); $('#btnPause').textContent = 'II';
    A.init(); A.muted = false;
    mode = mode || 'ring';
    const listen = mode !== 'ring', conduct = mode === 'conduct';
    const m = M(), n = m.n, I = TEMPOS[S.tempo][1];
    let card = null;
    if (conduct) {
      card = composedOK(m.id) ? save.comps[m.id].slice() : (C.findTouch(m, TARGETS[m.id], Math.round(TARGETS[m.id] * 1.7), 600000) || []);
      card = card.map(x => x || '');
    }
    const calls = conduct ? [] : S.touch === 'composed' ? save.comps[m.id] : [];
    const bs = buildSeq(m, calls, I, S.bell);
    const lead = 4.2;
    Object.assign(R, bs, {
      on: true, mode, listen, conduct, card, decided: [], m, n, I, lead0: 3, bell: S.bell, paused: false,
      t0: A.now() + lead, sched: 0, flashes: [], presses: [], strays: 0, done: false, announced: {}, caption: null, caption2: null, callFlash: null, offs: [],
      line: S.line, voice: S.voice, calls, lastRow: -1, failed: false
    });
    $('#conduct').style.display = conduct ? 'flex' : 'none';
    show('ring'); resize();
    if (R.voice && mode === 'ring') setTimeout(() => A.say('Look to. Treble\'s going. She\'s gone.'), 100);
    else if (R.voice) setTimeout(() => A.say('Look to.'), 100);
    requestAnimationFrame(frame);
  }
  function leadCallRow(L) { return L * R.m.leadLen + R.m.callIdx + 1 + 3; }
  function windowOf(L) { const cr = leadCallRow(L); return [R.T[Math.max(0, cr - 9)] || 0, R.T[Math.max(0, cr - 3)] || 0, cr]; }
  function activeLead(t) {
    for (let L = 0; L < R.card.length + 1; L++) { const [o, c, cr] = windowOf(L); if (cr >= R.seq.length - 3) break; if (t >= o && t <= c) return L; }
    return -1;
  }
  function conductCall(type) {
    if (!R.on || !R.conduct || R.done || R.paused) return;
    const t = A.now() - R.t0, L = activeLead(t);
    if (L < 0) { R.caption2 = { txt: 'No call due yet', col: '#9b8650', t }; return; }
    while (R.decided.length <= L) R.decided.push('');
    R.decided[L] = R.decided[L] === type ? '' : type;
    const bs = buildSeq(R.m, R.decided, R.I, R.bell);
    // keep judged results for unchanged rows
    bs.my.forEach((e, r) => { const o = R.my[r]; if (o && o.res && C.key(R.seq[r] || []) === C.key(bs.seq[r])) e.res = o.res; });
    Object.assign(R, bs);
    R.caption2 = { txt: R.decided[L] === 'b' ? 'Bob called' : R.decided[L] === 's' ? 'Single called' : 'Plain', col: R.decided[L] === 'b' ? '#ff7a5f' : R.decided[L] === 's' ? BLUE : '#cdbb97', t };
    if (R.voice && R.decided[L]) A.say(R.decided[L] === 'b' ? 'Bob' : 'Single');
  }
  $('#btnBob').onclick = e => { e.stopPropagation(); conductCall('b'); };
  $('#btnSingle').onclick = e => { e.stopPropagation(); conductCall('s'); };
  function rowNow(t) { // greatest r with T[r] <= t
    const T = R.T; let lo = 0, hi = T.length - 1, ans = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (T[mid] <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
    return ans;
  }
  function grade(dn) {
    const a = Math.abs(dn);
    if (a <= 0.15) return { k: 'perfect', pts: 1, txt: 'Perfect', col: '#7ec27a' };
    if (a <= 0.3) return { k: 'good', pts: 0.8, txt: 'Good', col: '#c8d46a' };
    if (a <= 0.5) return { k: 'ok', pts: 0.5, txt: dn < 0 ? 'Early' : 'Late', col: '#e0a54a' };
    return { k: 'off', pts: 0, txt: a > 0.75 ? 'Wrong place' : dn < 0 ? 'Too early' : 'Too late', col: '#e0553f' };
  }
  function press() {
    if (!R.on || R.done || R.paused || R.listen) return;
    const t = A.now() - R.t0; // seconds on the piece clock
    if (t < -1) return;
    const n = R.n, I = R.I;
    A.strike(R.bell, n, A.now(), 1.0);
    R.flashes.push({ b: R.bell, t: t, mine: true });
    let best = null; const rn = rowNow(t);
    for (let r = Math.max(0, rn - 2); r <= Math.min(R.my.length - 1, rn + 3); r++) {
      const e = R.my[r]; if (e.res) continue;
      const d = t - e.t; if (Math.abs(d) < 1.5 * I && (!best || Math.abs(d) < Math.abs(best.d))) best = { r, d };
    }
    if (!best) { R.strays++; R.presses.push({ t, stray: true }); R.offs.push({ t, dn: null, col: '#e0553f' }); R.caption2 = { txt: 'Stray pull', col: '#e0553f', t }; return; }
    const dn = best.d / I, gr = grade(dn);
    R.my[best.r].res = { d: best.d, dn, gr, at: t };
    R.presses.push({ t, r: best.r });
    R.offs.push({ t, dn, col: gr.col });
    R.caption2 = { txt: gr.txt, col: gr.col, t };
  }
  const keyDown = e => {
    if (!R.on) return;
    if (e.code === 'Escape') { endRing(true); return; }
    if (e.code === 'KeyP') { togglePause(); return; }
    if (e.repeat) return;
    if (e.code === 'KeyB') { conductCall('b'); return; }
    if (e.code === 'KeyS') { conductCall('s'); return; }
    if (e.code === 'Space' || e.code === 'KeyF' || e.code === 'KeyJ' || e.code === 'Enter') { e.preventDefault(); press(); }
  };
  window.addEventListener('keydown', keyDown);
  cv.addEventListener('pointerdown', e => { e.preventDefault(); press(); });
  $('#btnQuit').onclick = e => { e.stopPropagation(); endRing(true); };
  $('#btnPause').onclick = e => { e.stopPropagation(); togglePause(); };
  function togglePause() {
    if (!R.on || R.done) return;
    R.paused = !R.paused;
    if (R.paused) A.ctx.suspend(); else A.ctx.resume();
    $('#btnPause').textContent = R.paused ? '▶' : 'II';
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && R.on && !R.paused && !R.done) togglePause(); });

  function endRing(quit) {
    clearTimeout(R.tm); $('#btnPause').textContent = 'II';
    R.on = false;
    try { speechSynthesis.cancel(); } catch (e) {}
    if (A.ctx && A.ctx.state === 'suspended') A.ctx.resume();
    if (quit || (R.listen && !R.conduct)) { show('setup'); renderSetup(); return; }
    if (R.conduct) showConductResult(); else showResult();
  }

  function frame() {
    if (!R.on) return;
    requestAnimationFrame(frame);
    if (R.paused) { draw(R.pauseT || 0, true); return; }
    const t = A.now() - R.t0;
    R.pauseT = t;
    const I = R.I, n = R.n;
    // schedule strikes 250ms ahead
    const horizon = t + 0.25;
    while (R.sched < R.strikes.length && R.strikes[R.sched].t < horizon) {
      const s = R.strikes[R.sched++];
      const isMine = s.b === R.bell;
      if (!isMine || R.listen) {
        const jitter = isMine ? 0 : (Math.random() - 0.5) * 0.008;
        A.strike(s.b, n, R.t0 + s.t + jitter, isMine ? 1 : 0.8);
      }
      R.flashes.push({ b: s.b, t: s.t, mine: isMine && R.listen });
      if (isMine && R.listen) { R.my[s.r].res = { d: 0, dn: 0, gr: grade(0), at: s.t }; }
    }
    // miss detection
    for (let r = 0; r < R.my.length; r++) { const e = R.my[r]; if (!R.listen && !e.res && t > e.t + 0.62 * I) e.res = { missed: true, gr: { k: 'miss', pts: 0, txt: 'Missed', col: '#e0553f' } }; if (e.res == null && !R.listen) break; if (e.res == null) break; }
    // narration
    const row = rowNow(t);
    if (row !== R.lastRow) {
      R.lastRow = row;
      if (row === 2 && !R.m.practice) { R.caption = { txt: 'Go ' + R.m.name, t }; if (R.voice) A.say('Go ' + R.m.name); }
      if (row === R.seq.length - 3) { R.caption = { txt: 'That\'s all', t }; if (R.voice) A.say('That\'s all'); }
    }
    // calls announced two rows ahead
    if (!R.conduct) for (const k in R.callRows) {
      const ci = +k, ann = Math.max(0, ci - 3);
      if (!R.announced[ci] && t >= R.T[ann]) {
        R.announced[ci] = 1; const ty = R.callRows[k];
        R.callFlash = { txt: ty === 'b' ? 'BOB!' : 'SINGLE!', t, col: ty === 'b' ? '#ff7a5f' : BLUE };
        if (R.voice) A.say(ty === 'b' ? 'Bob' : 'Single');
      }
    }
    if (R.conduct && !R.done && R.g.falseAt >= 0 && t >= R.T[R.g.falseAt + 3]) {
      R.done = true; R.failed = true; R.caption = { txt: 'Stand!', t }; if (R.voice) A.say('That\'s false. Stand!');
      R.callFlash = { txt: 'FALSE — STAND!', t, col: '#ff5a44' }; R.tm = setTimeout(() => endRing(false), 2200); }
    if (t > R.endT && !R.done) { R.done = true; R.tm = setTimeout(() => endRing(false), 300); }
    draw(t, false);
  }

  // ---------- drawing ----------
  function draw(t, paused) {
    const n = R.n, I = R.I, c = cx;
    c.clearRect(0, 0, W, H);
    // backdrop
    const bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#2a1d12'); bg.addColorStop(1, '#130d08');
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    const stripH = Math.min(H * 0.24, 170);
    // timber beam
    c.fillStyle = '#3d2a18'; c.fillRect(0, stripH * 0.42, W, 8); c.fillStyle = '#00000044'; c.fillRect(0, stripH * 0.42 + 8, W, 4);
    // bells
    const L = Math.min(stripH * 0.62, W / n * 0.9);
    for (let b = 1; b <= n; b++) {
      const x = (b - 0.5) / n * (W - 96);
      // order: show treble at left? ringers' circle. here bells in numeric order from left
      const ts = R.bellT[b];
      let ang = 0;
      // find previous & next strikes for this bell
      let k = -1; for (let i = 0; i < ts.length; i++) { if (ts[i] <= t) k = i; else break; }
      const a0 = k => (k % 2 === 0 ? 2.6 : -2.6);
      if (k < 0) ang = 2.6;
      else if (k >= ts.length - 1) ang = a0(k);
      else { const u = (t - ts[k]) / (ts[k + 1] - ts[k]); ang = a0(k) * Math.cos(Math.PI * u); }
      const mine = b === R.bell;
      // flash
      let glow = 0;
      for (let i = R.flashes.length - 1; i >= 0 && i > R.flashes.length - 60; i--) { const f = R.flashes[i]; if (f.b === b) { const dt = t - f.t; if (dt >= 0 && dt < 0.25) glow = Math.max(glow, 1 - dt / 0.25); } }
      drawBell(c, x, stripH * 0.46, L * 0.8, ang, b, mine, glow);
    }
    R.flashes = R.flashes.filter(f => t - f.t < 1);

    // lane
    const laneT = stripH + 8, laneH = Math.min(86, H * 0.13), laneM = laneT + laneH / 2;
    c.fillStyle = '#0e0a06'; c.fillRect(0, laneT, W, laneH);
    const nowX = Math.min(130, W * 0.2), look = 3.6, pps = (W - nowX - 16) / look;
    c.strokeStyle = '#ffffff22'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, laneM); c.lineTo(W, laneM); c.stroke();
    // my strikes + others
    const t0 = t - nowX / pps, t1 = t + look;
    const r0 = Math.max(0, rowNow(t0)), r1 = Math.min(R.seq.length - 1, rowNow(t1) + 1);
    for (let r = r0; r <= r1; r++) {
      const row = R.seq[r];
      for (let i = 0; i < n; i++) {
        const b = row[i], ts = R.T[r] + i * I; if (ts < t0 || ts > t1) continue;
        const x = nowX + (ts - t) * pps;
        if (b === R.bell) continue;
        const near = Math.abs(ts - t) < 0.05;
        c.fillStyle = b === 1 ? 'rgba(178,64,47,.85)' : 'rgba(212,162,74,.45)';
        c.beginPath(); c.arc(x, laneM, 6, 0, 7); c.fill();
        if (pps * I > 15) { c.fillStyle = '#000b'; c.font = '9px Georgia'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(b, x, laneM + 0.5); }
      }
    }
    // handstroke gap markers
    for (let r = Math.max(2, r0); r <= r1; r += 1) { if (r % 2 === 0) { const gx = nowX + (R.T[r] - I * 0.5 - t) * pps; if (gx > 0 && gx < W) { c.fillStyle = '#ffffff10'; c.fillRect(gx - 1, laneT, 2, laneH); } } }
    for (let r = r0; r <= r1; r++) {
      const e = R.my[r]; const x = nowX + (e.t - t) * pps; if (e.t < t0 || e.t > t1) continue;
      const col = e.res ? (e.res.gr.col) : BLUE;
      c.lineWidth = 3; c.strokeStyle = col; c.fillStyle = e.res ? 'transparent' : '#5aa0ff33';
      c.beginPath(); c.arc(x, laneM, 15, 0, 7); c.fill(); c.stroke();
      c.fillStyle = col; c.font = 'bold 15px Georgia'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(R.bell, x, laneM + 1);
      if (e.res && e.res.missed) { c.strokeStyle = '#e0553f'; c.beginPath(); c.moveTo(x - 9, laneM - 9); c.lineTo(x + 9, laneM + 9); c.moveTo(x + 9, laneM - 9); c.lineTo(x - 9, laneM + 9); c.stroke(); }
      if (e.res && e.res.at != null && !e.res.missed) { const px = nowX + (e.res.at - t) * pps; c.fillStyle = '#fff'; c.fillRect(px - 1, laneM - 22, 2, 44); }
    }
    // now line + target
    c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(nowX, laneT + 2); c.lineTo(nowX, laneT + laneH - 2); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(nowX - 6, laneT); c.lineTo(nowX + 6, laneT); c.lineTo(nowX, laneT + 8); c.fill();
    // lane glow when strike imminent
    const nextMine = R.my.find(e => e.t > t - 0.2 && !e.res);
    if (nextMine && !R.listen) { const dt = nextMine.t - t; if (dt < 0.4) { c.strokeStyle = `rgba(90,160,255,${0.6 * (1 - Math.abs(dt) / 0.4)})`; c.lineWidth = 5; c.beginPath(); c.arc(nowX, laneM, 21 + dt * 20, 0, 7); c.stroke(); } }
    // caption / call flash in lane area
    if (t < 0) { c.fillStyle = '#efe3c8'; c.font = 'italic 22px Georgia'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(t < -2.2 ? 'Look to…' : t < -1 ? 'Treble’s going…' : 'She’s gone.', nowX + 30, laneM - laneH * 0.28); }
    if (R.caption && t - R.caption.t < 2.2) { c.fillStyle = `rgba(239,227,200,${1 - (t - R.caption.t) / 2.2})`; c.font = 'italic 24px Georgia'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(R.caption.txt, nowX + 30, laneM - laneH * 0.28); }
    if (R.caption2 && t - R.caption2.t < 0.7) { c.fillStyle = R.caption2.col; c.globalAlpha = 1 - (t - R.caption2.t) / 0.7; c.font = 'bold 20px Georgia'; c.textAlign = 'center'; c.fillText(R.caption2.txt, nowX, laneT + laneH + (R.conduct ? 54 : 20)); c.globalAlpha = 1; }

    // row grid
    if (R.conduct) {
      const cyy = laneT + laneH + 6, nc = R.card.length, cw = Math.min(34, (W - 90) / Math.max(nc, 1)), x0 = 58, act = activeLead(t);
      c.fillStyle = '#cdbb97'; c.font = 'italic 12px Georgia'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('card', 10, cyy + 13);
      for (let L = 0; L < nc; L++) {
        const [o, cl, crr] = windowOf(L), exp = R.card[L], got = R.decided[L] || '', passed = crr < R.seq.length - 3 && t > cl;
        const x = x0 + L * cw;
        c.fillStyle = L === act ? '#d4a24a33' : '#ffffff0d'; c.fillRect(x, cyy, cw - 3, 26);
        c.lineWidth = L === act ? 2.5 : 1.5;
        c.strokeStyle = passed ? (got === exp ? '#7ec27a' : '#e0553f') : (L === act ? '#d4a24a' : '#ffffff25'); c.strokeRect(x, cyy, cw - 3, 26);
        c.textAlign = 'center'; c.font = 'bold 14px Georgia';
        c.fillStyle = exp === 'b' ? '#ff7a5f' : exp === 's' ? '#7fb6ff' : '#ffffff66';
        c.fillText(exp === 'b' ? 'B' : exp === 's' ? 'S' : '–', x + (cw - 3) / 2, cyy + 14);
        if (!passed && got) { c.fillStyle = got === 'b' ? '#ff7a5f' : '#7fb6ff'; c.beginPath(); c.arc(x + (cw - 3) / 2, cyy + 23, 2.4, 0, 7); c.fill(); }
      }
      if (act >= 0) { c.fillStyle = '#d4a24a'; c.font = 'bold 14px Georgia'; c.textAlign = 'left'; c.fillText('Lead ' + (act + 1) + ': ' + (R.card[act] === 'b' ? 'bob' : R.card[act] === 's' ? 'single' : 'plain') + (R.decided[act] ? '  (you: ' + (R.decided[act] === 'b' ? 'bob' : 'single') + ')' : ''), x0 + nc * cw + 4 > W - 130 ? 10 : x0 + nc * cw + 4, cyy + (x0 + nc * cw + 4 > W - 130 ? 38 : 13)); }
    }
    const gTop = laneT + laneH + (R.conduct ? 66 : 34), gBot = H - (R.conduct ? 90 : 40);
    const rowH = Math.max(18, Math.min(34, (gBot - gTop) / 14)), gW = Math.min(W - 24, n * 50 + 150), gL = (W - gW) / 2 + 60, colW = (gW - 120) / n;
    const rn = Math.max(0, rowNow(t));
    const nextT = R.T[Math.min(rn + 1, R.T.length - 1)], frac = rn >= R.T.length - 1 || t < 0 ? 0 : Math.max(0, Math.min(1, (t - R.T[rn]) / (nextT - R.T[rn])));
    const posf = t < 0 ? 0 : rn + frac;
    const curY = gTop + rowH * 3.4;
    const yOf = r => curY + (r - posf) * rowH;
    c.save(); c.beginPath(); c.rect(0, gTop - 4, W, gBot - gTop + 8); c.clip();
    // paper
    c.fillStyle = 'rgba(239,227,200,0.07)'; c.fillRect(gL - 70, gTop - 4, gW, gBot - gTop + 8);
    c.fillStyle = 'rgba(90,160,255,0.12)'; c.fillRect(gL - 70, curY - rowH / 2, gW, rowH);
    const firstR = Math.max(0, Math.floor(posf) - 5), lastR = Math.min(R.seq.length - 1, Math.floor(posf) + 16);
    const xOf = i => gL + i * colW + colW / 2;
    // blue line
    const showFuture = R.line || R.listen;
    if (R.line || R.listen) {
      c.strokeStyle = BLUE; c.lineWidth = Math.max(2.5, rowH * 0.13); c.lineJoin = 'round'; c.beginPath();
      let started = false;
      for (let r = firstR; r <= lastR; r++) { const x = xOf(R.pos[r][R.bell]), y = yOf(r); started ? c.lineTo(x, y) : c.moveTo(x, y); started = true; }
      c.stroke();
    }
    c.font = `${Math.round(rowH * 0.62)}px Georgia`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let r = firstR; r <= lastR; r++) {
      const y = yOf(r), past = r < posf - 0.5;
      const hide = !showFuture && r > rn + 0;
      const row = R.seq[r];
      // lead-end rule
      const li = r - R.lead0;
      if (li > 0 && li % R.m.leadLen === 0) { c.fillStyle = '#ffffff30'; c.fillRect(gL - 60, y - rowH / 2, gW - 20, 1); }
      c.fillStyle = r % 2 ? '#ffffff55' : '#ffffffaa'; c.font = `${Math.round(rowH * 0.42)}px ui-monospace,monospace`; c.textAlign = 'right';
      c.fillText(r - 3 > 0 && r - 3 <= R.g.length ? (r - 3) : '', gL - 14, y);
      c.textAlign = 'center'; c.font = `${Math.round(rowH * 0.62)}px Georgia`;
      for (let i = 0; i < n; i++) {
        const b = row[i], x = xOf(i);
        if (hide) { c.fillStyle = '#ffffff1a'; c.fillRect(x - 3, y - 1, 6, 2); continue; }
        const mine = b === R.bell;
        if (mine) { c.fillStyle = past ? '#2f5f9e' : BLUE; c.beginPath(); c.arc(x, y, rowH * 0.42, 0, 7); c.fill(); c.fillStyle = '#fff'; }
        else c.fillStyle = b === 1 ? (past ? '#7a3a30' : '#e0705c') : (past ? '#85785f' : '#efe3c8');
        c.fillText(b, x, y + 1);
      }
      const call = R.callRows[r];
      if (call && !hide) { c.fillStyle = call === 'b' ? '#ff7a5f' : BLUE; c.textAlign = 'left'; c.font = `bold ${Math.round(rowH * 0.5)}px Georgia`; c.fillText(call === 'b' ? 'BOB' : 'SINGLE', gL + n * colW + 6, y); }
      if (C.isRounds(row) && r > 3) { c.fillStyle = BRASS; c.textAlign = 'left'; c.font = `${Math.round(rowH * 0.45)}px Georgia`; c.fillText('rounds', gL + n * colW + 6, y); }
    }
    c.restore();
    // big call flash
    if (R.callFlash && t - R.callFlash.t < 1.3) {
      const k = (t - R.callFlash.t) / 1.3;
      c.save(); c.globalAlpha = 1 - k * k; c.fillStyle = R.callFlash.col; c.font = `bold ${Math.round(46 + k * 16)}px Georgia`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.shadowColor = '#000'; c.shadowBlur = 10; c.fillText(R.callFlash.txt, W / 2, gTop + (gBot - gTop) * 0.45); c.restore();
    }
    // HUD bottom
    c.textBaseline = 'middle'; c.font = '14px Georgia'; c.textAlign = 'left'; c.fillStyle = '#cdbb97';
    const judged = R.my.filter(e => e.res), pts = judged.reduce((a, e) => a + e.res.gr.pts, 0);
    const acc = judged.length ? Math.round(pts / judged.length * 100) : 100;
    const rowTxt = rn >= 4 ? Math.min(rn - 3, R.g.length) : 0;
    c.fillText(W < 560 ? `bell ${R.bell}${R.listen ? ' (listening)' : ''}` : `${R.m.name} · bell ${R.bell}${R.listen ? ' (listening)' : ''}`, 14, H - 22);
    c.textAlign = 'right'; c.fillText(R.listen ? `row ${rowTxt}/${R.g.length}` : `row ${rowTxt}/${R.g.length} · accuracy ${acc}%`, W - 14, H - 22);
    if (!R.listen) {
      // offset gauge
      const gw = Math.min(200, W * 0.3), gx = W / 2, gy = H - 22;
      c.strokeStyle = '#ffffff55'; c.lineWidth = 1; c.beginPath(); c.moveTo(gx - gw / 2, gy); c.lineTo(gx + gw / 2, gy); c.moveTo(gx, gy - 7); c.lineTo(gx, gy + 7); c.stroke();
      c.fillStyle = '#7ec27a33'; c.fillRect(gx - gw * 0.15, gy - 4, gw * 0.3, 8);
      c.textAlign = 'center'; c.fillStyle = '#ffffff66'; c.font = '10px Georgia'; c.fillText('early', gx - gw / 2 - 18, gy); c.fillText('late', gx + gw / 2 + 16, gy);
      for (const o of R.offs.slice(-8)) { const age = t - o.t; if (o.dn == null || age > 4) continue; c.globalAlpha = Math.max(0, 1 - age / 4); c.fillStyle = o.col; const dx = Math.max(-1, Math.min(1, o.dn)); c.beginPath(); c.arc(gx + dx * gw / 2, gy, 5, 0, 7); c.fill(); }
      c.globalAlpha = 1;
    }
    if (t > -1 && t < 7 && !R.listen && !(R.caption2 && t - R.caption2.t < 0.7)) { c.textAlign = 'center'; c.fillStyle = '#efe3c8bb'; c.font = 'italic 15px Georgia'; c.fillText('Tap · Space · F/J when a blue ring reaches the white line', W / 2, laneT + laneH + 18); }
    if (paused) { c.fillStyle = '#000a'; c.fillRect(0, 0, W, H); c.fillStyle = '#efe3c8'; c.font = '36px Georgia'; c.textAlign = 'center'; c.fillText('Paused', W / 2, H / 2); }
  }

  // ---------- results ----------
  function showConductResult() {
    const card = R.card, dec = R.decided, g = R.g, m = R.m;
    let hit = 0, miss = 0, extra = 0;
    for (let i = 0; i < Math.max(card.length, dec.length); i++) { const e = card[i] || '', d = dec[i] || ''; if (e) { d === e ? hit++ : miss++; } else if (d) extra++; }
    const truth = !R.failed && g.came && g.falseAt < 0, enough = g.length >= TARGETS[m.id];
    const stars = !truth ? 0 : !enough ? 1 : (miss === 0 && extra === 0 ? 3 : 2);
    const key = `${m.id}|c|conduct`; if (stars > (save.best[key] || 0)) { save.best[key] = stars; persist(); }
    $('#rTitle').textContent = !truth ? 'Stand! The touch went false' : stars === 3 ? 'Perfect conducting' : stars === 2 ? 'True, but off the card' : 'Round, but short';
    $('#rStars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    $('#rStats').innerHTML = `<div>Calls on the card <b>${card.filter(x => x).length}</b></div><div>Called right <b>${hit}</b></div><div>Missed or wrong <b>${miss}</b></div><div>Extra calls <b>${extra}</b></div><div>Rows rung <b>${truth ? g.length : Math.max(0, g.falseAt - 1)}</b></div><div>Goal <b>${TARGETS[m.id]}</b></div>`;
    $('#rNote').textContent = !truth ? `Row ${g.falseAt} repeated an earlier row. A missed or mistaken call usually sends the bells somewhere they have already been. The only cure is to “stand” the bells and start again, which is exactly what real conductors do.` : stars === 3 ? 'Every call landed in its window and the bells came round in rounds.' : stars === 2 ? 'A different set of calls, but still true. A real conductor would take that.' : 'True, but short of the target length.';
    $('#rGraph').innerHTML = '';
    show('result');
  }
  function showResult() {
    const my = R.my, n = my.length;
    const cnt = { perfect: 0, good: 0, ok: 0, off: 0, miss: 0 };
    let pts = 0;
    my.forEach(e => { const k = e.res.gr.k; cnt[k]++; pts += e.res.gr.pts; });
    const acc = pts / n;
    const stars = acc >= 0.85 && cnt.miss === 0 ? 3 : acc >= 0.65 ? 2 : acc >= 0.4 ? 1 : 0;
    const key = `${R.m.id}|${R.bell}|${S.touch}`;
    if (stars > (save.best[key] || 0)) { save.best[key] = stars; persist(); }
    $('#rTitle').textContent = stars === 3 ? 'Well rung!' : stars ? 'That’s all' : 'Lost it';
    $('#rStars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    const ms = my.filter(e => e.res.d != null && !e.res.missed).map(e => e.res.d * 1000);
    const avg = ms.length ? ms.reduce((a, b) => a + b, 0) / ms.length : 0;
    $('#rStats').innerHTML = `<div>Rows rung <b>${n}</b></div><div>Accuracy <b>${Math.round(acc * 100)}%</b></div><div>Perfect <b>${cnt.perfect}</b></div><div>Good <b>${cnt.good}</b></div><div>Early/late <b>${cnt.ok}</b></div><div>Off the beat <b>${cnt.off}</b></div><div>Missed <b>${cnt.miss}</b></div><div>Stray pulls <b>${R.strays}</b></div>`;
    $('#rNote').textContent = ms.length > 3 ? (Math.abs(avg) < 15 ? 'Your striking was dead centre on average.' : `You struck on average ${Math.abs(Math.round(avg))} ms ${avg < 0 ? 'early' : 'late'}.${avg < 0 ? ' Hold your pull a touch longer.' : ' Pull a little sooner.'}`) : 'Mostly silent. Try Listen mode to hear where your bell sits, then ring again.';
    // graph
    const gdiv = $('#rGraph'); gdiv.innerHTML = ''; const gc = document.createElement('canvas'); gdiv.appendChild(gc);
    const w = 580, h = 120, c = fitCanvas(gc, w, h); gc.style.width = '100%'; gc.style.height = '120px';
    c.fillStyle = '#120c07'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#ffffff33'; c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.stroke();
    c.fillStyle = '#7ec27a22'; c.fillRect(0, h / 2 - h * 0.15 * 0.5 / 0.5 * 0.5, w, h * 0.15);
    my.forEach((e, i) => {
      const x = 8 + i / Math.max(1, n - 1) * (w - 16);
      if (e.res.missed) { c.fillStyle = '#e0553f'; c.fillRect(x - 1, h - 8, 3, 6); return; }
      const dn = Math.max(-1, Math.min(1, e.res.dn)); c.fillStyle = e.res.gr.col; c.beginPath(); c.arc(x, h / 2 + dn * (h / 2 - 10), 2.6, 0, 7); c.fill();
    });
    c.fillStyle = '#ffffff77'; c.font = '10px Georgia'; c.fillText('late ↓', 4, h - 4); c.fillText('early ↑', 4, 12);
    show('result');
  }
  $('#rAgain').onclick = () => startRing(R.mode);
  $('#rBack').onclick = () => { show('setup'); renderSetup(); };

  window.__rounds = { R, press, A };
  show('home');
})();

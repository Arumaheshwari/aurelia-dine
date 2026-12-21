/* Aurelia Dine: games.js
- Builds the four games inside the Play Games panel (.panel-games).
- Spins and won codes are saved per table visit in aureliaDineState.games.
- Codes reach the bill through window.AureliaDine.applyPromo (app.js).
 */
(() => {
  'use strict';

  const STATE_KEY = 'aureliaDineState';
  const SESSION_KEY = 'aureliaDineSession';
  const MAX_SPINS = 2;
  const FRUIT_TARGET = 120;
  const MEMORY_TARGET = 18;
  const COLORS = { obsidian: '#0D0B12', plum: '#1E192B', gold: '#D4AF37', ivory: '#F8F5EE', burgundy: '#6E1423' };
  const REWARDS = {
    AURELIA10: '10% off your order',
    FEAST10: '10% off your order',
    ROYAL15: '15% off your order',
    MEMORY15: '15% off your order',
    ROYAL20: '20% off your order',
    DRINKFREE: 'Free Mint Cooler',
    DESSERTFREE: 'Free Dessert'
  };

  const CSS = `
  .ag-tabs{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px}
  .ag-tab{display:grid;justify-items:center;align-content:center;gap:4px;min-height:84px;padding:8px;border:1px solid rgba(212,175,55,.28);border-radius:14px;background:${COLORS.plum};color:${COLORS.ivory};font-weight:700;font-size:.9rem;cursor:pointer}
  .ag-tab b{font-size:1.6rem;line-height:1.2}
  .ag-tab[aria-pressed="true"]{border:2px solid ${COLORS.gold};background:rgba(212,175,55,.18)}
  .ag-game{text-align:center}
  .ag-reward{margin-bottom:16px;padding:12px;border:2px solid ${COLORS.gold};border-radius:14px;background:linear-gradient(135deg,rgba(110,20,35,.6),${COLORS.plum})}
  .ag-reward-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;text-align:left}
  .ag-reward-row b{color:${COLORS.gold};letter-spacing:.06em}
  .ag-reward-row small{display:block;color:#B8AE9C}
  .ag-stats{display:flex;justify-content:center;flex-wrap:wrap;gap:8px;margin:10px 0}
  .ag-stats span{padding:6px 14px;border:1px solid rgba(212,175,55,.28);border-radius:99px;background:${COLORS.obsidian};font-size:.9rem}
  .ag-stats b{color:${COLORS.gold}}
  .ag-row{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin:10px 0}
  .ag-row [aria-pressed="true"]{background:${COLORS.gold};color:${COLORS.obsidian}}
  .ag-msg{min-height:1.6em;margin:8px 0;font-weight:700;color:${COLORS.gold}}

  .ag-board{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;max-width:320px;margin:12px auto;padding:8px;border-radius:18px;background:${COLORS.gold}}
  .ag-cell{display:grid;place-items:center;aspect-ratio:1;border:0;border-radius:12px;background:${COLORS.plum};cursor:pointer}
  .ag-cell svg{width:62%;height:62%}
  .ag-cell.win{background:${COLORS.burgundy};animation:ag-glow 1s ease-in-out infinite}
  @keyframes ag-glow{50%{box-shadow:inset 0 0 22px ${COLORS.gold}}}

  .ag-canvas{display:block;width:100%;max-width:340px;height:auto;margin:10px auto;border:1px solid rgba(212,175,55,.5);border-radius:16px;background:${COLORS.obsidian};touch-action:none}
  .ag-arrow{min-width:110px;touch-action:none}

  .ag-wheel-wrap{position:relative;max-width:340px;margin:14px auto}
  .ag-wheel-wrap canvas{display:block;width:100%;height:auto}
  .ag-pointer{position:absolute;z-index:2;top:-6px;left:50%;width:0;height:0;translate:-50% 0;transform-origin:50% 0;border-left:14px solid transparent;border-right:14px solid transparent;border-top:32px solid ${COLORS.ivory};filter:drop-shadow(0 3px 4px #000)}
  .ag-pointer.tick{animation:ag-tick .09s linear}
  @keyframes ag-tick{50%{transform:rotate(-18deg)}}
  .ag-burst{position:absolute;left:50%;top:50%;z-index:3;font-size:1.5rem;pointer-events:none;animation:ag-burst 1.4s ease-out forwards}
  @keyframes ag-burst{to{transform:translate(var(--x),var(--y)) rotate(320deg);opacity:0}}

  .ag-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;max-width:380px;margin:12px auto;perspective:800px}
  .ag-card{position:relative;aspect-ratio:3/4;padding:0;border:0;background:none;cursor:pointer}
  .ag-flip{position:absolute;inset:0;display:block;transform-style:preserve-3d;transition:transform .45s}
  .ag-card.open .ag-flip{transform:rotateY(180deg)}
  .ag-face{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:2px;border:1px solid ${COLORS.gold};border-radius:12px;backface-visibility:hidden;-webkit-backface-visibility:hidden}
  .ag-back{background:linear-gradient(135deg,${COLORS.plum},${COLORS.burgundy});color:${COLORS.gold};font-size:1.6rem}
  .ag-front{transform:rotateY(180deg);background:${COLORS.ivory};color:${COLORS.obsidian}}
  .ag-front b{font-size:1.7rem;line-height:1.1}
  .ag-front small{font-size:.65rem;font-weight:700;line-height:1.15}
  .ag-card.done .ag-front{background:#F3E5AB;box-shadow:0 0 12px ${COLORS.gold}}
  `;

  /* ---------- Small helpers ---------- */
  const readJSON = (store, key) => {
    try { return JSON.parse(window[store].getItem(key)); } catch { return null; }
  };
  const el = (html) => {
    const box = document.createElement('div');
    box.innerHTML = html.trim();
    return box.firstChild;
  };

  let root;
  let visit = { sid: 'guest', promo: '', gift: false, dessert: false };
  let record = { spins: 0, codes: [] };
  const games = {};

  /* ---------- Saved spins and rewards ---------- */
  function loadRecord() {
    const saved = readJSON('localStorage', STATE_KEY)?.games?.[visit.sid];
    record = { spins: saved?.spins || 0, codes: (saved?.codes || []).filter((c) => REWARDS[c]) };
  }

  function saveRecord() {
    const state = readJSON('localStorage', STATE_KEY);
    if (!state) return;
    state.games = { ...state.games, [visit.sid]: record };
    try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch { /* kept in memory */ }
  }

  function syncStateForCode(code) {
    const rawState = readJSON('localStorage', STATE_KEY) || {};
    rawState.tables = rawState.tables || {};
    const sid = readJSON('sessionStorage', SESSION_KEY)?.sid || visit.sid;
    const tableKey =
      window.AureliaDine?.session?.table ||
      Object.keys(rawState.tables).find((k) => rawState.tables[k]?.sid === sid) ||
      Object.keys(rawState.tables)[0];

    if (tableKey && rawState.tables[tableKey]) {
      if (code === 'DRINKFREE') rawState.tables[tableKey].freeDrink = 'DRINKFREE';
      else if (code === 'DESSERTFREE') rawState.tables[tableKey].freeDessert = 'DESSERTFREE';
      else rawState.tables[tableKey].promo = code;
      try { localStorage.setItem(STATE_KEY, JSON.stringify(rawState)); } catch { /* ignore */ }
    }
  }

  function apply(code, manual = true) {
    const norm = String(code || '').toUpperCase();
    if (!norm) return;

    const wins = readJSON('localStorage', 'aureliaWheelWins') || [];
    if (!wins.includes(norm)) {
      wins.push(norm);
      try { localStorage.setItem('aureliaWheelWins', JSON.stringify(wins)); } catch { /* ignore */ }
    }

    if (norm === 'DRINKFREE') {
      visit.gift = true;
      localStorage.setItem('aureliaFreeDrink', 'DRINKFREE');
    } else if (norm === 'DESSERTFREE') {
      visit.dessert = true;
      localStorage.setItem('aureliaFreeDessert', 'DESSERTFREE');
    } else {
      visit.promo = norm;
      localStorage.setItem('aureliaAppliedPromo', norm);
    }

    syncStateForCode(norm);

    if (window.AureliaDine?.applyPromo) {
      window.AureliaDine.applyPromo(norm, { manual });
    }
    const input = document.getElementById('promo');
    if (input && norm !== 'DRINKFREE' && norm !== 'DESSERTFREE') input.value = norm;

    if (typeof window.renderBill === 'function') window.renderBill();
  }

  function award(code) {
    if (!record.codes.includes(code)) record.codes.push(code);
    saveRecord();
    renderRewards();
    apply(code, false);
  }

  function renderRewards() {
    const box = root.querySelector('.ag-reward');
    box.hidden = !record.codes.length;
    box.innerHTML = '<b>🎁 Your Rewards</b>' + record.codes.map((code) => {
      const used =
        code === 'DRINKFREE' ? Boolean(visit.gift) :
        code === 'DESSERTFREE' ? Boolean(visit.dessert) :
        visit.promo === code;
      return `<div class="ag-reward-row"><span><b>${code}</b><small>${REWARDS[code] || ''}</small></span>
        <button type="button" class="btn ${used ? 'btn-line' : 'btn-gold'}" data-ag-apply="${code}" ${used ? 'disabled' : ''}>${used ? '✓ Applied' : 'Apply to My Bill'}</button></div>`;
    }).join('') + (record.codes.length > 1 ? '<p class="meta">One discount works at a time. Free items work with any discount.</p>' : '');

    if (!box.dataset.bound) {
      box.dataset.bound = '1';
      box.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-ag-apply]');
        if (!btn || btn.disabled) return;
        apply(btn.dataset.agApply, true);
        renderRewards();
      });
    }
  }

  let audio;
  function beep(frequency, length = 0.05, loud = 0.08) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    audio ||= new Context();
    audio.resume();
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(loud, audio.currentTime);
    volume.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + length);
    tone.connect(volume).connect(audio.destination);
    tone.start();
    tone.stop(audio.currentTime + length);
  }

  /* ================= 1. Royal Tic-Tac-Toe ================= */
  function ticTacToe(host) {
    const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
    const CROWN = `<svg viewBox="0 0 24 24" fill="${COLORS.gold}" aria-hidden="true"><path d="M3 7l4.500 4L12 4l4.500 7L21 7l-2 11H5zM5 19.500h14V22H5z"/></svg>`;
    const RING = `<svg viewBox="0 0 24 24" fill="none" stroke="${COLORS.ivory}" stroke-width="3" aria-hidden="true"><circle cx="12" cy="12" r="8"/></svg>`;
    const score = { you: 0, chef: 0, draw: 0 };
    let level = 'easy';
    let board;
    let over;
    let waiting;
    let timer;

    host.innerHTML = `<p class="meta">You are the Gold Crown. Get 3 in a row to win 10% off.</p>
      <div class="ag-row"><button type="button" class="btn btn-line" data-level="easy">Easy</button><button type="button" class="btn btn-line" data-level="smart">Smart</button></div>
      <div class="ag-stats"></div>
      <div class="ag-board">${'<button type="button" class="ag-cell"></button>'.repeat(9)}</div>
      <p class="ag-msg" role="status"></p>
      <button type="button" class="btn btn-gold" data-again>Play Again</button>`;
    const cells = [...host.querySelectorAll('.ag-cell')];
    const message = host.querySelector('.ag-msg');

    const winner = (b) => LINES.find(([a, c, d]) => b[a] && b[a] === b[c] && b[a] === b[d]);
    const free = () => board.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    const completes = (mark) => free().find((i) => {
      const trial = board.slice();
      trial[i] = mark;
      return winner(trial);
    });

    function chefMove() {
      if (level === 'easy') return pick(free());
      const urgent = completes('O') ?? completes('X');
      if (urgent !== undefined) return urgent;
      if (!board[4]) return 4;
      const corners = [0, 2, 6, 8].filter((i) => !board[i]);
      return pick(corners.length ? corners : free());
    }

    function draw() {
      const line = winner(board) || [];
      cells.forEach((cell, i) => {
        cell.innerHTML = board[i] === 'X' ? CROWN : board[i] === 'O' ? RING : '';
        cell.classList.toggle('win', line.includes(i));
        cell.setAttribute('aria-label', `Square ${i + 1}: ${board[i] === 'X' ? 'your crown' : board[i] === 'O' ? 'chef' : 'empty'}`);
      });
      host.querySelector('.ag-stats').innerHTML = `<span>You <b>${score.you}</b></span><span>Chef <b>${score.chef}</b></span><span>Draws <b>${score.draw}</b></span>`;
      host.querySelectorAll('[data-level]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.level === level));
    }

    function finish() {
      const line = winner(board);
      if (!line && free().length) return false;
      over = true;
      if (!line) { score.draw += 1; message.textContent = "It's a draw. Play again!"; }
      else if (board[line[0]] === 'X') {
        score.you += 1;
        message.textContent = '"Victory! You win! Great game!"';
        beep(880, 0.4);
        award('AURELIA10');
      } else { score.chef += 1; message.textContent = 'The Chef wins this round. Try again!'; }
      return true;
    }

    function reset() {
      clearTimeout(timer);
      board = Array(9).fill('');
      over = false;
      waiting = false;
      message.textContent = 'Your turn.';
      draw();
    }

    cells.forEach((cell, i) => cell.addEventListener('click', () => {
      if (over || waiting || board[i]) return;
      board[i] = 'X';
      beep(520);
      const ended = finish();
      draw();
      if (ended) return;
      waiting = true;
      message.textContent = 'The Chef is thinking…';
      timer = setTimeout(() => {
        board[chefMove()] = 'O';
        waiting = false;
        message.textContent = 'Your turn.';
        finish();
        draw();
      }, 450);
    }));
    host.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => { level = b.dataset.level; reset(); }));
    host.querySelector('[data-again]').addEventListener('click', reset);
    reset();
    return { reset: () => { score.you = score.chef = score.draw = 0; reset(); } };
  }

  /* ================= 2. Falling Fruits Catch ================= */
  function fallingFruits(host) {
    const W = 340;
    const H = 440;
    const FRUITS = ['🥭', '🍇', '🍓', '🍒', '🍋'];
    const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

    host.innerHTML = `<p class="meta">Slide the golden platter to catch fruit (10) and saffron flowers (20). Avoid burnt chillies 🌶️🔥. Score ${FRUIT_TARGET} to win 10% off.</p>
      <canvas class="ag-canvas" role="img" aria-label="Falling Fruits game"></canvas>
      <p class="ag-msg" role="status"></p>
      <div class="ag-row">
        <button type="button" class="btn btn-line ag-arrow" data-dir="-1">◀ Left</button>
        <button type="button" class="btn btn-line ag-arrow" data-dir="1">Right ▶</button>
      </div>
      <button type="button" class="btn btn-gold" data-start>Start</button>`;
    const canvas = host.querySelector('canvas');
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * ratio;
    canvas.height = H * ratio;
    const ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    const message = host.querySelector('.ag-msg');
    const startButton = host.querySelector('[data-start]');

    let x; let items; let pops; let score; let lives; let time; let spawnIn; let last; let frame;
    let running = false;
    let direction = 0;

    const visible = () => canvas.getClientRects().length > 0 && !document.hidden;
    const clamp = (v) => Math.max(38, Math.min(W - 38, v));

    function emoji(symbol, px, py, size) {
      ctx.font = `${size}px ${EMOJI_FONT}`;
      ctx.fillStyle = COLORS.ivory;
      ctx.fillText(symbol, px, py);
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      items.forEach((it) => {
        if (it.bad) {
          emoji('🔥', it.x, it.y - 20, 18);
          emoji('🌶️', it.x, it.y, 30);
        } else emoji(it.symbol, it.x, it.y, 32);
      });
      const gold = ctx.createLinearGradient(x - 40, 0, x + 40, 0);
      gold.addColorStop(0, COLORS.gold);
      gold.addColorStop(0.5, '#F3E5AB');
      gold.addColorStop(1, COLORS.gold);
      ctx.fillStyle = gold;
      ctx.beginPath();
      ctx.ellipse(x, H - 34, 40, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x - 16, H - 25, 32, 6);
      pops.forEach((p) => {
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.font = '700 18px sans-serif';
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
        ctx.globalAlpha = 1;
      });
      ctx.font = '700 16px sans-serif';
      ctx.fillStyle = COLORS.gold;
      ctx.textAlign = 'left';
      ctx.fillText(`Score ${score}`, 12, 20);
      ctx.textAlign = 'center';
      ctx.fillText(`⏱ ${Math.ceil(time)}s`, W / 2, 20);
      ctx.textAlign = 'right';
      ctx.fillText('❤️'.repeat(lives), W - 10, 20);
    }

    function spawn() {
      const roll = Math.random();
      const bad = roll < 0.22;
      const saffron = !bad && roll > 0.9;
      items.push({
        x: 24 + Math.random() * (W - 48), y: 36, bad,
        points: saffron ? 20 : 10,
        symbol: saffron ? '🌸' : FRUITS[Math.floor(Math.random() * FRUITS.length)],
        speed: 130 + Math.random() * 60 + (30 - time) * 4
      });
    }

    function step(now) {
      if (!running) return;
      frame = requestAnimationFrame(step);
      const dt = Math.min((now - last) / 1000 || 0, 0.05);
      last = now;
      if (!visible()) return;
      time -= dt;
      spawnIn -= dt;
      if (spawnIn <= 0) { spawn(); spawnIn = 0.55; }
      x = clamp(x + direction * 320 * dt);
      items = items.filter((it) => {
        it.y += it.speed * dt;
        const caught = it.y > H - 56 && it.y < H - 24 && Math.abs(it.x - x) < 46;
        if (!caught) return it.y < H + 30;
        if (it.bad) { lives -= 1; beep(160, 0.2, 0.15); pops.push({ x, y: H - 70, text: 'Ouch!', color: '#FF7B6B', life: 1 }); }
        else { score += it.points; beep(720); pops.push({ x, y: H - 70, text: `+${it.points}`, color: COLORS.gold, life: 1 }); }
        return false;
      });
      pops = pops.filter((p) => { p.life -= dt * 1.5; p.y -= 40 * dt; return p.life > 0; });
      if (time <= 0 || lives <= 0) { time = Math.max(0, time); end(); }
      draw();
    }

    function end() {
      running = false;
      direction = 0;
      cancelAnimationFrame(frame);
      startButton.textContent = 'Play Again';
      if (score >= FRUIT_TARGET) {
        message.textContent = `Wonderful! ${score} points. `;
        beep(880, 0.4);
        award('FEAST10');
      } else message.textContent = `${lives > 0 ? "Time's up!" : 'Out of lives!'} You scored ${score}. You need ${FRUIT_TARGET} to win.`;
    }

    function reset() {
      running = false;
      cancelAnimationFrame(frame);
      x = W / 2; items = []; pops = []; score = 0; lives = 3; time = 30; spawnIn = 0; direction = 0;
      message.textContent = 'Tap Start when you are ready.';
      startButton.textContent = 'Start';
      draw();
    }

    startButton.addEventListener('click', () => {
      reset();
      running = true;
      message.textContent = 'Catch the fruit!';
      startButton.textContent = 'Restart';
      last = performance.now();
      frame = requestAnimationFrame(step);
    });

    const follow = (event) => {
      if (!running || (event.pointerType !== 'mouse' && !event.buttons)) return;
      const box = canvas.getBoundingClientRect();
      x = clamp((event.clientX - box.left) * (W / box.width));
    };
    canvas.addEventListener('pointerdown', (event) => { canvas.setPointerCapture(event.pointerId); follow(event); });
    canvas.addEventListener('pointermove', follow);

    host.querySelectorAll('[data-dir]').forEach((button) => {
      const dir = Number(button.dataset.dir);
      button.addEventListener('pointerdown', () => { direction = dir; });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((type) => button.addEventListener(type, () => { direction = 0; }));
      button.addEventListener('click', (event) => { if (running && event.detail === 0) x = clamp(x + dir * 40); });
    });
    document.addEventListener('keydown', (event) => {
      const dir = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
      if (!dir || !running || !visible()) return;
      event.preventDefault();
      direction = dir;
    });
    document.addEventListener('keyup', (event) => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') direction = 0;
    });

    reset();
    return { reset };
  }

  /* ================= 3. Spin Wheel ================= */
  function spinWheel(host) {
    const SLICES = [
      { label: '20% OFF', sub: 'ROYAL20', code: 'ROYAL20' },
      { label: 'Try Again', sub: '' },
      { label: '10% OFF', sub: 'AURELIA10', code: 'AURELIA10' },
      { label: 'Free Drink', sub: 'DRINKFREE', code: 'DRINKFREE' },
      { label: '15% OFF', sub: 'ROYAL15', code: 'ROYAL15' },
      { label: 'Spin Again', sub: '', free: true },
      { label: '20% OFF', sub: 'ROYAL20', code: 'ROYAL20' },
      { label: 'Better Luck', sub: 'Next Time' }
    ];
    const FILLS = [COLORS.plum, COLORS.burgundy, COLORS.gold, COLORS.plum, COLORS.burgundy, COLORS.gold, COLORS.plum, COLORS.burgundy];
    const SLICE = Math.PI / 4;
    const SIZE = 340;
    const testing = new URLSearchParams(location.search).has('test');

    host.innerHTML = `<p class="meta">Tap the button to spin. You get ${MAX_SPINS} spins per visit.</p>
      <div class="ag-wheel-wrap"><i class="ag-pointer"></i><canvas role="img" aria-label="Prize wheel"></canvas></div>
      <p class="ag-msg" role="status"></p>
      <button type="button" class="btn btn-gold" data-spin>Spin the Wheel</button>
      ${testing ? '<div class="ag-row"><button type="button" class="btn btn-line" data-respin>Reset Spins (testing)</button></div>' : ''}`;
    const canvas = host.querySelector('canvas');
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvas.height = SIZE * ratio;
    const ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    const button = host.querySelector('[data-spin]');
    const message = host.querySelector('.ag-msg');
    const pointer = host.querySelector('.ag-pointer');
    let angle = 0;
    let frame;
    let spinning = false;

    function draw() {
      const c = SIZE / 2;
      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate(angle);
      SLICES.forEach((slice, i) => {
        const from = -Math.PI / 2 + i * SLICE;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, c - 8, from, from + SLICE);
        ctx.closePath();
        ctx.fillStyle = FILLS[i];
        ctx.fill();
        ctx.strokeStyle = '#F3E5AB';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.save();
        ctx.rotate(from + SLICE / 2);
        ctx.fillStyle = FILLS[i] === COLORS.gold ? COLORS.obsidian : COLORS.ivory;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.font = `700 ${slice.label.length > 11 ? 11 : 14}px sans-serif`;
        ctx.fillText(slice.label, c - 18, slice.sub ? -7 : 0);
        ctx.font = '600 10px sans-serif';
        if (slice.sub) ctx.fillText(slice.sub, c - 18, 9);
        ctx.restore();
      });
      ctx.restore();
      ctx.beginPath();
      ctx.arc(c, c, c - 6, 0, Math.PI * 2);
      ctx.strokeStyle = COLORS.gold;
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(c, c, 24, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.gold;
      ctx.fill();
    }

    function refresh() {
      const left = Math.max(0, MAX_SPINS - record.spins);
      button.disabled = spinning || !left;
      button.textContent = spinning ? 'Spinning…' : left ? `Spin the Wheel (${left} left)` : 'No spins left';
      button.style.opacity = button.disabled ? 0.6 : 1;
    }

    function celebrate() {
      const wrap = host.querySelector('.ag-wheel-wrap');
      for (let i = 0; i < 18; i += 1) {
        const bit = el(`<span class="ag-burst">${['✨', '🎉', '👑'][i % 3]}</span>`);
        bit.style.setProperty('--x', `${Math.cos(i * 0.35) * 150}px`);
        bit.style.setProperty('--y', `${Math.sin(i * 0.35) * 150}px`);
        wrap.append(bit);
        setTimeout(() => bit.remove(), 1500);
      }
      [660, 830, 990].forEach((f, i) => setTimeout(() => beep(f, 0.4), i * 140));
    }

    function land(slice) {
      spinning = false;
      if (slice.free) {
        message.textContent = 'Spin Again! This one is free.';
      } else if (slice.code) {
        const won = JSON.parse(localStorage.getItem('aureliaWheelWins') || '[]');
        if (!won.includes(slice.code)) {
          won.push(slice.code);
          localStorage.setItem('aureliaWheelWins', JSON.stringify(won));
        }
        message.textContent = `Congratulations! ${REWARDS[slice.code]}. Code ${slice.code}.`;
        celebrate();
        award(slice.code);
      } else {
        message.textContent = record.spins < MAX_SPINS
          ? 'No prize this time. Try once more!'
          : 'No prize this time. Enjoy your meal!';
      }
      refresh();
    }

    function spin() {
      if (spinning || record.spins >= MAX_SPINS) return;
      const index = Math.floor(Math.random() * SLICES.length);
      const slice = SLICES[index];
      const turn = Math.PI * 2;
      const stopAt = turn - (index * SLICE + SLICE / 2 + (Math.random() - 0.5) * SLICE * 0.7);
      const start = angle;
      const distance = turn * 6 + ((stopAt - (start % turn)) + turn) % turn;
      const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 600 : 5000;
      const began = performance.now();
      let passed = Math.floor(start / SLICE);
      spinning = true;
      if (!slice.free) { record.spins += 1; saveRecord(); }
      message.textContent = '';
      refresh();

      const move = (now) => {
        const t = Math.min(1, (now - began) / duration);
        angle = start + distance * (1 - (1 - t) ** 4);
        const crossed = Math.floor(angle / SLICE);
        if (crossed !== passed) {
          passed = crossed;
          pointer.classList.remove('tick');
          void pointer.offsetWidth;
          pointer.classList.add('tick');
          beep(1200, 0.03, 0.04);
        }
        draw();
        if (t < 1) frame = requestAnimationFrame(move);
        else land(slice);
      };
      frame = requestAnimationFrame(move);
    }

    function reset() {
      cancelAnimationFrame(frame);
      spinning = false;
      message.textContent = '';
      draw();
      refresh();
    }

    button.addEventListener('click', spin);
    host.querySelector('[data-respin]')?.addEventListener('click', () => { record.spins = 0; saveRecord(); reset(); });
    reset();
    return { reset };
  }

  /* ================= 4. Food Memory Match ================= */
  function memoryMatch(host) {
    const PAIRS = [['🍛', 'Biryani'], ['🍢', 'Tikka'], ['🫓', 'Naan'], ['🥭', 'Mango'], ['🍮', 'Dessert'], ['🌿', 'Mint'], ['🌶️', 'Chilli'], ['🫖', 'Chai']];

    host.innerHTML = `<p class="meta">Tap two cards to find a pair. Finish in ${MEMORY_TARGET} moves or fewer to win 15% off, or finish at all to win 10% off.</p>
      <div class="ag-stats"><span>Moves <b data-moves>0</b></span><span>Time <b data-time>0:00</b></span></div>
      <div class="ag-grid"></div>
      <p class="ag-msg" role="status"></p>
      <button type="button" class="btn btn-gold" data-new>New Game</button>`;
    const grid = host.querySelector('.ag-grid');
    const message = host.querySelector('.ag-msg');
    let open; let moves; let found; let seconds; let clock; let flipBack;

    const showStats = () => {
      host.querySelector('[data-moves]').textContent = moves;
      host.querySelector('[data-time]').textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    };

    function flip(card, up) {
      card.classList.toggle('open', up);
      card.setAttribute('aria-label', up ? card.dataset.name : 'Hidden card');
    }

    function choose(card) {
      if (open.length === 2 || card.classList.contains('open')) return;
      clock ||= setInterval(() => {
        if (grid.getClientRects().length && !document.hidden) { seconds += 1; showStats(); }
      }, 1000);
      flip(card, true);
      beep(600);
      open.push(card);
      if (open.length < 2) return;
      moves += 1;
      showStats();
      const [a, b] = open;
      if (a.dataset.name !== b.dataset.name) {
        flipBack = setTimeout(() => { flip(a, false); flip(b, false); open = []; }, 900);
        return;
      }
      a.classList.add('done');
      b.classList.add('done');
      open = [];
      found += 1;
      beep(880, 0.2);
      if (found < PAIRS.length) return;
      clearInterval(clock);
      const code = moves <= MEMORY_TARGET ? 'MEMORY15' : 'AURELIA10';
      message.textContent = `All pairs found in ${moves} moves!`;
      award(code);
    }

    function reset() {
      clearInterval(clock);
      clearTimeout(flipBack);
      clock = 0; open = []; moves = 0; found = 0; seconds = 0;
      message.textContent = '';
      const deck = [...PAIRS, ...PAIRS];
      for (let i = deck.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      grid.replaceChildren(...deck.map(([icon, name]) => {
        const card = el(`<button type="button" class="ag-card" data-name="${name}" aria-label="Hidden card"><span class="ag-flip">
          <span class="ag-face ag-back" aria-hidden="true">♛</span>
          <span class="ag-face ag-front" aria-hidden="true"><b>${icon}</b><small>${name}</small></span></span></button>`);
        card.addEventListener('click', () => choose(card));
        return card;
      }));
      showStats();
    }

    host.querySelector('[data-new]').addEventListener('click', reset);
    reset();
    return { reset };
  }

  /* ================= Hub ================= */
  const LIST = [
    { id: 'ttt', icon: '👑', name: 'Royal Tic-Tac-Toe', build: ticTacToe },
    { id: 'fruit', icon: '🥭', name: 'Falling Fruits Catch', build: fallingFruits },
    { id: 'wheel', icon: '🎡', name: '20% Spin Wheel', build: spinWheel },
    { id: 'memory', icon: '🃏', name: 'Food Memory Match', build: memoryMatch }
  ];

  function show(id) {
    LIST.forEach((g) => { root.querySelector(`[data-ag-game="${g.id}"]`).hidden = g.id !== id; });
    root.querySelectorAll('[data-ag-tab]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.agTab === id));
  }

  function onVisit(detail) {
    if (!detail) return;
    const changed = (detail.sid || 'guest') !== visit.sid;
    visit = {
      sid: detail.sid || 'guest',
      promo: detail.promo || '',
      gift: Boolean(detail.gift),
      dessert: Boolean(detail.dessert)
    };
    loadRecord();
    if (changed) Object.values(games).forEach((g) => g.reset());
    renderRewards();
  }

  function init() {
    root = document.querySelector('.panel-games');
    if (!root || root.dataset.agReady) return;
    root.dataset.agReady = 'true';
    document.head.append(el(`<style>${CSS}</style>`));
    root.innerHTML = `<h2 class="heading-sm">PLAY GAMES</h2>
      <div class="ag-reward" role="status" hidden></div>
      <div class="ag-tabs">${LIST.map((g) => `<button type="button" class="ag-tab" data-ag-tab="${g.id}"><b aria-hidden="true">${g.icon}</b>${g.name}</button>`).join('')}</div>
      ${LIST.map((g) => `<div class="ag-game" data-ag-game="${g.id}"></div>`).join('')}`;

    visit.sid = readJSON('sessionStorage', SESSION_KEY)?.sid || 'guest';
    loadRecord();
    LIST.forEach((g) => { games[g.id] = g.build(root.querySelector(`[data-ag-game="${g.id}"]`)); });
    show('ttt');
    renderRewards();

    root.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (button?.dataset.agTab) show(button.dataset.agTab);
    });
  }

  window.addEventListener('aurelia:render', (event) => { if (root) onVisit(event.detail); });
  window.initAureliaGames = init;
  if (document.readyState === 'complete') init();
  else document.addEventListener('DOMContentLoaded', init);
})();
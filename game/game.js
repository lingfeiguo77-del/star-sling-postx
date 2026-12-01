// Star Sling — canvas rendering, input, game loop, autoplay and still modes.
// Modes (URL query):
//   ?autoplay=1            title 3 s, then per level 0.7 s aim, solution launch,
//                          0.8 s banner, next level; ends on the win screen.
//   ?shot=title            draw the title screen once.
//   ?shot=flight&level=<0-4>&frame=<n>
//                          draw level <n> mid-flight after <n> physics steps
//                          of its probe-found solution.
//   ?shot=win              draw the win screen once.
//   ?clip=<n>              replay the exact autoplay schedule from tick 0 to
//                          tick n (1 tick = 3 physics steps), then draw once.
// Deterministic stills: collect-burst rings age off the sim step counter,
// never wall-clock time, so a frozen frame never leaves a stale ring.

(function () {
  const core = window.STAR_SLING;
  const SOLUTIONS = window.STAR_SLING_SOLUTIONS;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(location.search);
  const STARS = core.starfield(7, 150);
  const PLANET_COLORS = ['#a78bfa', '#fb923c', '#2dd4bf', '#f472b6', '#818cf8'];

  const G = {
    screen: 'title', // title | play | clear | over | win
    levelIdx: 0,
    probesLeft: 3,
    // per-level record: {collected, cleared, probesLeft}
    rec: core.LEVELS.map(() => ({ collected: 0, cleared: false, probesLeft: 3 })),
    sim: core.makeState(0),
    aiming: false,
    aim: null, // {x, y} pointer position while dragging
    frame: 0,
    auto: params.get('autoplay') === '1' || params.has('clip'),
    autoPhase: 'title', // title | aim | flight | banner | win
    autoTicks: 0,
  };

  function level() {
    return core.LEVELS[G.levelIdx];
  }
  function totalShards() {
    return G.rec.reduce((a, r) => a + r.collected, 0);
  }
  function clearedLevels() {
    return G.rec.filter((r) => r.cleared).length;
  }
  function computeScore() {
    let score = 100 * totalShards() + 500 * clearedLevels();
    if (G.screen === 'win') {
      const spare = G.rec.reduce((a, r) => a + r.probesLeft, 0);
      score += 250 * spare;
    }
    return score;
  }
  function syncCollected() {
    G.rec[G.levelIdx].collected = G.sim.collectedCount;
  }

  // ---------- drawing ----------
  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, core.H);
    g.addColorStop(0, '#070b1d');
    g.addColorStop(0.55, '#050914');
    g.addColorStop(1, '#0a1030');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, core.W, core.H);
    for (const s of STARS) {
      ctx.globalAlpha = s.a;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPlanets() {
    for (const p of level().planets) {
      // Faint outer gravity ring.
      ctx.globalAlpha = 0.1;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * 2.1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      const g = ctx.createRadialGradient(
        p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.1,
        p.x, p.y, p.r
      );
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.25, p.color);
      g.addColorStop(1, '#1e1b4b');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawStar4(x, y, r, rot) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = rot + (i * Math.PI) / 4;
      const rr = i % 2 === 0 ? r : r * 0.38;
      const px = x + Math.cos(ang) * rr;
      const py = y + Math.sin(ang) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawShards() {
    const lv = level();
    for (let i = 0; i < lv.shards.length; i++) {
      if (G.sim.collected[i]) continue;
      const s = lv.shards[i];
      const rot = G.frame * 0.02 + i * 0.7;
      ctx.fillStyle = '#fbbf24';
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 12;
      drawStar4(s.x, s.y, 13, rot);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  function drawGoal() {
    const lv = level();
    const all = G.sim.collectedCount === lv.shards.length;
    const pulse = 2 * Math.sin(G.frame * 0.05);
    ctx.strokeStyle = all ? '#22c55e' : '#4ade80';
    ctx.globalAlpha = all ? 1 : 0.65;
    ctx.lineWidth = all ? 5 : 3;
    ctx.setLineDash(all ? [] : [10, 8]);
    ctx.beginPath();
    ctx.arc(lv.goal.x, lv.goal.y, core.GOAL_R + pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  function drawTrail() {
    const trail = G.sim.trail;
    const n = trail.length;
    if (n < 2) return;
    const start = Math.max(0, n - 140);
    for (let i = start + 1; i < n; i++) {
      const t = (i - start) / (n - start);
      ctx.globalAlpha = 0.15 + 0.65 * t;
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1 + 2 * t;
      ctx.beginPath();
      ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
      ctx.lineTo(trail[i].x, trail[i].y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawProbe() {
    const p = G.sim.pos;
    let ang = -Math.PI / 2;
    if (G.sim.launched && (G.sim.vel.x !== 0 || G.sim.vel.y !== 0)) {
      ang = Math.atan2(G.sim.vel.y, G.sim.vel.x);
    }
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ang);
    ctx.fillStyle = '#22d3ee';
    ctx.shadowColor = '#06b6d4';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-10, -9);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-10, 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.shadowBlur = 0;
  }

  function drawBursts() {
    // Rings fade over 40 sim steps; age comes from the step counter.
    for (const b of G.sim.bursts) {
      const age = G.sim.steps - b.birth;
      if (age < 0 || age >= 40) continue;
      const t = age / 40;
      ctx.globalAlpha = 0.9 * (1 - t);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3 * (1 - t) + 1;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 8 + 26 * t, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawAim() {
    if (!G.aiming || !G.aim) return;
    const a = level().start;
    const dx = a.x - G.aim.x;
    const dy = a.y - G.aim.y;
    const raw = Math.hypot(dx, dy) * core.LAUNCH_K;
    const speed = Math.min(raw, core.MAX_SPEED);
    const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    // Drag line.
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(G.aim.x, G.aim.y);
    ctx.stroke();
    // Dotted predicted path (120 steps ahead on a cloned state).
    const pts = core.preview(G.sim, deg < 0 ? deg + 360 : deg, speed, 120);
    ctx.fillStyle = '#67e8f9';
    for (const p of pts) {
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Power number.
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('power ' + Math.round(speed), a.x + 18, a.y - 18);
  }

  function drawAimSolution() {
    // Autoplay aim pause: show the solution's drag line + dotted path.
    const s = SOLUTIONS[G.levelIdx];
    const a = level().start;
    const rad = (s.deg * Math.PI) / 180;
    const rel = { x: a.x - Math.cos(rad) * (s.speed / core.LAUNCH_K), y: a.y - Math.sin(rad) * (s.speed / core.LAUNCH_K) };
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(rel.x, rel.y);
    ctx.stroke();
    const pts = core.preview(G.sim, s.deg, s.speed, 120);
    ctx.fillStyle = '#67e8f9';
    for (const p of pts) {
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('power ' + s.speed, a.x + 18, a.y - 18);
  }

  function drawHUD() {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
    ctx.fillRect(0, 0, core.W, 46);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      'STAR SLING · Level ' + (G.levelIdx + 1) + '/5 — ' + level().name,
      16, 30
    );
    ctx.textAlign = 'right';
    ctx.fillText(
      '◆ ' + G.sim.collectedCount + '/' + level().shards.length +
      '  ● ' + G.probesLeft + ' probes  ·  score ' + computeScore(),
      core.W - 16, 30
    );
    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(
      'Drag to aim, release to launch · Collect every shard, then reach the goal ring · R retry · N next',
      16, core.H - 14
    );
  }

  function wrapText(text, maxWidth) {
    const words = text.split(' ');
    const lines = [];
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = w;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function drawTitle() {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.fillRect(0, 0, core.W, core.H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '800 92px system-ui, sans-serif';
    ctx.fillText('STAR SLING', core.W / 2, 190);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '28px system-ui, sans-serif';
    ctx.fillText('One prompt. One probe. Five gravity wells.', core.W / 2, 245);
    ctx.font = '21px system-ui, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    const lines = wrapText('“' + core.PROMPT + '”', 940);
    lines.forEach((ln, i) => ctx.fillText(ln, core.W / 2, 320 + i * 32));
    ctx.fillStyle = '#67e8f9';
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillText(
      G.auto
        ? '▶ auto-playing the solution…'
        : 'Click to start — drag the probe, release to launch',
      core.W / 2, 320 + lines.length * 32 + 70
    );
    ctx.textAlign = 'left';
  }

  function drawBanner(text, sub) {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.6)';
    ctx.fillRect(0, core.H / 2 - 90, core.W, 150);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fbbf24';
    ctx.font = '800 64px system-ui, sans-serif';
    ctx.fillText(text, core.W / 2, core.H / 2 + 5);
    if (sub) {
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '24px system-ui, sans-serif';
      ctx.fillText(sub, core.W / 2, core.H / 2 + 48);
    }
    ctx.textAlign = 'left';
  }

  function drawWin() {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
    ctx.fillRect(0, 0, core.W, core.H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#4ade80';
    ctx.font = '800 72px system-ui, sans-serif';
    ctx.fillText('ALL 5 LEVELS CLEAR', core.W / 2, 320);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '32px system-ui, sans-serif';
    ctx.fillText(
      'Final score ' + computeScore() + ' · ' + totalShards() +
      ' shards · ' + G.rec.reduce((a, r) => a + r.probesLeft, 0) + ' probes to spare',
      core.W / 2, 400
    );
    ctx.fillStyle = '#67e8f9';
    ctx.font = '26px system-ui, sans-serif';
    ctx.fillText('Built from one prompt — come build on make.fun', core.W / 2, 470);
    ctx.textAlign = 'left';
  }

  function draw() {
    drawBackground();
    if (G.screen === 'title') {
      drawPlanets();
      drawShards();
      drawGoal();
      drawProbe();
      drawTitle();
      return;
    }
    drawPlanets();
    drawGoal();
    drawShards();
    drawTrail();
    drawProbe();
    drawBursts();
    if (G.auto && G.autoPhase === 'aim') drawAimSolution();
    else drawAim();
    drawHUD();
    if (G.screen === 'clear') {
      drawBanner('LEVEL CLEAR +500', G.auto ? '' : 'Press N for the next level');
    } else if (G.screen === 'over') {
      drawBanner('OUT OF PROBES', 'Press R to retry this level');
    } else if (G.screen === 'win') {
      drawWin();
    }
  }

  // ---------- flow ----------
  function startLevel(idx, keepRec) {
    G.levelIdx = idx;
    G.probesLeft = 3;
    if (!keepRec) G.rec[idx] = { collected: 0, cleared: false, probesLeft: 3 };
    G.sim = core.makeState(idx);
    G.screen = 'play';
  }

  function newProbeKeepShards() {
    const collected = G.sim.collected.slice();
    const count = G.sim.collectedCount;
    G.sim = core.makeState(G.levelIdx);
    G.sim.collected = collected;
    G.sim.collectedCount = count;
  }

  function onFlightEnd() {
    syncCollected();
    if (G.sim.status === 'cleared') {
      G.rec[G.levelIdx].cleared = true;
      G.rec[G.levelIdx].probesLeft = G.probesLeft;
      G.screen = 'clear';
      if (G.auto) {
        G.autoPhase = 'banner';
        G.autoTicks = 0;
      }
      return;
    }
    // Crashed / lost / spent.
    G.probesLeft -= 1;
    if (G.probesLeft > 0) {
      newProbeKeepShards();
      if (G.auto) {
        // Relaunch the same solution after a short aim pause.
        G.autoPhase = 'aim';
        G.autoTicks = 0;
      }
    } else {
      G.screen = 'over';
    }
  }

  function physicsTick(substeps) {
    G.frame++;
    if (G.sim.status !== 'flying') return;
    for (let k = 0; k < substeps; k++) {
      if (G.sim.status !== 'flying') break;
      core.step(G.sim);
    }
    syncCollected();
    if (G.sim.status !== 'flying') onFlightEnd();
  }

  // Autoplay schedule: 1 tick = 3 physics steps = 1/40 s.
  // title 120 ticks (3 s) · aim 28 (0.7 s) · flight · banner 32 (0.8 s).
  function autoTick() {
    if (G.autoPhase === 'title') {
      G.frame++;
      G.autoTicks++;
      if (G.autoTicks >= 120) {
        startLevel(0);
        G.autoPhase = 'aim';
        G.autoTicks = 0;
      }
      return;
    }
    if (G.autoPhase === 'aim') {
      G.frame++;
      G.autoTicks++;
      if (G.autoTicks >= 28) {
        const s = SOLUTIONS[G.levelIdx];
        core.launch(G.sim, s.deg, s.speed);
        G.autoPhase = 'flight';
      }
      return;
    }
    if (G.autoPhase === 'flight') {
      physicsTick(3);
      return;
    }
    if (G.autoPhase === 'banner') {
      G.frame++;
      G.autoTicks++;
      if (G.autoTicks >= 32) {
        if (G.levelIdx >= 4) {
          G.screen = 'win';
          G.autoPhase = 'win';
        } else {
          startLevel(G.levelIdx + 1);
          G.autoPhase = 'aim';
          G.autoTicks = 0;
        }
      }
      return;
    }
    // win: hold the frame.
    G.frame++;
  }

  function renderClip(n) {
    G.auto = true;
    G.screen = 'title';
    G.autoPhase = 'title';
    G.autoTicks = 0;
    G.frame = 0;
    G.sim = core.makeState(0);
    for (let t = 0; t < n; t++) autoTick();
    draw();
  }

  // ---------- input ----------
  function canvasPos(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * core.W,
      y: ((e.clientY - r.top) / r.height) * core.H,
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    const p = canvasPos(e);
    if (G.screen === 'title') {
      startLevel(0);
      return;
    }
    if (G.screen === 'clear') {
      if (G.levelIdx >= 4) {
        G.screen = 'win';
      } else {
        startLevel(G.levelIdx + 1);
      }
      return;
    }
    if (G.screen !== 'play' || G.sim.status !== 'aiming') return;
    const a = level().start;
    if (Math.hypot(p.x - a.x, p.y - a.y) <= 90) {
      G.aiming = true;
      G.aim = p;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (G.aiming) G.aim = canvasPos(e);
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!G.aiming) return;
    G.aiming = false;
    const p = canvasPos(e);
    const a = level().start;
    const dx = a.x - p.x;
    const dy = a.y - p.y;
    const raw = Math.hypot(dx, dy) * core.LAUNCH_K;
    const speed = Math.min(raw, core.MAX_SPEED);
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (deg < 0) deg += 360;
    if (speed > 0) core.launch(G.sim, deg, speed);
    G.aim = null;
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'r' || e.key === 'R') {
      if (G.screen === 'play' || G.screen === 'over' || G.screen === 'clear') {
        startLevel(G.levelIdx);
      }
    }
    if (e.key === 'n' || e.key === 'N') {
      if (G.screen === 'clear' && G.levelIdx < 4) startLevel(G.levelIdx + 1);
      else if (G.screen === 'clear') G.screen = 'win';
    }
  });

  // ---------- boot ----------
  if (params.has('clip')) {
    renderClip(parseInt(params.get('clip'), 10) || 0);
  } else if (params.get('shot') === 'title') {
    draw();
  } else if (params.get('shot') === 'flight') {
    const lv = Math.min(4, Math.max(0, parseInt(params.get('level') || '0', 10)));
    const frame = parseInt(params.get('frame') || '0', 10);
    G.levelIdx = lv;
    G.probesLeft = 3;
    G.sim = core.makeState(lv);
    G.screen = 'play';
    const s = SOLUTIONS[lv];
    core.launch(G.sim, s.deg, s.speed);
    // frame counts autoplay ticks (3 physics steps each), the same unit as
    // ?clip=; the flight stops early once it clears, so the still shows the
    // completed trail with every shard collected.
    for (let i = 0; i < frame * 3 && G.sim.status === 'flying'; i++) core.step(G.sim);
    G.frame = frame;
    syncCollected();
    draw();
  } else if (params.get('shot') === 'win') {
    G.rec = core.LEVELS.map((l) => ({
      collected: l.shards.length,
      cleared: true,
      probesLeft: 2,
    }));
    G.levelIdx = 4;
    G.sim = core.makeState(4);
    G.sim.collected = G.sim.collected.map(() => true);
    G.sim.collectedCount = 5;
    G.screen = 'win';
    draw();
  } else {
    // Interactive / autoplay live loop.
    draw();
    (function loop() {
      requestAnimationFrame(loop);
      if (G.auto) autoTick();
      else {
        G.frame++;
        physicsTick(2);
      }
      draw();
    })();
  }
})();

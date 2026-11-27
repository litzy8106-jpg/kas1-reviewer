/* Inherited Currents — generative algorithm (p5.js instance mode).
   Threads cross a field split into successive "regimes". Each regime has its own noise style.
   One narrow channel at a fixed height ignores every regime: threads that enter it are captured
   and run straight through all of them. A few "resistant" threads keep part of their own heading
   and braid together when they pass close. Same seed -> same image. */
function inheritedCurrents(p, opts) {
  const o = Object.assign({
    seed: 1898, width: 1200, height: 675, regimes: 4, threads: 1400, steps: 900,
    capture: 9, chanPos: 0.36, resist: 0.06, coupling: 0.55, blend: 0.07,
    animate: true, stepsPerFrame: 60, theme: 'dark', parent: null, onDone: null
  }, opts || {});
  const THEMES = {
    dark:  { bg: '#15120e', regime: ['#c0683c', '#b48242', '#8f8a5e', '#6c8a78', '#6d7d93'], cap: '#efe2b8', braid: '#ff9b5c', a: 18, capA: 26 },
    light: { bg: '#f3efe6', regime: ['#a4532c', '#94692e', '#6f6c42', '#4d6b5b', '#4d5d74'], cap: '#2a2018', braid: '#d0461c', a: 20, capA: 30 }
  };
  let T, regimes = [], parts = [], grid, done = false, stepCount = 0;

  function smooth(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }

  function buildRegimes() {
    regimes = [];
    const n = o.regimes;
    let edges = [0];
    for (let k = 1; k < n; k++) edges.push((k / n + p.random(-0.035, 0.035)) * o.width);
    edges.push(o.width);
    for (let k = 0; k < n; k++) {
      regimes.push({
        x0: edges[k], x1: edges[k + 1],
        scale: p.random(0.0016, 0.0062),
        amp: p.random(0.45, 1.35),
        bias: p.random(-0.42, 0.42),
        octave: p.random(0.25, 0.6),
        z: k * 31.7
      });
    }
  }

  function regimeAngle(r, x, y) {
    const a = p.noise(x * r.scale, y * r.scale, r.z);
    const b = p.noise(x * r.scale * 3.1, y * r.scale * 3.1, r.z + 9.3);
    return (a - 0.5) * Math.PI * 2 * r.amp + (b - 0.5) * Math.PI * r.octave + r.bias;
  }

  function fieldAngle(x, y) {
    // smooth blend across regime boundaries so each change reads as style, not seam
    const bw = o.blend * o.width;
    let sum = 0, wsum = 0;
    for (const r of regimes) {
      const w = smooth((x - (r.x0 - bw)) / (2 * bw)) * (1 - smooth((x - (r.x1 - bw)) / (2 * bw)));
      if (w > 0.0005) { sum += regimeAngle(r, x, y) * w; wsum += w; }
    }
    return wsum ? sum / wsum : 0;
  }

  function regimeIndex(x) {
    for (let k = 0; k < regimes.length; k++) if (x < regimes[k].x1) return k;
    return regimes.length - 1;
  }

  function spawn(pt, first) {
    pt.x = first ? p.random(-o.width * 0.15, o.width * 0.05) : p.random(-40, 0);
    pt.y = p.random(o.height * 0.02, o.height * 0.98);
    pt.px = pt.x; pt.py = pt.y;
    pt.cap = Math.abs(pt.y - o.chanPos * o.height) < o.capture * 2.2;
    pt.res = p.random() < o.resist ? p.random(0.35, 0.7) : 0;
    pt.own = p.random(-0.5, 0.5);
    pt.heat = 0;
    pt.off = p.randomGaussian(0, o.capture * 0.35);
    pt.speed = p.random(1.1, 1.9);
  }

  function setup() {
    p.pixelDensity(Math.min(2, window.devicePixelRatio || 1));
    const c = p.createCanvas(o.width, o.height);
    if (o.parent) c.parent(o.parent);
    p.randomSeed(o.seed); p.noiseSeed(o.seed);
    T = THEMES[o.theme] || THEMES.dark;
    p.background(T.bg);
    buildRegimes();
    parts = [];
    for (let i = 0; i < o.threads; i++) { const pt = {}; spawn(pt, true); parts.push(pt); }
    stepCount = 0; done = false;
    if (!o.animate) { while (!done) advance(o.stepsPerFrame * 4); }
  }

  function advance(n) {
    const y0 = o.chanPos * o.height;
    const cell = 18;
    for (let s = 0; s < n && !done; s++) {
      // spatial hash of resistant threads for braiding
      grid = new Map();
      for (let i = 0; i < parts.length; i++) {
        const q = parts[i];
        if (q.res && !q.cap) {
          const key = ((q.x / cell) | 0) + ',' + ((q.y / cell) | 0);
          let b = grid.get(key); if (!b) grid.set(key, b = []); b.push(i);
        }
      }
      for (let i = 0; i < parts.length; i++) {
        const q = parts[i];
        q.px = q.x; q.py = q.y;
        if (!q.cap && Math.abs(q.y - y0) < o.capture * 0.5 && p.random() < 0.004) q.cap = true;
        let ang, sp = q.speed;
        if (q.cap) {
          // the channel: no regime touches it
          ang = (y0 + q.off - q.y) * 0.06 + Math.sin(q.x * 0.004 + q.off) * 0.015; sp *= 1.55;
        } else {
          ang = fieldAngle(q.x, q.y);
          if (q.res) {
            ang = ang * (1 - q.res) + q.own * q.res;
            let cx = 0, cy = 0, cnt = 0, hs = 0;
            const gx = (q.x / cell) | 0, gy = (q.y / cell) | 0;
            for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
              const b = grid.get((gx + dx) + ',' + (gy + dy)); if (!b) continue;
              for (const j of b) if (j !== i) { const r = parts[j]; cx += r.y; hs += r.own; cnt++; }
            }
            if (cnt) {
              q.own += ((hs / cnt) - q.own) * 0.08 * o.coupling;
              ang += ((cx / cnt - q.y) * 0.004) * o.coupling;
              q.heat = Math.min(1, q.heat + 0.06 * cnt);
            } else q.heat *= 0.94;
          }
          // keep the overall drift moving left to right (time)
          ang = Math.max(-1.25, Math.min(1.25, ang));
        }
        q.x += Math.cos(ang) * sp; q.y += Math.sin(ang) * sp;
        if (q.y < -5 || q.y > o.height + 5) { spawn(q, false); continue; }
        draw(q);
        if (q.x > o.width + 5) spawn(q, false);
      }
      stepCount++;
      if (stepCount >= o.steps) { done = true; if (o.onDone) o.onDone(); }
    }
  }

  function draw(q) {
    let col, a, w = 1;
    if (q.cap) { col = p.color(T.cap); a = T.capA; w = 0.9; }
    else if (q.res && q.heat > 0.25) { col = p.lerpColor(p.color(T.regime[regimeIndex(q.x)]), p.color(T.braid), q.heat); a = T.a + 40 * q.heat; w = 1.2; }
    else { col = p.color(T.regime[Math.min(T.regime.length - 1, regimeIndex(q.x))]); a = T.a; }
    col.setAlpha(a);
    p.stroke(col); p.strokeWeight(w);
    p.line(q.px, q.py, q.x, q.y);
  }

  p.setup = setup;
  p.draw = function () {
    if (done) { p.noLoop(); return; }
    advance(o.stepsPerFrame);
  };
  p.restart = function (newOpts) { Object.assign(o, newOpts || {}); p.clear(); setup(); p.loop(); };
}
if (typeof module !== 'undefined') module.exports = inheritedCurrents;

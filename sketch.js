// orange, red and yellow ants
const INK = ["#fd9d24", "#bd0a0a", "#f1b614"];

// Particle budget: the most ants drawn at once, so the page stays smooth.
// (Ants are round dots the size of the leaf-nest ants, so about half as many fill the shapes as before.)
// letters = the NEST lettering + the info button, trails = the ants streaming out of the letters.
// When a layout would need more, a random share is left out and the rest are drawn a little bigger,
// so the letters still look filled. Lower these numbers if a device still lags.
// Dot size compared with the ants on the leaf nest: 1 = exactly the same size (window.ANT_LOOK, nest-ants.js).
// Lower it (e.g. 0.8) if these dots still look bigger because they sit so close together.
// One number = every dot that size; [min, max] = each ant a random size in that range.
const DOT_SIZE = [0.5, 0.6];
const SIZE_STEPS = 3;                   // with a range: dots come in this many sizes (keeps drawing fast)

const MAX_ANTS = {
  laptop: { letters: 3000, trails: 4500 },   // screens 760px wide and up
  phone:  { letters: 1500, trails: 1800 },    // screens under 760px
};

let parts = [];          // every ant
let center = { x: 0, y: 0 };
let shown = 0;           // how far the NEST ants have scattered (0 → 1)
let progress = 0;        // smoothed scroll position, in screen heights of scrolling (0 → TOTAL)
let t0 = 0;
let antScale = 1;       // smaller ants on phones so small letters stay crisp
let typo = null;        // the NEST lettering from assets/typo-intro-nest.png (see loadTypo)
let info = null;        // the info button blob from assets/info-button-landingpage.png
const infoEl = document.getElementById("info");
const aboutEl = document.getElementById("about");

// Slow laptops: after the intro the frame time is measured (the middle value of every 120 frames, so brief
// hitches don't count). If it is above SLOW_FRAME_MS (below ~40 fps) twice in a row, a random 30% of the ants
// fades out over about a second, down to KEEP_AT_LEAST of the original number. Fast computers keep them all.
const SLOW_FRAME_MS = 25;
const KEEP_AT_LEAST = 0.4;
let frameTimes = [], startCount = 0, slowRuns = 0;
// The page timeline, in screen heights of scrolling (1 = scrolling down one full screen):
//   0 → 1  the NEST ants scatter; the first scene (#art1-container, the leaf nest) fades in at the end
//   1 → 2  the leaf nest stays on screen
//   then, for every following scene:
//     1 screen  the current scene scrolls up off the screen while the next scrolls up into it (like a normal page)
//     1 screen  the new scene stays on screen
// Scenes missing from the page are skipped, and the page height is set to fit (TOTAL + 1 screens).
const SCENES = ["art1-container", "art2-container", "art3-container"]
  .map(id => document.getElementById(id))
  .filter(Boolean);
const TOTAL = 2 + (SCENES.length - 1) * 2;
document.body.style.height = (TOTAL + 1) * 100 + "vh";
const FADE = 0.3;         // share of a screen used for a crossfade
let btn = null;         // where the info button sits on screen this layout

// a fresh seed on every page load → a new composition each reload
// (kept for the session so resizing the window re-lays out the same piece)
const SEED = 1 + Math.floor(Math.random() * 2147483645);
let _s = SEED;
const rnd = () => { _s = (_s * 16807) % 2147483647; return (_s - 1) / 2147483646; };
const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
const ease = x => x * x * (3 - 2 * x);

// ---------- build ----------
function build() {
  _s = SEED;
  const W = width, H = height;
  if (W < 10 || H < 10) return;           // window not laid out yet
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d", { willReadFrequently: true });
  const iw = typo.width, ih = typo.height, cuts = typo.cuts;
  const narrow = W < 760;
  const portrait = H > W * 1.15;
  // phones held upright: the letters stack top-to-bottom (N / E / S / T) to use the tall screen
  const vertical = narrow && portrait;
  const NL = cuts.length - 1;
  let boxes, k;                                          // k: image px → screen px
  if (vertical) {
    let mw = 0;
    for (let i = 0; i < NL; i++) mw = Math.max(mw, cuts[i + 1] - cuts[i]);
    const gapK = 1.22;                                   // row pitch relative to letter height
    k = Math.min((W * 0.62) / mw, (H * 0.74) / (NL * ih * gapK));
    center = { x: W / 2, y: H * 0.5 };
    const pitch = ih * k * gapK;
    boxes = [];
    for (let i = 0; i < NL; i++) {
      const y = center.y + (i - (NL - 1) / 2) * pitch, sw = cuts[i + 1] - cuts[i];
      g.drawImage(typo.mask, cuts[i], 0, sw, ih, center.x - sw * k / 2, y - ih * k / 2, sw * k, ih * k);
      boxes.push({ a: y - pitch / 2, b: y + pitch / 2 });
    }
  } else {
    // laptop / tablet: the word sits where the font version used to (centred, a little below middle)
    k = Math.min((W * (narrow ? 0.9 : 0.58)) / iw, (H * 0.22) / ih);
    center = { x: W / 2, y: H * 0.56 };
    const x0 = center.x - iw * k / 2;
    g.drawImage(typo.mask, x0, center.y - ih * k / 2, iw * k, ih * k);
    boxes = [];
    for (let i = 0; i < NL; i++) boxes.push({ a: x0 + cuts[i] * k, b: x0 + cuts[i + 1] * k });
  }
  // info button: position and size come from #info in style.css; the ants fill that box
  {
    const r = infoEl.getBoundingClientRect();
    btn = { x: r.left, y: r.top, w: r.width, h: r.height };
    g.drawImage(info.mask, btn.x, btn.y, btn.w, btn.h);
  }
  const inBtn = (x, y) => x >= btn.x && x <= btn.x + btn.w && y >= btn.y && y <= btn.y + btn.h;
  const size = ih * k / 0.72;                            // same scale the font-size used to give
  const data = g.getImageData(0, 0, W, H).data;
  const inside = (x, y) => { x |= 0; y |= 0;
    return x >= 0 && y >= 0 && x < W && y < H && data[(y * W + x) * 4 + 3] > 100; };

  parts = [];
  const area = W * H;
  antScale = narrow ? 0.62 : 1;
  const step = Math.max(vertical ? 1.9 : narrow ? 1.45 : 2.2, Math.sqrt(area) / 520);
  // on a tall phone the plumes need to reach further up and down than the narrow width suggests
  const lenK = portrait && !vertical ? Math.min(1.9, (H / W) * 0.95) : 1;
  const unit = Math.min(W, H);

  // horizontal word: letters split by x; stacked word: split by y
  const letterOf = (x, y) => { const v = vertical ? y : x;
    for (let i = NL - 1; i >= 0; i--) if (v >= boxes[i].a) return i; return 0; };
  const L = boxes.map(() => ({ tops: [], bots: [], lefts: [], rights: [], all: [] }));

  // --- letter body: dense specks, a bit thinner toward the edges ---
  const body = [];
  for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) {
    const px = x + (rnd() - 0.5) * step * 1.4, py = y + (rnd() - 0.5) * step * 1.4;
    if (!inside(px, py)) continue;
    const d = step * 3;
    const edge = !inside(px + d, py) || !inside(px - d, py) || !inside(px, py + d) || !inside(px, py - d);
    if (edge && rnd() < 0.38) continue;
    if (!inBtn(px, py)) {                                 // the button is ants too, but no plumes start from it
      const l = L[letterOf(px, py)];
      l.all.push({ x: px, y: py });
      if (!inside(px, py - d * 2)) l.tops.push({ x: px, y: py });
      if (!inside(px, py + d * 2)) l.bots.push({ x: px, y: py });
      if (!inside(px + d * 2, py)) l.rights.push({ x: px, y: py });
      if (!inside(px - d * 2, py)) l.lefts.push({ x: px, y: py });
    }
    const b = { x: px, y: py, edge };
    if (edge) {
      b.ox = (!inside(px + d, py) ? 1 : 0) - (!inside(px - d, py) ? 1 : 0);
      b.oy = (!inside(px, py + d) ? 1 : 0) - (!inside(px, py - d) ? 1 : 0);
    }
    body.push(b);
  }
  const pick = arr => arr[(rnd() * arr.length) | 0];
  const topMost = (arr, frac) => arr.slice().sort((a, b) => a.y - b.y).slice(0, Math.max(1, (arr.length * frac) | 0));
  const bottomMost = (arr, frac) => arr.slice().sort((a, b) => b.y - a.y).slice(0, Math.max(1, (arr.length * frac) | 0));

  // --- branching plumes: ants pour out of the letters and fan open like smoke ---
  const dens = (vertical ? 1.8 : 1) * unit / 900;
  const plumes = [];
  const exits = [];     // where each fan leaves the letter — the letter thins out there
  let group = 0, level = 0;
  function plume(x, y, ang, len, w0, depth, rise) {
    level++;
    if (level === 1) {
      len *= lenK;
      group++;
      exits.push({ x, y, ang, R: size * 0.09 + w0 * 0.7 * antScale, n: 0 });
    }
    const pts = [{ x, y }];
    let turn = gauss() * 0.006, a = ang;
    const stp = 5;
    for (let s = 0; s < len; s += stp) {
      turn += gauss() * 0.003; turn *= 0.96;
      a += turn + (rise - a) * 0.006;                // drifts back toward its overall direction
      x += Math.cos(a) * stp; y += Math.sin(a) * stp;
      pts.push({ x, y });
    }
    const fil = [];
    const nf = 3 + ((rnd() * 4) | 0);
    for (let k = 0; k < nf; k++) fil.push({ o: gauss() * 1.1, tw: rnd() * 6 });
    const st = { kind: "plume", pts, width0: w0, ph: rnd() * 10, fil, group };
    plumes.push(st);
    const n = Math.round(len * w0 * 0.16 * dens * (depth ? 0.75 : 1));
    for (let i = 0; i < n; i++) addAnt(0, 0, st, Math.pow(rnd(), 1.45));
    // side branches split off and fan out further
    if (depth < 2) {
      const kids = 1 + ((rnd() * (depth ? 2 : 3)) | 0);
      for (let k = 0; k < kids; k++) {
        const u = 0.22 + rnd() * 0.5, q = pts[(u * (pts.length - 1)) | 0], q2 = pts[Math.min(pts.length - 1, ((u * (pts.length - 1)) | 0) + 2)];
        const ta = Math.atan2(q2.y - q.y, q2.x - q.x);
        const side = rnd() < 0.5 ? -1 : 1;
        const na = ta + side * (0.3 + rnd() * 0.55);
        plume(q.x, q.y, na, len * (0.45 + rnd() * 0.35), w0 * (0.55 + rnd() * 0.2), depth + 1, na);
      }
    }
    level--;
  }
  const UP = -Math.PI / 2, DOWN = Math.PI / 2;
  if (vertical) {
    const midBand = arr => { const q = arr.slice().sort((p, r) => p.y - r.y);
      return q.slice((q.length * 0.25) | 0, Math.max(((q.length * 0.25) | 0) + 1, (q.length * 0.75) | 0)); };
    // crown: fans rising off the top letter
    const top = topMost(L[0].tops, 0.5);
    plume((pick(top) || center).x, (pick(top) || center).y, UP + gauss() * 0.08, H * 0.42, unit * 0.06, 0, UP);
    for (const sgn of [-1, 1]) {
      const pt = pick(top) || center, a = UP + sgn * (0.45 + rnd() * 0.2);
      plume(pt.x, pt.y, a, H * (0.3 + rnd() * 0.1), unit * 0.04, 0, a);
    }
    // every letter sends a fan out sideways, alternating sides and drifting upward
    for (let i = 0; i < NL; i++) {
      const right = i % 2 === 1;
      const src = pick(midBand(right ? L[i].rights : L[i].lefts)) || center;
      const a = right ? -0.35 + gauss() * 0.12 : Math.PI + 0.35 + gauss() * 0.12;
      plume(src.x, src.y, a, unit * (0.6 + rnd() * 0.3), unit * (0.035 + rnd() * 0.015), 0, a + (right ? -0.15 : 0.15));
      if (i > 0 && rnd() < 0.55) {                      // sometimes a smaller one on the other side
        const s2 = pick(midBand(right ? L[i].lefts : L[i].rights)) || center;
        const a2 = right ? Math.PI + 0.2 + gauss() * 0.15 : -0.2 + gauss() * 0.15;
        plume(s2.x, s2.y, a2, unit * (0.4 + rnd() * 0.2), unit * 0.025, 0, a2);
      }
    }
    // roots: trails running down from the foot of the bottom letter
    const foot = bottomMost(L[NL - 1].bots, 0.25);
    for (const off of [-0.35, 0.05, 0.4]) {
      const pt = pick(foot) || center, a = DOWN + off + gauss() * 0.08;
      plume(pt.x, pt.y, a, H * (0.3 + rnd() * 0.12), unit * 0.022, 1, a);
    }
  } else {
    // one rising fan per letter; leans left on the left, right on the right
    for (let i = 0; i < NL; i++) {
      const src = pick(topMost(L[i].tops, 0.5)) || center;
      const lean = NL > 1 ? (i / (NL - 1) - 0.5) * 1.2 : 0;
      const a = UP + lean + gauss() * 0.12;
      plume(src.x, src.y, a, unit * (0.45 + rnd() * 0.3), unit * (0.03 + rnd() * 0.015), 0, a);
    }
    // the big central fan out of the gap between the middle letters
    if (NL > 2) {
      const m = Math.floor(NL / 2);
      const tp = topMost(L[m - 1].rights.concat(L[m].lefts), 0.35);
      const src = pick(tp) || center;
      plume(src.x, src.y, UP + gauss() * 0.08, unit * 0.65, unit * 0.05, 0, UP);
    }
    // a sideways fan off the last letter, and trails running down from the right half
    if (NL > 1) {
      const last = L[NL - 1];
      const r = pick(topMost(last.rights, 0.5)) || center;
      plume(r.x, r.y, -0.35 + gauss() * 0.1, unit * 0.5, unit * 0.03, 0, -0.5);
      for (let k = 0; k < 2; k++) {
        const li = NL - 1 - k; if (li < 1) break;
        // only from the real underside of the letter, never from inner edges higher up
        const b = pick(bottomMost(L[li].bots, 0.2)) || center;
        const a = Math.PI / 2 + (k ? 0.45 : -0.25) + gauss() * 0.1;
        plume(b.x, b.y, a, unit * (0.4 + rnd() * 0.25), unit * 0.016, 1, a);
      }
    }

    // --- extra activity around the first letter (N): a fan off its left side and a trail down from its foot ---
    {
      const first = L[0];
      const l = pick(topMost(first.lefts, 0.45)) || center;
      plume(l.x, l.y, Math.PI + 0.45 + gauss() * 0.1, unit * (0.45 + rnd() * 0.15), unit * 0.03, 0, Math.PI + 0.55);
      const t2 = pick(topMost(first.tops, 0.5)) || center;
      const a2 = -Math.PI / 2 - 0.25 + gauss() * 0.1;
      plume(t2.x, t2.y, a2, unit * (0.4 + rnd() * 0.2), unit * 0.025, 0, a2);
      const b = pick(bottomMost(first.bots, 0.2)) || center;
      const a3 = Math.PI / 2 + 0.5 + gauss() * 0.1;
      plume(b.x, b.y, a3, unit * (0.45 + rnd() * 0.2), unit * 0.018, 1, a3);
    }
  }

  // --- where branches of different plumes run into each other, ants join them up ---
  const links = [];
  for (let i = 0; i < plumes.length; i++) for (let j = i + 1; j < plumes.length; j++) {
    const A = plumes[i], B = plumes[j];
    if (A.group === B.group) continue;
    let best = null;
    for (let m = 0; m < A.pts.length; m += 3) {
      const ua = m / (A.pts.length - 1); if (ua < 0.2) continue;
      for (let n = 0; n < B.pts.length; n += 3) {
        const ub = n / (B.pts.length - 1); if (ub < 0.2) continue;
        const d = Math.hypot(A.pts[m].x - B.pts[n].x, A.pts[m].y - B.pts[n].y);
        if (!best || d < best.d) best = { d, p: A.pts[m], q: B.pts[n], A, B };
      }
    }
    if (best && best.d < unit * 0.16 && best.d > unit * 0.015) links.push(best);
  }
  links.sort((x, y) => x.d - y.d);
  const usedPair = new Set();
  let made = 0;
  for (const k of links) {
    const key = Math.min(k.A.group, k.B.group) + "-" + Math.max(k.A.group, k.B.group);
    if (usedPair.has(key) || made >= 7) continue;
    usedPair.add(key); made++;
    const s0 = k.p, s1 = k.q;
    const mx = (s0.x + s1.x) / 2, my = (s0.y + s1.y) / 2;
    const nx = -(s1.y - s0.y), ny = s1.x - s0.x, nl = Math.hypot(nx, ny) || 1;
    const bend = gauss() * k.d * 0.35;
    const cx = mx + nx / nl * bend, cy = my + ny / nl * bend;
    const pts = [];
    const steps = Math.max(6, k.d / 4);
    for (let j = 0; j <= steps; j++) {
      const u = j / steps, v = 1 - u;
      pts.push({ x: v * v * s0.x + 2 * v * u * cx + u * u * s1.x, y: v * v * s0.y + 2 * v * u * cy + u * u * s1.y });
    }
    const st = { kind: "bridge", pts, width0: unit * (0.012 + rnd() * 0.012), ph: rnd() * 10 };
    const n = Math.round(k.d * (0.8 + rnd() * 0.6) * dens * 1.6);
    for (let j = 0; j < n; j++) {
      addAnt(0, 0, st, rnd());
      parts[parts.length - 1].sp *= rnd() < 0.5 ? -1 : 1;
    }
  }

  // --- between letters: just a few stray ants weaving across the gaps ---
  const capH = size * 0.72;
  for (let i = 0; i < NL - 1; i++) {
    const A = vertical ? L[i].bots : L[i].rights, B = vertical ? L[i + 1].tops : L[i + 1].lefts;
    if (!A.length || !B.length) continue;
    const n = Math.round((14 + rnd() * 14) * (unit / 700) * (vertical ? 1.6 : 1));
    if (vertical) {
      const ay = bottomMost(A, 0.3).reduce((s, p) => s + p.y, 0) / bottomMost(A, 0.3).length;
      const by = topMost(B, 0.3).reduce((s, p) => s + p.y, 0) / topMost(B, 0.3).length;
      for (let k = 0; k < n; k++) addAnt(center.x + gauss() * size * 0.22, ay + (by - ay) * rnd() + gauss() * step * 2, null, 0);
    } else {
      const ax = A.reduce((s, p) => s + p.x, 0) / A.length, bx = B.reduce((s, p) => s + p.x, 0) / B.length;
      for (let k = 0; k < n; k++) addAnt(ax + (bx - ax) * rnd() + gauss() * step * 2, center.y + gauss() * capH * 0.3, null, 0);
    }
  }

  // --- the letter itself: thinned and dissolving wherever a plume drains ants out of it ---
  for (const b of body) {
    let best = null, bf = 0;
    for (const e of exits) {
      const f = Math.exp(-((b.x - e.x) ** 2 + (b.y - e.y) ** 2) / (e.R * e.R));
      if (f > bf) { bf = f; best = e; }
    }
    if (best && rnd() < 0.7 * bf) { best.n++; continue; }     // this ant walked off into the plume
    let hx = b.x, hy = b.y;
    if (best && bf > 0.02) {                                     // stretched toward the exit
      hx += (best.x - hx) * bf * 0.22 + Math.cos(best.ang) * bf * best.R * 0.35 + gauss() * bf * step * 1.5;
      hy += (best.y - hy) * bf * 0.22 + Math.sin(best.ang) * bf * best.R * 0.35 + gauss() * bf * step * 1.5;
    }
    addAnt(hx, hy, null, 0);
    const a = parts[parts.length - 1];
    a.diss = bf;                                                 // loosened ants wander further
    if (inBtn(b.x, b.y)) a.btn = 1;                              // part of the info button (script.js copies these)
    if (b.edge) {
      a.edge = 1;
      // loose ants milling just outside the stroke, so the outline frays like a real crowd
      if (rnd() < 0.18) {
        const r = step * (1 + Math.abs(gauss()) * 1.6);
        addAnt(b.x + b.ox * r + gauss() * step, b.y + b.oy * r + gauss() * step, null, 0);
        parts[parts.length - 1].edge = 1;
        if (inBtn(b.x, b.y)) parts[parts.length - 1].btn = 1;
      }
    }
  }

  // --- a few loose wanderers ---
  for (let i = 0; i < (narrow ? 40 : 90); i++) addAnt(rnd() * W, rnd() * H, null, 0, true);

  // --- keep within the particle budget ---
  const budget = narrow ? MAX_ANTS.phone : MAX_ANTS.laptop;
  parts = fitBudget(parts.filter(p => !p.stream), budget.letters)
    .concat(fitBudget(parts.filter(p => p.stream), budget.trails));

  // stable draw order by colour → fewer state changes
  parts.sort((a, b) => a.c - b.c);
}

// Keeps a random "max" of the ants in a list. The kept ones get bigger
// (by less than the share removed) so the shape keeps about the same weight.
function fitBudget(list, max) {
  if (list.length <= max) return list;
  const keep = max / list.length;
  const grow = Math.min(1.8, Math.pow(keep, -0.4));
  const out = list.filter(() => rnd() < keep);
  for (const p of out) { p.w *= grow; p.h *= grow; }
  return out;
}


function addAnt(x, y, stream, u, loose) {
  const ang = Math.atan2(y - center.y, x - center.x);
  const out = stream ? Math.atan2(stream.pts[stream.pts.length - 1].y - center.y, stream.pts[stream.pts.length - 1].x - center.x) : ang;
  const dir = out + gauss() * 0.9;
  parts.push({
    hx: x, hy: y, stream, u,
    // walking pace in px/frame, turned into a step along the path
    sp: stream ? (0.09 + rnd() * 0.12) / Math.max(40, stream.pts.length * (stream.kind === "plume" ? 5 : 4)) : 0, wait: 0,
    wx: 0, wy: 0, wh: rnd() * 6.283, diss: 0,
    side: gauss(), fk: (rnd() * 8) | 0,
    w: (1 + rnd() * (stream ? 1.6 : 2.1)) * antScale, h: (1 + rnd() * (stream ? 1.6 : 2.1)) * antScale,
    c: (rnd() * INK.length) | 0,
    scout: rnd() < 0.16 ? 1 : 0,          // drawn a little smaller, like the scouts on the leaf nest
    sz: (rnd() * SIZE_STEPS) | 0,         // which of the SIZE_STEPS dot sizes (only used when DOT_SIZE is a range)
    a: loose ? 0.5 + rnd() * 0.4 : 0.65 + rnd() * 0.35,
    ph: rnd() * 1000, f: 0.6 + rnd() * 1.4,
    // where it flees to on scroll
    ex: Math.cos(dir), ey: Math.sin(dir) - 0.25,
    ed: (0.35 + rnd() * 1.1) * Math.max(width, height),
    delay: rnd() * 0.45,
    swirl: gauss(),
  });
}

function streamPos(p) {
  const P = p.stream.pts;
  let u = p.u;
  const f = u * (P.length - 1), i = Math.min(P.length - 2, f | 0), k = f - i;
  const a = P[i], b = P[i + 1];
  const tx = b.x - a.x, ty = b.y - a.y, tl = Math.hypot(tx, ty) || 1;
  if (p.stream.kind === "bridge") {
    const wid = p.stream.width0 * (0.7 + 0.6 * Math.sin(Math.PI * u));
    const off = p.side * wid * 0.5 + Math.sin(u * 10 + p.stream.ph + frameCount * 0.008) * wid * 0.3;
    return { x: a.x + tx * k - (ty / tl) * off, y: a.y + ty * k + (tx / tl) * off, fade: 1 };
  }
  // plume width: narrow where it leaves the letter, fans wide, frays at the tip
  const wid = p.stream.width0 * (0.35 + 2.6 * Math.pow(u, 0.75)) * (1 - 0.55 * Math.pow(u, 3));
  const wave = Math.sin(u * 14 + p.stream.ph + frameCount * 0.003) * wid * 0.25;
  const fl = p.stream.fil[p.fk % p.stream.fil.length];
  const fo = fl.o * (0.3 + u * 1.4) + Math.sin(u * 9 + fl.tw) * 0.5 * u;   // wisps fan apart along the plume
  const off = (fo + p.side * (0.18 + 0.25 * u)) * wid * 0.6 + wave;
  return { x: a.x + tx * k - (ty / tl) * off, y: a.y + ty * k + (tx / tl) * off, fade: 1 - Math.pow(u, 3) };
}

// ---------- p5 ----------
function setup() {
  const cnv = createCanvas(windowWidth, windowHeight);
  cnv.parent("stage");
  pixelDensity(Math.min(1.5, window.devicePixelRatio || 1));   // capped at 1.5: much less to draw on sharp screens
  const img = document.getElementById("typo"), ib = document.getElementById("info-img");
  // Starts as soon as both images are ready. Not img.decode() alone: on some phones (iPhone Safari) it can
  // fail or never finish for these hidden images, and then the NEST never appeared.
  Promise.all([imageReady(img), imageReady(ib)]).then(() => {
    typo = loadTypo(img); info = makeMask(ib); build(); t0 = millis();
  });
}

// resolves once the <img> has its pixels: already loaded, its load event, or decode(), whichever comes first
// (a failed decode() is ignored; the load event or the check every 100 ms still gets there)
function imageReady(img) {
  return new Promise(resolve => {
    const ok = () => img.complete && img.naturalWidth > 0;
    if (ok()) return resolve();
    let timer = 0;
    const done = () => { if (!ok()) return; clearInterval(timer); resolve(); };
    img.addEventListener("load", done);
    if (img.decode) img.decode().then(done, () => {});
    timer = setInterval(done, 100);
  });
}

// Turns the lettering image into an alpha mask and finds where one letter ends
// and the next begins: the emptiest column near each quarter of the word.
function loadTypo(img) {
  const t = makeMask(img), w = t.width, col = t.col;
  const cuts = [0];
  for (const f of [0.25, 0.5, 0.75]) {
    let best = Math.round(f * w);
    for (let x = Math.round((f - 0.07) * w); x <= Math.round((f + 0.07) * w); x++) if (col[x] < col[best]) best = x;
    cuts.push(best);
  }
  cuts.push(w);
  t.cuts = cuts;
  return t;
}

// Image → alpha mask (dark ink = opaque, rest transparent), plus how much ink each column holds.
function makeMask(img) {
  const w = img.naturalWidth, h = img.naturalHeight;
  const mask = document.createElement("canvas");
  mask.width = w; mask.height = h;
  const m = mask.getContext("2d", { willReadFrequently: true });
  m.drawImage(img, 0, 0);
  const id = m.getImageData(0, 0, w, h), d = id.data;
  const col = new Array(w).fill(0);
  for (let i = 0; i < d.length; i += 4) {
    const ink = d[i + 3] > 100 && d[i] + d[i + 1] + d[i + 2] < 384;   // dark and not transparent
    d[i] = d[i + 1] = d[i + 2] = 0; d[i + 3] = ink ? 255 : 0;
    if (ink) col[(i / 4) % w]++;
  }
  m.putImageData(id, 0, 0);
  return { mask, width: w, height: h, col };
}

// Shows each scene by how far the page has been scrolled.
// progress (eased) drives the leaf nest's fade-in; raw (the scroll itself, not eased) drives the
// scrolling between scenes, so those move exactly with the scroll, like a normal page.
function updateScenes(raw) {
  const fadeIn = ease(clamp01((progress - (1 - FADE)) / FADE));   // leaf nest: 0 → 1 at the end of the NEST
  const last = SCENES.length - 1;
  let above = 0;                                                    // how visible the scene above this one is
  SCENES.forEach((el, i) => {
    const comeIn = i === 0 ? 1 : clamp01(raw - 2 * i);             // 0 → 1 while it scrolls up into the screen
    const goOut = i === last ? 0 : clamp01(raw - 2 * (i + 1));     // 0 → 1 while it scrolls up off the screen
    // Like sections of a normal web page: while a scene waits just below the screen it is already
    // shown (as visible as the scene above), so anything sticking out of its top (the yellow leaf)
    // peeks in at the bottom of the screen and then scrolls up with it.
    let opacity;
    if (goOut >= 1) opacity = 0;                                    // gone off the top
    else if (i === 0) opacity = fadeIn;                             // the leaf nest fades in after the NEST
    else opacity = comeIn > 0 ? 1 : above;                          // waiting below: as visible as the scene above
    setScene(el, opacity, 1, ((1 - comeIn) - goOut) * 100);       // scale 1: scenes only fade or scroll, never zoom
    above = opacity;
  });
}

// opacity 0 → 1, scale, and a vertical shift in % of the screen height (negative = up)
function setScene(el, opacity, scale, shiftVh) {
  if (!el) return;
  el.style.opacity = opacity;
  el.style.visibility = opacity > 0 ? "visible" : "hidden";
  el.style.transform = "translateY(" + shiftVh + "vh) scale(" + scale + ")";
}

// see SLOW_FRAME_MS above
function thinIfSlow() {
  if (millis() - t0 < 5000) { frameTimes = []; startCount = parts.length; return; }   // let the intro finish first
  frameTimes.push(deltaTime);
  if (frameTimes.length < 120) return;
  // the middle frame time of the last 120 frames: a few slow frames (a hitch, a burst of work elsewhere) don't count
  const median = frameTimes.slice().sort((u, v) => u - v)[frameTimes.length >> 1];
  frameTimes = [];
  slowRuns = median > SLOW_FRAME_MS ? slowRuns + 1 : 0;
  // only when it has been slow twice in a row: 30% of the ants fade out over about a second (see draw)
  if (slowRuns >= 2 && parts.length * 0.7 >= startCount * KEEP_AT_LEAST) {
    slowRuns = 0;
    for (const p of parts) if (p.out === undefined && rnd() < 0.3) p.out = 1;
  }
}

// Radius of one dot on screen: the size of the leaf-nest ants (window.ANT_LOOK from nest-ants.js;
// normal ants or smaller scouts) times DOT_SIZE. Also used by the About close button (script.js).
// DOT_SIZE can be one number or a [min, max] range (then SIZE_STEPS sizes spread over the range).
function dotRadius(scout, sz) {
  const L = window.ANT_LOOK, k = L ? L.scale() : 1;
  const [lo, hi] = Array.isArray(DOT_SIZE) ? DOT_SIZE : [DOT_SIZE, DOT_SIZE];
  const f = SIZE_STEPS > 1 ? lo + (hi - lo) * sz / (SIZE_STEPS - 1) : lo;
  return (scout ? (L ? L.scoutRadius : 1.7) : (L ? L.antRadius : 2.4)) * k * f;
}

// Phones fire a resize every time the browser's address bar slides in or out while scrolling.
// The canvas follows at once, but the (heavy) re-layout of the ants waits until the resizing has stopped.
let rebuildTimer = 0;
function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(() => { if (typo && info) build(); }, 250);
}

function draw() {
  if (aboutEl && !aboutEl.hidden) return;   // the About panel covers the screen: no need to animate behind it
  clear();
  if (!parts.length) return;
  thinIfSlow();
  const ctx = drawingContext;
  const max = document.documentElement.scrollHeight - innerHeight;
  const target = max > 0 ? clamp01(scrollY / max) * TOTAL : 0;
  progress += (target - progress) * 0.045;                     // eased, so scenes glide rather than jump
  shown = clamp01(progress);                                   // scene 1: the NEST ants scatter
  infoEl.style.pointerEvents = shown > 0.3 ? "none" : "auto";   // once its ants have scattered, it stops being clickable
  updateScenes(target);

  // intro: ants gather into the word during the first ~2.8s
  const intro = 1 - ease(clamp01((millis() - t0) / 4500));
  const D = Math.max(shown, intro);
  // every ant has faded out once D passes ~0.87 (see the scatter below), so stop working here:
  // this frees the CPU for the leaf-nest colonies (nest-ants.js) shown at the end of the scroll
  if (D > 0.92) return;

  const t = frameCount * 0.007;
  // Ants are drawn as round dots exactly the size of the ants on the leaf nest (window.ANT_LOOK from
  // nest-ants.js: normal ants and smaller scouts, scaled like there). To keep 25,000 dots fast they are
  // drawn in batches: one path per colour, dot size and opacity step (opacity rounded to 8 steps).
  const STEPS = 8, batches = [];
  let gone = false;
  for (const p of parts) {
    if (p.out !== undefined && (p.out -= 0.02) <= 0) { gone = true; continue; }   // thinned out: fading away
    let x, y, a = p.a;
    if (p.stream) {
      if (p.wait > 0) p.wait--;                                  // stopped: sniffing / touching antennae
      else {
        if (Math.random() < 0.006) p.wait = (15 + Math.random() * 60) | 0;
        p.u += p.sp * (0.6 + Math.random() * 0.8);
        if (p.u > 1) p.u -= 1; else if (p.u < 0) p.u += 1;
      }
      const q = streamPos(p);
      x = q.x; y = q.y; a *= q.fade;
    } else { x = p.hx; y = p.hy; }
    if (!p.stream) {
      // milling: a short random walk around its spot, at about the same pace as the trail ants
      if (p.wait > 0) p.wait--;
      else {
        if (Math.random() < 0.006) p.wait = (15 + Math.random() * 60) | 0;
        p.wh += (Math.random() - 0.5) * 0.7;
        const sp = (0.07 + 0.05 * p.f) * antScale;
        p.wx += Math.cos(p.wh) * sp; p.wy += Math.sin(p.wh) * sp;
        const lim = (2.5 + p.diss * 10) * antScale;                   // dissolving ants roam further
        if (p.wx * p.wx + p.wy * p.wy > lim * lim) p.wh = Math.atan2(-p.wy, -p.wx) + (Math.random() - 0.5) * 1.2;
      }
      x += p.wx; y += p.wy;
      if (p.diss > 0.05) a *= 1 - p.diss * 0.35;
    } else {
      x += Math.sin(t * p.f + p.ph) * 0.6;
      y += Math.cos(t * 0.9 * p.f + p.ph) * 0.6;
    }
    if (p.edge) {   // the outline slowly breathes in a travelling wave
      x += Math.sin(t * 0.8 + p.hy * 0.035 + p.hx * 0.01) * 1.3 * antScale;
      y += Math.cos(t * 0.7 + p.hx * 0.03 - p.hy * 0.01) * 1.3 * antScale;
    }

    // scatter
    const d = ease(clamp01((D - p.delay * (1 - intro)) / (1 - p.delay * (1 - intro) + 1e-6)));
    if (d > 0) {
      const dist = p.ed * d;
      x += p.ex * dist + Math.sin(d * 6 + p.ph) * p.swirl * 40 * d;
      y += p.ey * dist + Math.cos(d * 5 + p.ph) * p.swirl * 40 * d;
      a *= 1 - ease(clamp01((d - 0.25) / 0.6));
    }
    if (p.out !== undefined) a *= p.out;
    if (a < 0.02) continue;
    const step = Math.max(0, Math.min(STEPS - 1, Math.round(a * STEPS) - 1));   // opacity step 0 … STEPS-1
    const key = ((p.c * 2 + p.scout) * SIZE_STEPS + p.sz) * STEPS + step;
    (batches[key] || (batches[key] = [])).push(x, y);
  }
  if (gone) parts = parts.filter(p => !(p.out <= 0));
  for (let key = 0; key < batches.length; key++) {
    const pts = batches[key];
    if (!pts) continue;
    const step = key % STEPS, rest = (key - step) / STEPS, sz = rest % SIZE_STEPS, kind = (rest - sz) / SIZE_STEPS;
    const c = kind >> 1, r = dotRadius(kind & 1, sz);
    ctx.globalAlpha = (step + 1) / STEPS;
    ctx.fillStyle = INK[c];
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      ctx.moveTo(pts[i] + r, pts[i + 1]);
      ctx.arc(pts[i], pts[i + 1], r, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

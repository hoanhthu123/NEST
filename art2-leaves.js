/**
 * Scene with #art2-container — yellow leaves and their ants.
 * Small yellow leaves pop up at random spots now and then, each with a few ant dots milling on it.
 * Click (or tap) a yellow leaf: it disappears, and its ants walk over to the big green leaf in the
 * bottom-left corner (#art2-green-leaf) and join one of the 1–2 groups of blue ants already living there,
 * roaming around with them like ants. Leaves nobody clicks fade away after a while.
 *
 * Runs as its own p5 instance on a transparent canvas inside #art2-ants (covering the scene).
 * It starts fresh each time the scene appears and pauses while it is hidden.
 */
(() => {
  const host = document.getElementById('art2-ants');
  const scene = document.getElementById('art2-container');
  const greenLeaf = document.getElementById('art2-green-leaf');
  const text = scene.querySelector('.art2-text--first');                 // corner text, 1st line: shown after enough clicks
  const text2 = scene.querySelector('.art2-text--second');               // corner text, 2nd line: shown a few clicks later
  const textBox = scene.querySelector('.art2-text-container');           // the yellow leaves keep off the whole text block
  if (!host || !scene || !greenLeaf) return;

  // ---------- settings ----------
  const CONFIG = {
    leafFiles: ['assets/yellow-leaf-1.png', 'assets/yellow-leaf-2.png'],
    leafLength: [260, 370],     // px on a 900px-tall screen; scales with the screen
    maxLeaves: 1,               // yellow leaves on screen at once
    popEvery: [3.5, 6],         // s between new yellow leaves (random between min and max)
    leafLife: 12,               // s a yellow leaf stays if nobody clicks it, then it fades away
    popTime: 1.2,               // s for a leaf (and its ants) to fade in gently
    vanishTime: 0.5,            // s for a clicked leaf to fade out
    antsPerLeaf: [6, 8],
    // dot size, trail width and pace come from the leaf nest's ants (window.ANT_LOOK, nest-ants.js),
    // so the ants here look and move exactly like those; these are only used if that is missing
    antRadius: 2.4,             // px
    antColor: 'rgb(241, 182, 20)', // the yellow of the yellow colonies on the leaf nest
    // trails: the same look as the ants on the leaf nest (nest-ants.js)
    trailWidth: 1.3,            // px
    trailFrames: 12,            // frames a fresh trail takes to turn from light blue to its settled colour
    trailFeedbackFade: 0.0042,  // how fast the trails of ants milling on a leaf fade (light blue → green)
    routeTrailFadeRate: 0.0038, // how fast the trails of ants walking to the green leaf fade (light blue → blue)
    walkSpeed: 180,             // px per second while walking to the green leaf (fallback)
    clicksToShowText: [5, 6],   // the corner text's 1st line appears after this many yellow leaves are clicked
    moreClicksForLine2: 3,      // and its 2nd line after this many more
    maxSettled: 160,            // yellow ants kept on the green leaf (the oldest leave when there are more)
    // groups of blue ants already living on the green leaf (colours as on the leaf nest)
    blueGroups: [2, 3],         // how many groups (min, max); there are always at least 2
    antsPerBlueGroup: [14, 22],
    blueColors: ['rgb(23, 130, 177)', 'rgb(81, 164, 194)'],   // dark blue, light blue (one per group)
    groupRadius: [40, 70],      // px: how far a group's ants roam from its centre (on a 900px-tall screen)
    roamSpeed: 90,              // px per second while roaming with the group (fallback)
    margin: 0.08,               // keep new leaves this share of the screen away from the edges
  };

  const leafImgs = CONFIG.leafFiles.map(src => { const im = new Image(); im.src = src; return im; });

  // the leaf nest's ant look (see nest-ants.js), or the fallbacks above
  const LOOK = () => window.ANT_LOOK || {
    scale: () => 1, antRadius: CONFIG.antRadius, scoutRadius: CONFIG.antRadius * 0.7, scoutRatio: 0.16,
    trailWidth: CONFIG.trailWidth, speedVariation: 0.3, settleMinSpeed: 0.35,
    walkPxPerSec: () => CONFIG.roamSpeed, travelPxPerSec: () => CONFIG.walkSpeed, settlePx: () => 15,
  };
  // a new ant's dot size and pace, picked the way the leaf nest picks them
  function antLook(p) {
    const L = LOOK(), scout = p.random() < L.scoutRatio;
    return {
      r: (scout ? L.scoutRadius : L.antRadius) * L.scale(),
      speedMul: 1 + (p.random() - 0.5) * 2 * L.speedVariation,
    };
  }

  new p5((p) => {
    let clicks = 0, clicksNeeded = 5;   // yellow leaves clicked so far, and how many it takes to show the text
    let leaves = [], ants = [], groups = [], nextPop = 0, t = 0, running = false, S = 1;
    let trailLayer = null, routeLayer = null, greenFadeAccum = 0, blueFadeAccum = 0, freshTrails = [];

    p.setup = () => {
      const cnv = p.createCanvas(p.windowWidth, p.windowHeight).parent(host);
      p.pixelDensity(Math.min(2, window.devicePixelRatio || 1));
      cnv.elt.addEventListener('pointerdown', onPointerDown);
    };
    p.windowResized = () => { p.resizeCanvas(p.windowWidth, p.windowHeight); reset(); };   // also rebuilds the trail layers

    const visible = () => parseFloat(scene.style.opacity) || 0;
    const ease = (x) => x * x * (3 - 2 * x);
    function reset() {
      leaves = []; ants = []; groups = []; t = 0; nextPop = 0.6;
      // the corner text starts hidden and appears after 5–6 clicked yellow leaves (starts over with the scene)
      clicks = 0;
      clicksNeeded = Math.floor(p.random(CONFIG.clicksToShowText[0], CONFIG.clicksToShowText[1] + 1));
      if (text) text.classList.remove('is-shown');
      if (text2) text2.classList.remove('is-shown');
      S = Math.min(p.width, p.height) / 900;
      makeBlueGroups();
      trailLayer = makeLayer(); routeLayer = makeLayer(); greenFadeAccum = blueFadeAccum = 0; freshTrails = [];
    }

    p.draw = () => {
      p.clear();
      if (visible() < 0.01) { running = false; return; }             // hidden: start over next time
      if (!running) { running = true; reset(); }
      S = Math.min(p.width, p.height) / 900;
      const dt = Math.min(0.05, p.deltaTime / 1000);
      t += dt;

      // new yellow leaves pop up now and then
      if (t >= nextPop) {
        if (leaves.filter(l => !l.gone).length < CONFIG.maxLeaves) popLeaf();
        nextPop = t + p.random(...CONFIG.popEvery);
      }

      const ctx = p.drawingContext;
      drawLeaves(ctx);
      moveAnts(dt);
      updateTrails();
      ctx.drawImage(trailLayer, 0, 0, p.width, p.height);
      drawFreshTrails(ctx, 'worker');
      ctx.drawImage(routeLayer, 0, 0, p.width, p.height);
      drawFreshTrails(ctx, 'route');
      drawAnts(ctx);
      leaves = leaves.filter(l => !(l.gone && t - l.goneAt > CONFIG.vanishTime));
    };

    // ---------- yellow leaves ----------
    function popLeaf() {
      const img = leafImgs[Math.floor(p.random(leafImgs.length))];
      const len = p.random(...CONFIG.leafLength) * S;
      const w = len * (img.naturalWidth / img.naturalHeight || 0.35);
      // a random spot, not on another yellow leaf, the green leaf or the text
      for (let k = 0; k < 30; k++) {
        const m = CONFIG.margin;
        const x = p.random(m, 1 - m) * p.width, y = p.random(m, 1 - m) * p.height;
        if (leaves.some(o => Math.hypot(o.x - x, o.y - y) < (o.len + len) * 0.55)) continue;
        if (onGreenLeaf(x, y, len * 0.6)) continue;
        if (onText(x, y, len * 0.55)) continue;
        const leaf = { x, y, len, w, img, angle: p.random(-Math.PI, Math.PI), born: t, gone: false, goneAt: 0 };
        leaves.push(leaf);
        const n = Math.floor(p.random(CONFIG.antsPerLeaf[0], CONFIG.antsPerLeaf[1] + 1));
        for (let i = 0; i < n; i++) ants.push(makeAnt(leaf));
        return;
      }
    }

    // a point of a leaf: `u` along it (-0.5 stem … 0.5 tip), `v` across it (-0.5 … 0.5), in canvas px
    function leafPoint(l, u, v) {
      const lx = v * l.w, ly = -u * l.len;
      const c = Math.cos(l.angle), s = Math.sin(l.angle);
      return [l.x + lx * c - ly * s, l.y + lx * s + ly * c];
    }

    // is (x, y) inside leaf l (its outline taken as an ellipse)?
    function insideLeaf(l, x, y) {
      const c = Math.cos(l.angle), s = Math.sin(l.angle), dx = x - l.x, dy = y - l.y;
      const lx = dx * c + dy * s, ly = -dx * s + dy * c;
      return (lx / (l.w / 2)) ** 2 + (ly / (l.len / 2)) ** 2 <= 1;
    }

    // how visible a yellow leaf is (0 → 1): fades in when it appears, fades out when clicked
    // or when nobody has clicked it for CONFIG.leafLife seconds
    function leafAlpha(l) {
      if (l.gone) return l.faded ? 0 : 1 - ease(Math.min(1, (t - l.goneAt) / CONFIG.vanishTime));
      const fadeIn = ease(Math.min(1, (t - l.born) / CONFIG.popTime));
      const fadeOut = t - l.born > CONFIG.leafLife ? Math.max(0, 1 - (t - l.born - CONFIG.leafLife) / 1.2) : 1;
      return fadeIn * fadeOut;
    }

    function drawLeaves(ctx) {
      for (const l of leaves) {
        if (!l.img.complete || !l.img.naturalWidth) continue;
        const alpha = leafAlpha(l);                                    // a gentle fade in and out, no zoom
        if (!l.gone && t - l.born > CONFIG.leafLife && alpha <= 0) { l.gone = true; l.goneAt = t; l.faded = true; }
        if (alpha <= 0) continue;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(l.x, l.y);
        ctx.rotate(l.angle);
        ctx.drawImage(l.img, -l.w / 2, -l.len / 2, l.w, l.len);
        ctx.restore();
      }
    }

    function onPointerDown(e) {
      const r = e.target.getBoundingClientRect();
      const x = (e.clientX - r.left) * p.width / r.width, y = (e.clientY - r.top) * p.height / r.height;
      // the top-most yellow leaf under the click
      for (let i = leaves.length - 1; i >= 0; i--) {
        const l = leaves[i];
        if (l.gone || !insideLeaf(l, x, y)) continue;
        l.gone = true; l.goneAt = t;
        for (const a of ants) if (a.leaf === l) sendToGreenLeaf(a);
        clicks++;
        if (clicks >= clicksNeeded && text) text.classList.add('is-shown');     // enough leaves clicked: 1st line
        if (clicks >= clicksNeeded + CONFIG.moreClicksForLine2 && text2) text2.classList.add('is-shown');   // 3 more: 2nd line
        return;
      }
    }

    // ---------- the green leaf in the corner (#art2-green-leaf, a rotated <img>) ----------
    // its centre, turn, length and width on the canvas, read from the page each time
    function greenShape() {
      const cr = p.canvas.getBoundingClientRect(), gr = greenLeaf.getBoundingClientRect();
      const m = new DOMMatrixReadOnly(getComputedStyle(greenLeaf).transform);
      const scale = Math.hypot(m.a, m.b), angle = Math.atan2(m.b, m.a);
      const k = p.width / cr.width;
      return {
        x: (gr.left + gr.width / 2 - cr.left) * k, y: (gr.top + gr.height / 2 - cr.top) * k,
        angle, len: greenLeaf.offsetHeight * scale * k, w: greenLeaf.offsetWidth * scale * k,
      };
    }

    // is (x, y) within pad px of the scene's text?
    function onText(x, y, pad) {
      if (!textBox) return false;
      const cr = p.canvas.getBoundingClientRect(), tr = textBox.getBoundingClientRect(), k = p.width / cr.width;
      const l = (tr.left - cr.left) * k - pad, r = (tr.right - cr.left) * k + pad;
      const tp = (tr.top - cr.top) * k - pad, b = (tr.bottom - cr.top) * k + pad;
      return x > l && x < r && y > tp && y < b;
    }

    function onGreenLeaf(x, y, pad) {
      const g = greenShape();
      return insideLeaf({ ...g, len: g.len + pad * 2, w: g.w + pad * 2 }, x, y);
    }

    // a random spot on the visible part of the green leaf
    // a random spot on the green leaf at least `edge` px inside the screen (so a group there is fully seen);
    // null if none is found
    function greenSpot(spread = 0.4, edge = 20) {
      const g = greenShape();
      for (let k = 0; k < 60; k++) {
        const [x, y] = leafPoint(g, p.random(-spread, spread), p.random(-0.75 * spread, 0.75 * spread));
        if (x > edge && y > edge && x < p.width - edge && y < p.height - edge) return [x, y];
      }
      return null;
    }

    // ---------- ants ----------
    function makeAnt(leaf) {
      const [x, y] = leafPoint(leaf, p.random(-0.35, 0.35), p.random(-0.25, 0.25));
      return {
        leaf, state: 'onLeaf', x, y, hx: x, hy: y, wx: 0, wy: 0, wh: p.random(Math.PI * 2),
        ...antLook(p),
        color: CONFIG.antColor,
        phase: p.random(1000), delay: 0, tx: 0, ty: 0,
      };
    }

    // a clicked leaf's ant heads for the nearest blue group on the green leaf (or, if there is none, any spot)
    function sendToGreenLeaf(a) {
      a.x = a.hx + a.wx; a.y = a.hy + a.wy;
      let g = null, gd = Infinity;
      for (const o of groups) { const d = Math.hypot(o.x - a.x, o.y - a.y); if (d < gd) { gd = d; g = o; } }
      const [tx, ty] = g ? [g.x + p.random(-0.5, 0.5) * g.r, g.y + p.random(-0.5, 0.5) * g.r] : (greenSpot() || [greenShape().x, greenShape().y]);
      a.state = 'walking'; a.tx = tx; a.ty = ty; a.group = g; a.delay = p.random(0, 0.5);
      a.heading = Math.atan2(ty - a.y, tx - a.x);
    }

    // ---------- blue groups on the green leaf ----------
    // 1–2 groups placed on the visible part of the green leaf, apart from each other; their ants roam about
    function makeBlueGroups() {
      const n = Math.max(2, Math.floor(p.random(CONFIG.blueGroups[0], CONFIG.blueGroups[1] + 1)));   // at least 2
      for (let i = 0; i < n; i++) {
        const r = p.random(...CONFIG.groupRadius) * Math.max(0.7, S);
        // the spot farthest from the other groups, with the whole group on screen (searching wider if needed)
        let best = null, bestD = -1;
        for (const spread of [0.3, 0.4, 0.45]) {
          for (let k = 0; k < 30; k++) {
            const spot = greenSpot(spread, r + 10);
            if (!spot) continue;
            const near = groups.reduce((m, o) => Math.min(m, Math.hypot(o.x - spot[0], o.y - spot[1])), Infinity);
            if (near > bestD) { bestD = near; best = spot; }
          }
          if (best && bestD > 2.5 * r) break;                          // far enough apart to read as separate groups
        }
        if (!best) best = greenSpot(0.45, 10) || [greenShape().x, greenShape().y];
        const g = { x: best[0], y: best[1], r, color: CONFIG.blueColors[i % CONFIG.blueColors.length] };
        groups.push(g);
        const count = Math.floor(p.random(CONFIG.antsPerBlueGroup[0], CONFIG.antsPerBlueGroup[1] + 1));
        for (let j = 0; j < count; j++) {
          const ang = p.random(Math.PI * 2), rr = p.random(0, g.r);
          const x = g.x + Math.cos(ang) * rr, y = g.y + Math.sin(ang) * rr;
          ants.push({ state: 'grouped', group: g, x, y, px: x, py: y, heading: p.random(Math.PI * 2),
            ...antLook(p), color: g.color,
            phase: p.random(1000), blue: true, groupedAt: 0 });
        }
      }
    }

    // Roaming with a group, like the ants on the leaf nest: each ant heads for its own roaming point, which
    // drifts slowly around the group's centre; it turns toward it a little at a time with some random wander,
    // slows down near it, and turns back if it is about to walk off the green leaf.
    function roam(a) {
      const g = a.group, k = Math.max(0.7, S);
      const tt = t * 0.18;
      const tx = g.x + (p.noise(a.phase, tt) - 0.5) * 2.6 * g.r;
      const ty = g.y + (p.noise(a.phase + 50, tt) - 0.5) * 2.6 * g.r;
      let diff = Math.atan2(ty - a.y, tx - a.x) - a.heading;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      a.heading += Math.max(-0.18, Math.min(0.18, diff)) + p.random(-0.25, 0.25);
      const d = Math.hypot(tx - a.x, ty - a.y);
      const L = LOOK();                                                // the nest's milling pace, slowing near the point
      const v = L.walkPxPerSec() * a.speedMul * Math.max(L.settleMinSpeed, Math.min(1, d / L.settlePx())) * Math.min(0.05, p.deltaTime / 1000);
      let nx = a.x + Math.cos(a.heading) * v, ny = a.y + Math.sin(a.heading) * v;
      const gl = greenShape();
      if (!insideLeaf({ ...gl, len: gl.len * 0.94, w: gl.w * 0.9 }, nx, ny)) {   // stay on the green leaf
        a.heading = Math.atan2(g.y - a.y, g.x - a.x) + p.random(-0.4, 0.4);
        nx = a.x + Math.cos(a.heading) * v; ny = a.y + Math.sin(a.heading) * v;
      }
      a.x = nx; a.y = ny;
    }

    function moveAnts(dt) {
      for (const a of ants) {
        a.px = a.x; a.py = a.y;
        if (a.state === 'walking') {
          if ((a.delay -= dt) > 0) continue;
          const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy);
          const step = LOOK().travelPxPerSec() * a.speedMul * dt;          // the nest's travelling pace
          if (d <= step) {                                             // arrived: joins the group and roams with it
            a.state = a.group ? 'grouped' : 'settled'; a.groupedAt = t;
            a.hx = a.tx; a.hy = a.ty; a.wx = a.wy = 0;
            continue;
          }
          // walk toward the spot with a small side-to-side wiggle, like an ant
          const wig = Math.sin(t * 9 + a.phase) * 0.6;
          a.x += (dx / d) * step - (dy / d) * wig;
          a.y += (dy / d) * step + (dx / d) * wig;
          a.heading = Math.atan2(dy, dx);
        } else if (a.state === 'grouped') {
          roam(a);
        } else {
          // on a leaf: a short random walk around its spot
          a.wh += p.random(-0.6, 0.6);
          a.wx += Math.cos(a.wh) * 0.25; a.wy += Math.sin(a.wh) * 0.25;
          const lim = 6 * Math.max(0.7, S);
          if (a.wx * a.wx + a.wy * a.wy > lim * lim) a.wh = Math.atan2(-a.wy, -a.wx);
          a.x = a.hx + a.wx; a.y = a.hy + a.wy;
        }
      }
      // ants of a leaf that faded away unclicked go with it; keep the green leaf from overfilling
      ants = ants.filter(a => !(a.state === 'onLeaf' && a.leaf.faded));
      const settled = ants.filter(a => (a.state === 'settled' || a.state === 'grouped') && !a.blue);
      if (settled.length > CONFIG.maxSettled) {
        const drop = new Set(settled.sort((u, v) => u.groupedAt - v.groupedAt).slice(0, settled.length - CONFIG.maxSettled));
        ants = ants.filter(a => !drop.has(a));
      }
    }

    // ---------- trails: the same system and colours as the leaf nest (nest-ants.js) ----------
    // Each frame every ant leaves a short segment from where it was to where it is. Fresh segments are kept
    // for CONFIG.trailFrames frames and drawn turning from light blue to their settled colour, then they are
    // painted onto a layer that slowly fades: green for ants milling on a leaf, blue for ants on the move.
    const BLUE_LIGHT = { r: 81, g: 164, b: 194 }, BLUE = { r: 23, g: 130, b: 177 }, GREEN = { r: 179, g: 212, b: 74 };
    const mix = (a, b, k) => `${Math.round(a.r + (b.r - a.r) * k)}, ${Math.round(a.g + (b.g - a.g) * k)}, ${Math.round(a.b + (b.b - a.b) * k)}`;

    function makeLayer() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(p.width * dpr)); c.height = Math.max(1, Math.round(p.height * dpr));
      c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
      return c;
    }

    // fades a layer a tiny bit; small fades are saved up and applied together (like nest-ants.js)
    function fadeLayer(layer, accum, rate) {
      const next = Math.max(0, accum) + rate;
      if (next < 0.042) return next;
      const g = layer.getContext('2d');
      g.save();
      g.globalCompositeOperation = 'destination-out';
      g.fillStyle = `rgba(0, 0, 0, ${Math.min(0.25, next).toFixed(4)})`;
      g.fillRect(0, 0, p.width, p.height);
      g.restore();
      return 0;
    }

    function trailStyle(kind, age) {                                  // age 0 (fresh) → 1 (settled)
      const w = LOOK().trailWidth * LOOK().scale();                    // the nest's trail width
      if (kind === 'worker') return { color: `rgba(${mix(BLUE_LIGHT, GREEN, age)}, ${0.7 + 0.2 * age})`, width: Math.max(0.8, w * 0.82) };
      return { color: `rgba(${mix(BLUE_LIGHT, BLUE, age)}, 0.88)`, width: Math.max(1, w * 1.05) };
    }

    function strokeSegments(ctx, segs, kind, age) {
      if (!segs.length) return;
      const st = trailStyle(kind, age);
      ctx.strokeStyle = st.color; ctx.lineWidth = st.width;
      ctx.beginPath();
      for (const [x0, y0, x1, y1] of segs) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); }
      ctx.stroke();
    }

    function updateTrails() {
      greenFadeAccum = fadeLayer(trailLayer, greenFadeAccum, CONFIG.trailFeedbackFade);
      blueFadeAccum = fadeLayer(routeLayer, blueFadeAccum, CONFIG.routeTrailFadeRate);
      const batch = { worker: [], route: [] };
      for (const a of ants) {
        if (a.px === undefined || (a.state === 'walking' && a.delay > 0)) continue;
        if (a.state === 'onLeaf' && !a.leaf.gone && t - a.leaf.born < CONFIG.popTime * 0.5) continue;   // still faint
        const d = Math.hypot(a.x - a.px, a.y - a.py);
        if (d < 0.02 || d > 40) continue;
        (a.state === 'walking' ? batch.route : batch.worker).push([a.px, a.py, a.x, a.y]);
      }
      freshTrails.push(batch);
      while (freshTrails.length > CONFIG.trailFrames) {                // old enough: onto the fading layers
        const old = freshTrails.shift();
        for (const [layer, kind] of [[trailLayer, 'worker'], [routeLayer, 'route']]) {
          const g = layer.getContext('2d');
          g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
          strokeSegments(g, old[kind], kind, 1);
          g.restore();
        }
      }
    }

    function drawFreshTrails(ctx, kind) {
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const n = freshTrails.length;
      freshTrails.forEach((b, i) => strokeSegments(ctx, b[kind], kind, Math.min(1, (n - 1 - i) / CONFIG.trailFrames)));
      ctx.restore();
    }

    function drawAnts(ctx) {
      for (const a of ants) {
        if (a.state === 'onLeaf') {                                    // they fade in and out with their leaf
          const k = a.leaf.gone ? 1 : leafAlpha(a.leaf);
          if (k <= 0) continue;
          ctx.globalAlpha = k;
        }
        ctx.fillStyle = a.color;
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  });
})();

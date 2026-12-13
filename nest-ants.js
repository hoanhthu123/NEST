/**
 * Ant colonies living on the leaf nest (#nest-art).
 * Dark-blue, light-blue and yellow groups with pheromone-style organic movement
 * (sensor steering + wiggle + slowly fading blue→green trails). No background:
 * the canvas is transparent and sits on top of assets/leaf-ant-nest.png.
 *
 * - Colonies are placed on the leaves using the leaf map in nest-mask.js:
 *   the big core groups in the thickest part of the leaves, the dark/light-blue groups on
 *   green leaf, and the yellow groups on the red / yellow parts of the leaves.
 * - Ants at home stay on the leaves; travellers may cross the gaps between leaves.
 * - It starts (and regenerates) each time scene 2 (#art1-container) appears after scrolling, and pauses while hidden.
 * - Clicking (or tapping) a red/yellow leaf patch tears it: jagged tear lines spread from the click
 *   over the patch and just past its edge (and stay), and the yellow groups living on that patch scatter a little, then walk back home.
 *
 * p5 instance mode, wrapped in its own scope, so it runs next to sketch.js without name clashes.
 */
(() => {
  // =====================================================================
  // SETTINGS
  // Sizes in px are for the laptop size of the nest (DESIGN_WIDTH wide) and scale with it.
  // =====================================================================
  const DESIGN_WIDTH = 560;

  const CONFIG = {
    // Speed & motion
    frameRate: 48,
    antSpeed: 0.7,            // simulation steps per frame (lower = slower)
    travelSpeed: 1.6,         // ants travelling between colonies walk this much faster
    stepLength: 0.45,         // distance per step, in grid cells
    motionSmoothing: 0.4,     // render interpolation (0.15 - 1)
    speedVariation: 0.3,      // per-ant speed variance (0 - 0.5)

    // Organic steering
    sensorAngleDeg: 34,
    turnSpeed: 0.26,
    organicWiggle: 0.22,
    sight: 3,                 // sensor lookahead, in cells
    wanderChance: 0.05,

    // Calm local movement around the nest
    // px — how far ants roam from their colony, per colour:
    // blue colonies spread wide, yellow ones stay tight (the contrast between the two)
    wander: { red: [24, 55], light: [20, 45], yellow: [6, 14] },
    wanderDrift: 0.005,       // how fast each ant's roaming point moves around
    settleDistance: 2.5,
    settleMinSpeed: 0.35,     // speed factor near its roaming point (higher = keeps walking)

    // Grid
    cellSize: 6,              // px per cell (bigger = fewer cells = faster)
    cellSizeMobile: 4,        // px per cell when the nest is small (phones)

    // Colonies
    redGroups: 10,             // dark-blue groups (incl. the core)
    yellowGroups: 12,         // placed on the red / yellow parts of the leaves: at least one on every patch
    yellowMinPatch: 10,       // a red/yellow patch needs this many map blocks (8x8 px of the image) to get a colony
    yellowSpacing: 0.06,      // min distance between yellow colonies (fraction of the nest width), so a patch can hold two
    yellowMinScale: 0.75,     // yellow colonies sit at the leaf edges; keep them from shrinking too much there
    lightGroups: 3,
    antsPerRedGroup: 22,
    antsPerYellowGroup: 16,
    antsPerLightGroup: 14,
    minGroupSpacing: 0.11,    // min distance between colonies (fraction of the nest width)
    groupRadius: 22,          // px — base spread of a group

    // Group size: big core in the thickest part of the leaves, smaller toward the leaf edges
    coreGroupsMin: 1,
    coreGroupsMax: 2,
    coreSpacing: 0.22,
    coreSizeRatioMin: 2,
    coreSizeRatioMax: 3,
    otherMaxOfCore: 0.5,
    antCountExponent: 1.6,
    innerScale: 1.0,
    edgeScale: 0.4,
    scaleJitter: 0.25,
    minAntsPerGroup: 3,
    sizeAttractsVisitors: true,
    scoutRatio: 0.16,
    antRadius: 2.4,           // px — dot radius of an ant
    scoutRadius: 1.7,         // px — scouts are a bit smaller
    groupStagger: 25,
    emergeInterval: 2,

    // Connections between colonies
    connectionStartStep: 120,

    // Newcomers: now and then a single ant walks in from outside the leaves and joins a group
    newcomerStartStep: 100,     // steps before the first one can arrive
    newcomerEveryMin: 35,       // steps between arrivals (random between min and max)
    newcomerEveryMax: 130,
    newcomerMax: 50,            // at most this many newcomers per run, so the groups don't keep growing
    redConnectorChance: 0.42,
    yellowConnectorChance: 0.12,
    lightConnectorChance: 0.25,
    lightToYellowChance: 0,       // 0: blue ants never visit yellow colonies (they stay off the red/yellow leaves)
    redToYellowChance: 0,
    redTripChance: 0.01,
    yellowTripChance: 0.002,
    lightTripChance: 0.005,
    restStepsMin: 80,
    restStepsMax: 300,
    visitStepsMin: 40,
    visitStepsMax: 140,

    // Tearing a red/yellow leaf patch (click it)
    tearGrowTime: 0.45,       // s — how fast the tear lines spread from the click
    tearColor: 'rgba(70, 28, 8, 0.85)',
    tearLines: [4, 6],        // how many tear lines start from a click (min, max)
    tearSteps: [12, 22],      // how long each line is, in steps of about one 8px image block
    tearBranch: 0.15,         // chance per step that a line splits off a side branch
    tearMargin: 3,            // how far (in 8px image blocks) a tear may run past the red/yellow patch onto green leaf
    tearWidth: 1.4,           // px — thickness at the start of a tear (it thins toward the end)
    tearMaxLines: 150,        // the oldest tears disappear beyond this many lines
    fleeSpeed: 1.8,           // scattering yellow ants run this much faster than normal
    fleeStepsMin: 8,          // steps they scatter before walking back home
    fleeStepsMax: 18,

    // Pheromones
    homeDeposit: 1.0,
    homeScentPull: 0.1,
    routeDeposit: 1.6,
    homeDecay: 0.99,
    routeDecay: 0.994,
    pheromoneCap: 25,
    sensedCap: 6,

    // Trails
    trailWidth: 1.3,              // px
    trailGradientLengthPx: 26,
    trailFeedbackFade: 0.0042,
    routeTrailFadeRate: 0.0038,
    trailFadeTargetGreenIndex: 0,
    routeTrailColorIndex: 1,
    colonyTintedTrails: false,
  };

  // =====================================================================
  // PALETTE
  // =====================================================================
  const PRIMARY_GREENS = [
    { r: 179, g: 212, b: 74 },
    { r: 157, g: 199, b: 51 },
    { r: 118, g: 188, b: 49 },
    { r: 212, g: 222, b: 111 },
  ];
  const PRIMARY_BLUES = [
    { r: 81, g: 164, b: 194 },
    { r: 23, g: 130, b: 177 },
    { r: 67, g: 123, b: 152 },
  ];
  const SECONDARY_WARM = [
    { r: 253, g: 157, b: 36 },
    { r: 189, g: 10, b: 10 },
    { r: 241, g: 182, b: 20 },
  ];

  const COLONY_COLORS = {
    red: PRIMARY_BLUES[1],     // "red" colonies are drawn in the system blue
    yellow: SECONDARY_WARM[2],
    light: PRIMARY_BLUES[0],
  };
  const COLONY_TYPES = ['red', 'light', 'yellow'];

  const ANTS_PER_GROUP = { red: () => CONFIG.antsPerRedGroup, yellow: () => CONFIG.antsPerYellowGroup, light: () => CONFIG.antsPerLightGroup };
  const CONNECTOR_CHANCE = { red: () => CONFIG.redConnectorChance, yellow: () => CONFIG.yellowConnectorChance, light: () => CONFIG.lightConnectorChance };
  const TRIP_CHANCE = { red: () => CONFIG.redTripChance, yellow: () => CONFIG.yellowTripChance, light: () => CONFIG.lightTripChance };

  const host = document.getElementById('nest-art');
  if (!host || typeof NEST_MASK === 'undefined') return;

  // The look of these ants, shared with the other ant scenes (art2-leaves.js) so every ant on the page has the
  // same dot size, trail width and pace. Sizes scale with the nest's width, exactly as the ants here do.
  window.ANT_LOOK = {
    scale: () => Math.max(0.7, (host.clientWidth || DESIGN_WIDTH) / DESIGN_WIDTH),
    antRadius: CONFIG.antRadius,
    scoutRadius: CONFIG.scoutRadius,
    scoutRatio: CONFIG.scoutRatio,
    trailWidth: CONFIG.trailWidth,
    speedVariation: CONFIG.speedVariation,
    settleMinSpeed: CONFIG.settleMinSpeed,
    // px per second of an ant milling about, and of an ant travelling between groups
    cellPx: () => ((host.clientWidth || DESIGN_WIDTH) < 400 ? CONFIG.cellSizeMobile : CONFIG.cellSize),
    walkPxPerSec: () => CONFIG.stepLength * window.ANT_LOOK.cellPx() * CONFIG.antSpeed * CONFIG.frameRate,
    travelPxPerSec: () => window.ANT_LOOK.walkPxPerSec() * CONFIG.travelSpeed,
    settlePx: () => CONFIG.settleDistance * window.ANT_LOOK.cellPx(),
  };

  new p5((p) => {
    // p5 helpers under their usual names
    const random = (...a) => p.random(...a);
    const noise = (...a) => p.noise(...a);
    const constrain = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    const floor = Math.floor;
    const TWO_PI = Math.PI * 2;

    // =====================================================================
    // STATE
    // =====================================================================
    let width = 0, height = 0, S = 1;   // canvas size in CSS px, and its scale vs. the laptop size
    let dpr = 1;
    let sim = null;
    let trailLayer, trailCtx;
    let routeLayer, routeCtx;
    let greenFadeAccum = 0;
    let blueFadeAccum = 0;
    let freshTrailQueue = [];
    let stepAccumulator = 0;
    let TRAIL_FADE_FRAMES = 8;
    let cnvEl = null;                   // this canvas (clicks on the red/yellow patches)
    let tears = [];                     // tear lines on the leaves; they stay (kept when the scene is rebuilt)
    const tornPatches = new Set();      // each red/yellow patch tears only once

    function computeTrailFadeFrames(cs) {
      const pxPerFrame = CONFIG.antSpeed * CONFIG.stepLength * cs;
      if (!(pxPerFrame > 0)) return 8;
      return Math.max(8, Math.min(90, Math.round((CONFIG.trailGradientLengthPx * S) / pxPerFrame)));
    }

    // =====================================================================
    // LEAF MAP (nest-mask.js): 0 = empty, 1 = green leaf, 2 = red / yellow leaf
    // =====================================================================
    const M = NEST_MASK;
    const leaf = new Uint8Array(M.w * M.h);
    for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) leaf[x + y * M.w] = +M.rows[y][x];

    // how deep inside the leaves each block is (distance to the nearest empty block)
    const depth = new Float32Array(M.w * M.h);
    {
      const q = [];
      for (let i = 0; i < leaf.length; i++) {
        const x = i % M.w, y = (i / M.w) | 0;
        if (!leaf[i]) { depth[i] = 0; q.push(i); }
        else depth[i] = (x === 0 || y === 0 || x === M.w - 1 || y === M.h - 1) ? 1 : Infinity;
      }
      for (let k = 0; k < q.length; k++) {
        const i = q[k], x = i % M.w, y = (i / M.w) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= M.w || ny >= M.h) continue;
          const j = nx + ny * M.w;
          if (depth[j] > depth[i] + 1) { depth[j] = depth[i] + 1; q.push(j); }
        }
      }
    }
    let maxDepth = 1;
    for (const d of depth) if (d !== Infinity && d > maxDepth) maxDepth = d;

    // canvas px → leaf map block
    const blockAt = (x, y) => {
      const bx = floor((x / width) * M.imgW / M.cell), by = floor((y / height) * M.imgH / M.cell);
      if (bx < 0 || by < 0 || bx >= M.w || by >= M.h) return -1;
      return bx + by * M.w;
    };
    const leafAt = (x, y) => { const i = blockAt(x, y); return i < 0 ? 0 : leaf[i]; };
    const depthAt = (x, y) => { const i = blockAt(x, y); return i < 0 ? 0 : depth[i]; };
    // centre of a random block of the given kind, with a little jitter, in canvas px
    const blockPos = (i) => {
      const bw = (M.cell / M.imgW) * width, bh = (M.cell / M.imgH) * height;
      return [((i % M.w) + random(0.2, 0.8)) * bw, (((i / M.w) | 0) + random(0.2, 0.8)) * bh];
    };
    const blocksOf = (test) => { const out = []; for (let i = 0; i < leaf.length; i++) if (test(i)) out.push(i); return out; };
    // is there a red/orange/yellow block within r blocks? (blue colonies keep this far away from them)
    const nearWarm = (i, r = 3) => {
      const x = i % M.w, y = (i / M.w) | 0;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < M.w && ny < M.h && leaf[nx + ny * M.w] === 2) return true;
      }
      return false;
    };
    const greenBlocks = blocksOf(i => leaf[i] === 1 && depth[i] >= 2 && !nearWarm(i));
    const warmBlocks = blocksOf(i => leaf[i] === 2);

    // the separate red/yellow patches of the leaves (blocks up to 2 apart belong together), biggest first
    const warmPatches = [];
    {
      const seen = new Uint8Array(leaf.length);
      for (const start of warmBlocks) {
        if (seen[start]) continue;
        const patch = [], todo = [start];
        seen[start] = 1;
        while (todo.length) {
          const i = todo.pop(), x = i % M.w, y = (i / M.w) | 0;
          patch.push(i);
          for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
            const nx = x + dx, ny = y + dy, j = nx + ny * M.w;
            if (nx < 0 || ny < 0 || nx >= M.w || ny >= M.h || seen[j] || leaf[j] !== 2) continue;
            seen[j] = 1; todo.push(j);
          }
        }
        warmPatches.push(patch);
      }
      warmPatches.sort((a, b) => b.length - a.length);
    }
    // block → which red/yellow patch it belongs to (-1 = none)
    const patchOf = new Int16Array(leaf.length).fill(-1);
    warmPatches.forEach((patch, pi) => { for (const i of patch) patchOf[i] = pi; });

    const coreBlocks = blocksOf(i => leaf[i] === 1 && depth[i] >= maxDepth * 0.65 && !nearWarm(i));
    // a spot where a blue colony may sit: green leaf, not next to a red/orange/yellow part
    const blueSpot = (x, y) => { const i = blockAt(x, y); return i >= 0 && leaf[i] === 1 && !nearWarm(i); };

    // =====================================================================
    // P5 LIFECYCLE
    // =====================================================================
    p.setup = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      p.pixelDensity(dpr);
      cnvEl = p.createCanvas(Math.max(1, host.clientWidth), Math.max(1, host.clientHeight)).parent(host).elt;
      cnvEl.addEventListener('pointerdown', onPointerDown);
      cnvEl.addEventListener('pointermove', onPointerMove);
      cnvEl.addEventListener('pointerleave', () => hideHover());
      p.frameRate(CONFIG.frameRate);
      readSize();
      // follow the nest's size (it changes with the window and once the image has loaded)
      new ResizeObserver(() => {
        const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
        if (Math.abs(w - p.width) < 1 && Math.abs(h - p.height) < 1) return;
        p.resizeCanvas(w, h);
        readSize();
        if (sim) buildWorld();
      }).observe(host);
    };

    function readSize() {
      width = p.width; height = p.height;
      S = width / DESIGN_WIDTH;
    }

    // how visible scene 2 is (0 → 1): sketch.js sets the opacity of #art1-container while scrolling
    const scene = document.getElementById('art1-container');
    const visibility = () => parseFloat(scene.style.opacity) || 0;

    function buildWorld() {
      sim = createSimulation(width, height);
      rebuildTrailLayers();
      stepAccumulator = 0;
    }

    p.draw = () => {
      p.clear();                                    // transparent: the leaf image shows through

      // pause while the nest is hidden; start fresh each time it appears
      if (visibility() < 0.01 || width < 20) { sim = null; hideHover(); return; }
      if (!sim) buildWorld();

      const dt = Math.min(0.05, p.deltaTime / 1000);
      for (const t of tears) t.age += dt;

      stepAccumulator += CONFIG.antSpeed;
      let steps = 0;
      while (stepAccumulator >= 1 && steps < 24) {
        stepAccumulator -= 1;
        stepSimulation(sim);
        steps++;
      }
      if (steps >= 24) stepAccumulator = 0;

      const stepProgress = CONFIG.antSpeed < 1 ? Math.min(1, stepAccumulator) : 1;
      updateAntRenderPositions(stepProgress);
      updateFeedbackTrails();

      const ctx = p.drawingContext;
      drawTears(ctx);
      ctx.drawImage(trailLayer, 0, 0, width, height);
      drawFreshTrails(ctx, 'worker');
      ctx.drawImage(routeLayer, 0, 0, width, height);
      drawFreshTrails(ctx, 'route');
      drawAnts(ctx);
    };

    // =====================================================================
    // SIMULATION SETUP
    // =====================================================================
    function createSimulation(w, h) {
      const cs = w < 400 ? CONFIG.cellSizeMobile : CONFIG.cellSize;
      const gridW = Math.max(24, Math.ceil(w / cs));
      const gridH = Math.max(24, Math.ceil(h / cs));
      const s = { cs, gridW, gridH, tick: 0, colonies: [], ants: [], route: new Float32Array(gridW * gridH), newcomers: 0, nextNewcomer: CONFIG.newcomerStartStep };
      generateColonies(s, w, h);
      return s;
    }

    function generateColonies(s, w, h) {
      const minDim = Math.min(w, h);
      const minSep = CONFIG.minGroupSpacing * minDim;

      // Try a few random positions and keep the one farthest from existing colonies
      const place = (gen, sep = minSep) => {
        let best = null;
        let bestDist = -1;
        for (let attempt = 0; attempt < 40; attempt++) {
          const [x, y] = gen();
          let nearest = Infinity;
          for (const c of s.colonies) nearest = Math.min(nearest, Math.hypot(c.x * s.cs - x, c.y * s.cs - y));
          if (nearest >= sep) return [x, y];
          if (nearest > bestDist) { bestDist = nearest; best = [x, y]; }
        }
        return best;
      };

      // CORE: 1–2 big dark-blue groups in the thickest part of the leaves
      const coreCount = Math.min(CONFIG.redGroups, floor(random(CONFIG.coreGroupsMin, CONFIG.coreGroupsMax + 1)));
      for (let i = 0; i < coreCount; i++) {
        const [x, y] = place(() => blockPos(random(coreBlocks)), CONFIG.coreSpacing * minDim);
        createGroup(s, x, y, 'red', i * CONFIG.groupStagger, true);
      }

      // DARK-BLUE COLONIES: spread over the green leaves
      for (let i = coreCount; i < CONFIG.redGroups; i++) {
        const [x, y] = place(() => blockPos(random(greenBlocks)));
        createGroup(s, x, y, 'red', i * CONFIG.groupStagger);
      }

      // YELLOW COLONIES: one on every red / yellow patch of the leaves (biggest patches first);
      // any extra colonies go round the patches again, so the big patches get two
      const patchIds = [];
      warmPatches.forEach((patch, pi) => { if (patch.length >= CONFIG.yellowMinPatch) patchIds.push(pi); });
      for (let i = 0; patchIds.length && i < CONFIG.yellowGroups; i++) {
        const pi = patchIds[i % patchIds.length];
        const [x, y] = place(() => blockPos(random(warmPatches[pi])), CONFIG.yellowSpacing * minDim);
        createGroup(s, x, y, 'yellow', 100 + i * 20);
        s.colonies[s.colonies.length - 1].patch = pi;
      }

      // LIGHT-BLUE COLONIES: somewhere between a dark-blue and a yellow colony, on a leaf
      const darks = s.colonies.filter((c) => c.type === 'red');
      const yellows = s.colonies.filter((c) => c.type === 'yellow');
      for (let i = 0; i < CONFIG.lightGroups; i++) {
        const [x, y] = place(() => {
          const a = random(darks), b = yellows.length > 0 ? random(yellows) : null;
          if (a && b) {
            for (let k = 0; k < 20; k++) {
              const t = random(0.35, 0.65), jitter = 0.06 * minDim;
              const x = (a.x + (b.x - a.x) * t) * s.cs + random(-jitter, jitter);
              const y = (a.y + (b.y - a.y) * t) * s.cs + random(-jitter, jitter);
              if (blueSpot(x, y)) return [x, y];
            }
          }
          return blockPos(random(greenBlocks));
        });
        createGroup(s, x, y, 'light', 60 + i * 30);
      }

      computeColonyScales(s);
      for (const c of s.colonies) spawnGroupAnts(s, c);
      for (const ant of s.ants) assignConnection(s, ant);
    }

    function createGroup(s, px, py, type, startStep, isCore = false) {
      const baseRadius = (CONFIG.groupRadius * S) / s.cs;
      s.colonies.push({
        index: s.colonies.length,
        x: px / s.cs,
        y: py / s.cs,
        type,
        color: COLONY_COLORS[type],
        baseRadius,
        radius: baseRadius,
        isCore,
        scale: 1,
        startStep,
        field: new Float32Array(s.gridW * s.gridH),
      });
    }

    // Core groups are big; other groups shrink the closer they are to the leaf edge
    function computeColonyScales(s) {
      const others = [];
      for (const c of s.colonies) {
        c.centerDist = 1 - Math.min(1, depthAt(c.x * s.cs, c.y * s.cs) / maxDepth);   // 0 = deep in the leaves, 1 = edge
        if (c.isCore) continue;
        const t = Math.pow(c.centerDist, 0.8);
        const base = CONFIG.innerScale + (CONFIG.edgeScale - CONFIG.innerScale) * t;
        c.scale = base * random(1 - CONFIG.scaleJitter, 1 + CONFIG.scaleJitter);
        others.push(c);
      }

      const avg = others.length > 0 ? others.reduce((sum, c) => sum + c.scale, 0) / others.length : 1;
      let smallestCore = Infinity;
      for (const c of s.colonies) {
        if (!c.isCore) continue;
        c.scale = avg * random(CONFIG.coreSizeRatioMin, CONFIG.coreSizeRatioMax) * 1.3;
        smallestCore = Math.min(smallestCore, c.scale);
      }
      if (Number.isFinite(smallestCore)) {
        for (const c of others) c.scale = Math.min(c.scale, smallestCore * CONFIG.otherMaxOfCore);
      }
      for (const c of s.colonies) if (c.type === 'yellow') c.scale = Math.max(c.scale, CONFIG.yellowMinScale);
      for (const c of s.colonies) c.radius = c.baseRadius * c.scale;
    }

    function spawnGroupAnts(s, colony) {
      const count = Math.max(
        CONFIG.minAntsPerGroup,
        Math.round(ANTS_PER_GROUP[colony.type]() * Math.pow(colony.scale, CONFIG.antCountExponent)),
      );
      for (let i = 0; i < count; i++) {
        let x = colony.x, y = colony.y, a = random(TWO_PI);
        for (let k = 0; k < 12; k++) {              // start on the leaf
          a = random(TWO_PI);
          const r = random(0.2, colony.radius * 0.5);
          x = colony.x + Math.cos(a) * r; y = colony.y + Math.sin(a) * r;
          if (onLeaf(s, x, y) && (colony.type === 'yellow' || !onWarm(s, x, y))) break;
          x = colony.x; y = colony.y;
        }
        s.ants.push(makeAnt(s, colony, x, y, a, colony.startStep + i * CONFIG.emergeInterval));
      }
    }

    function makeAnt(s, colony, x, y, heading, emergeStep) {
      const isScout = random() < CONFIG.scoutRatio;
      return {
        colony,
        x, y,
        prevX: x, prevY: y,
        renderX: x, renderY: y,
        lastTrailX: x, lastTrailY: y,
        heading,
        wigglePhase: random(TWO_PI),
        speedMul: 1 + (random() - 0.5) * 2 * CONFIG.speedVariation,
        isScout,
        radius: (isScout ? CONFIG.scoutRadius : CONFIG.antRadius) * Math.max(0.7, S),
        emergeStep,
        emerged: false,
        state: 'local', // local | outbound | visiting | returning | arriving (newcomer walking in)
        isConnector: false,
        target: null,
        rest: 0,
        visitTimer: 0,
        wanderRadius: (random(...CONFIG.wander[colony.type]) * S * Math.max(0.8, colony.scale)) / s.cs,
        offset: random(1000),
      };
    }

    // A newcomer: starts just outside the nest box, at a random spot of its edge that is not on a leaf,
    // and walks to a group (bigger groups are picked more often). It takes that group's colour.
    function spawnNewcomer(s) {
      const colony = pickColony(s.colonies);
      if (!colony) return;
      const W = s.gridW, H = s.gridH;
      let x = 0, y = 0;
      for (let k = 0; k < 20; k++) {
        const t = random();
        const side = floor(random(4));
        x = side === 0 ? t * W : side === 1 ? W - 1 : side === 2 ? t * W : 0;
        y = side === 0 ? 0 : side === 1 ? t * H : side === 2 ? H - 1 : t * H;
        if (!onLeaf(s, x, y)) break;
      }
      // step it just outside the edge, so it walks in rather than popping up
      x = constrain(x, -1, W); y = constrain(y, -1, H);
      const ant = makeAnt(s, colony, x, y, Math.atan2(colony.y - y, colony.x - x), s.tick);
      ant.state = 'arriving';
      s.ants.push(ant);
      s.newcomers++;
    }

    function assignConnection(s, ant) {
      ant.isConnector = random() < CONNECTOR_CHANCE[ant.colony.type]();
      ant.rest = floor(random(0, CONFIG.restStepsMin));
    }

    function pickColony(list) {
      if (list.length === 0) return null;
      if (!CONFIG.sizeAttractsVisitors) return random(list);
      let total = 0;
      for (const c of list) total += c.scale;
      let r = random() * total;
      for (const c of list) { r -= c.scale; if (r <= 0) return c; }
      return list[list.length - 1];
    }

    function chooseTarget(s, ant) {
      const others = s.colonies.filter((c) => c !== ant.colony);
      const yellows = others.filter((c) => c.type === 'yellow');
      const blues = others.filter((c) => c.type !== 'yellow');
      if (ant.colony.type === 'red') {
        if (yellows.length > 0 && random() < CONFIG.redToYellowChance) return pickColony(yellows);
        return pickColony(blues);
      }
      if (ant.colony.type === 'light') {
        if (yellows.length > 0 && random() < CONFIG.lightToYellowChance) return pickColony(yellows);
        return pickColony(blues);
      }
      return pickColony(blues);
    }

    // =====================================================================
    // SIMULATION STEP
    // =====================================================================
    function stepSimulation(s) {
      s.tick++;
      if (s.tick >= s.nextNewcomer && s.newcomers < CONFIG.newcomerMax) {
        spawnNewcomer(s);
        s.nextNewcomer = s.tick + floor(random(CONFIG.newcomerEveryMin, CONFIG.newcomerEveryMax));
      }
      for (const a of s.ants) {
        if (!a.emerged) {
          if (s.tick < a.emergeStep) continue;
          a.emerged = true;
          a.prevX = a.renderX = a.lastTrailX = a.x;
          a.prevY = a.renderY = a.lastTrailY = a.y;
        }
        a.prevX = a.x;
        a.prevY = a.y;
        updateAnt(s, a);
        deposit(s, a);
      }
      // scents fade: done every 4th step with 4 steps' worth of fading (same result, a quarter of the work)
      if (s.tick % 4 === 0) {
        const hd = CONFIG.homeDecay ** 4, rd = CONFIG.routeDecay ** 4;
        for (const c of s.colonies) {
          const f = c.field;
          for (let i = 0; i < f.length; i++) if (f[i]) f[i] = f[i] > 0.001 ? f[i] * hd : 0;
        }
        const r = s.route;
        for (let i = 0; i < r.length; i++) if (r[i]) r[i] = r[i] > 0.001 ? r[i] * rd : 0;
      }
    }

    function updateAnt(s, a) {
      const home = a.colony;
      const canConnect = s.tick > CONFIG.connectionStartStep + home.startStep;

      if (a.state === 'fleeing') {
        // startled by a tear: run off a little, zig-zagging
        a.heading += random(-0.3, 0.3);
        advance(s, a, CONFIG.fleeSpeed);
        if (--a.fleeTimer <= 0) a.state = 'regroup';
        return;
      }
      if (a.state === 'regroup') {
        // walk back home, then carry on as before
        seek(s, a, home.field, 0.5, null, 0, home.x, home.y, 2.4, CONFIG.travelSpeed);
        if (Math.hypot(home.x - a.x, home.y - a.y) < home.radius * 0.6 + 1.5) a.state = 'local';
        return;
      }
      if (a.state === 'arriving') {
        // newcomer: head for its new group; once there it settles in like any member
        seek(s, a, home.field, 0.5, null, 0, home.x, home.y, 2.4, CONFIG.travelSpeed);
        if (Math.hypot(home.x - a.x, home.y - a.y) < home.radius * 0.6 + 1.5) {
          a.state = 'local';
          assignConnection(s, a);
        }
      } else if (a.state === 'local') {
        if (a.isConnector && canConnect) {
          a.rest--;
          if (a.rest <= 0 && random() < TRIP_CHANCE[home.type]()) {
            a.target = chooseTarget(s, a);
            if (a.target) a.state = 'outbound';
          }
        }
        const [tx, ty] = wanderPoint(s, a, home);
        seek(s, a, home.field, CONFIG.homeScentPull, null, 0, tx, ty, 1.6, settleScale(a, tx, ty));
      } else if (a.state === 'outbound') {
        const t = a.target;
        seek(s, a, s.route, 1.0, t.field, 0.5, t.x, t.y, 2.4, CONFIG.travelSpeed);
        if (Math.hypot(t.x - a.x, t.y - a.y) < t.radius * 0.6 + 1.5) {
          a.state = 'visiting';
          a.visitTimer = floor(random(CONFIG.visitStepsMin, CONFIG.visitStepsMax));
        }
      } else if (a.state === 'visiting') {
        const t = a.target;
        const [tx, ty] = wanderPoint(s, a, t);
        seek(s, a, t.field, CONFIG.homeScentPull, null, 0, tx, ty, 1.6, settleScale(a, tx, ty));
        if (--a.visitTimer <= 0) a.state = 'returning';
      } else if (a.state === 'returning') {
        seek(s, a, s.route, 1.0, home.field, 0.5, home.x, home.y, 2.4, CONFIG.travelSpeed);
        if (Math.hypot(home.x - a.x, home.y - a.y) < home.radius * 0.6 + 1.5) {
          a.state = 'local';
          a.target = null;
          a.rest = floor(random(CONFIG.restStepsMin, CONFIG.restStepsMax));
        }
      }
    }

    // Slowly drifting exploration point around a colony. If it lands somewhere the ant can't go
    // (off the leaf, or red/yellow leaf for a blue ant), it is pulled in toward the colony step by step,
    // instead of jumping to the centre (which made the ants clump)
    function wanderPoint(s, a, colony) {
      const t = s.tick * CONFIG.wanderDrift;
      const nx = constrain((noise(a.offset, t) - 0.5) * 2.8, -1, 1) * a.wanderRadius;
      const ny = constrain((noise(a.offset + 100, t) - 0.5) * 2.8, -1, 1) * a.wanderRadius;
      const blue = a.colony.type !== 'yellow';
      for (let k = 1; k >= 0.2; k -= 0.2) {
        const x = colony.x + nx * k, y = colony.y + ny * k;
        if (onLeaf(s, x, y) && !(blue && onWarm(s, x, y))) return [x, y];
      }
      return [colony.x, colony.y];
    }

    function deposit(s, a) {
      const idx = cellIndex(s, Math.round(a.x), Math.round(a.y));
      if (idx < 0) return;
      const cap = CONFIG.pheromoneCap;
      if (a.state === 'local') {
        const f = a.colony.field;
        f[idx] = Math.min(cap, f[idx] + CONFIG.homeDeposit);
      }
      if (a.state === 'outbound' || a.state === 'returning') {
        s.route[idx] = Math.min(cap, s.route[idx] + CONFIG.routeDeposit);
      }
    }

    function cellIndex(s, gx, gy) {
      if (gx < 0 || gy < 0 || gx >= s.gridW || gy >= s.gridH) return -1;
      return gx + gy * s.gridW;
    }

    // grid cell → is it on a leaf?
    const onLeaf = (s, gx, gy) => leafAt((gx + 0.5) * s.cs, (gy + 0.5) * s.cs) > 0;

    // =====================================================================
    // ORGANIC STEERING
    // =====================================================================
    function fieldScore(s, a, theta, fA, wA, fB, wB) {
      const cos = Math.cos(theta), sin = Math.sin(theta);
      const x0 = a.x + cos * CONFIG.sight, y0 = a.y + sin * CONFIG.sight;
      const cap = CONFIG.sensedCap;
      let score = 0;
      const sample = (gx, gy) => {
        const idx = cellIndex(s, gx, gy);
        if (idx < 0) return 0;
        return Math.min(cap, fA[idx] * wA + (fB ? fB[idx] * wB : 0));
      };
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const d = dx === 0 && dy === 0 ? 1 : dx !== 0 && dy !== 0 ? 2.414 : 2;
          score += sample(Math.round(x0 + dx), Math.round(y0 + dy)) / d;
        }
      }
      score += sample(Math.round(a.x + cos * 1.15), Math.round(a.y + sin * 1.15));
      return score / 5.66;
    }

    function settleScale(a, tx, ty) {
      const d = Math.hypot(tx - a.x, ty - a.y);
      return constrain(d / CONFIG.settleDistance, CONFIG.settleMinSpeed, 1);
    }

    function seek(s, a, fA, wA, fB, wB, goalX, goalY, goalWeight, speedScale = 1) {
      const sensorAngle = (CONFIG.sensorAngleDeg * Math.PI) / 180;
      const goalTheta = Math.atan2(goalY - a.y, goalX - a.x);
      const score = (th) => fieldScore(s, a, th, fA, wA, fB, wB) + goalWeight * (Math.cos(th - goalTheta) + 1);

      const L = score(a.heading - sensorAngle);
      const C = score(a.heading);
      const R = score(a.heading + sensorAngle);

      const wig = CONFIG.organicWiggle;
      const turn = CONFIG.turnSpeed;
      a.wigglePhase += 0.42 + random() * 0.25;
      const sway = Math.sin(a.wigglePhase) * 0.11 * wig;
      const jitter = (random() - 0.5) * 0.24 * wig;

      if (random() < CONFIG.wanderChance) a.heading += sway + (random() - 0.5) * 0.7;
      else if (C >= L && C >= R) a.heading += sway + jitter * 0.55;
      else if (L > R) a.heading -= turn * (0.65 + random() * 0.6) - sway * 0.4;
      else if (R > L) a.heading += turn * (0.65 + random() * 0.6) + sway * 0.4;
      else a.heading += (random() < 0.5 ? -1 : 1) * turn * 0.5;

      advance(s, a, speedScale);
    }

    // grid cell → is it on a red / orange / yellow part of a leaf?
    const onWarm = (s, gx, gy) => leafAt((gx + 0.5) * s.cs, (gy + 0.5) * s.cs) === 2;

    // Where an ant may not step:
    // - outside the canvas
    // - off the leaves, while it is at home or visiting (travellers may cross the gaps between leaves)
    // - onto red / orange / yellow leaf, if it is a blue ant (those parts belong to the yellow colonies)
    function blockedFor(s, a, x, y) {
      if (x < 0.5 || x > s.gridW - 1.5 || y < 0.5 || y > s.gridH - 1.5) return true;
      const atHome = a.state === 'local' || a.state === 'visiting';
      if (atHome && !onLeaf(s, x, y)) return true;
      if (a.colony.type !== 'yellow' && onWarm(s, x, y)) return true;
      return false;
    }

    function advance(s, a, speedScale = 1) {
      const step = CONFIG.stepLength * a.speedMul * speedScale;
      const tryMove = (heading) => {
        const x = a.x + Math.cos(heading) * step, y = a.y + Math.sin(heading) * step;
        if (blockedFor(s, a, x, y)) return false;
        a.heading = heading; a.x = x; a.y = y;
        return true;
      };
      // an ant that is already somewhere it shouldn't be just walks on, so it can get out
      if (blockedFor(s, a, a.x, a.y)) {
        a.x = constrain(a.x + Math.cos(a.heading) * step, 0.5, s.gridW - 1.5);
        a.y = constrain(a.y + Math.sin(a.heading) * step, 0.5, s.gridH - 1.5);
        return;
      }
      if (tryMove(a.heading)) return;

      // blocked: turn toward where it belongs (its colony, the colony it visits, or its target), else try sideways / back
      const c = a.target && a.state !== 'returning' ? a.target : a.colony;
      const home = Math.atan2(c.y - a.y, c.x - a.x) + (random() - 0.5) * 0.9;
      const side = random() < 0.5 ? 1 : -1;
      for (const h of [home, a.heading + side * 1.2, a.heading - side * 1.2, a.heading + Math.PI]) {
        if (tryMove(h)) return;
      }
      a.heading = home;                             // nowhere to go this step: just face home
    }

    // =====================================================================
    // TEARING A RED/YELLOW PATCH (click it)
    // =====================================================================
    // click position → canvas px (the scene may be scaled while it fades in)
    function canvasPoint(e) {
      const r = cnvEl.getBoundingClientRect();
      return [(e.clientX - r.left) * width / r.width, (e.clientY - r.top) * height / r.height];
    }

    // the red/yellow patch under a point (or the patch of a yellow group right next to it), or -1
    function warmPatchAt(x, y) {
      const i = blockAt(x, y);
      if (i >= 0 && patchOf[i] >= 0) return patchOf[i];
      if (!sim) return -1;
      let best = -1, bestD = Infinity;
      for (const c of sim.colonies) {
        if (c.type !== 'yellow') continue;
        const d = Math.hypot(c.x * sim.cs - x, c.y * sim.cs - y);
        if (d < c.radius * sim.cs + 16 * S && d < bestD) { bestD = d; best = c.patch; }
      }
      return best;
    }

    function onPointerMove(e) {
      const [x, y] = canvasPoint(e);
      const weak = warmPatchAt(x, y) >= 0;
      if (e.pointerType === 'mouse') showHover(weak ? 'weak' : leafAt(x, y) > 0 ? 'safe' : null, e.clientX, e.clientY);
    }

    // ---- hover label: "safe" over green leaf, "warning" over red/yellow leaf ----
    const hoverEl = document.getElementById('leaf-hover');
    const HOVER_TEXT = { safe: 'safe', weak: 'warning' };
    let hoverKind = null;
    function showHover(kind, clientX, clientY) {
      if (!hoverEl) return;
      if (!kind) { hideHover(); return; }
      if (kind !== hoverKind) {
        hoverKind = kind;
        hoverEl.textContent = HOVER_TEXT[kind];
        hoverEl.classList.toggle('is-safe', kind === 'safe');
        hoverEl.classList.toggle('is-weak', kind === 'weak');
      }
      // just below and to the right of the pointer
      hoverEl.style.transform = 'translate(' + (clientX + 14) + 'px, ' + (clientY + 16) + 'px)';
      hoverEl.classList.add('is-visible');
    }
    function hideHover() {
      if (!hoverEl || !hoverKind) return;
      hoverKind = null;
      hoverEl.classList.remove('is-visible');
    }

    function onPointerDown(e) {
      const [x, y] = canvasPoint(e);
      const pi = warmPatchAt(x, y);
      if (pi < 0) return;
      // one tear per patch: clicking a patch that is already torn only startles its ants again
      if (!tornPatches.has(pi)) { tornPatches.add(pi); addTears(pi, x, y); }
      if (sim) startle(sim, pi, x, y);
    }

    // Tear lines: a few jagged lines walk out from the click in different directions, sometimes
    // splitting. They cover the red/yellow patch and may run just past its edge (tearMargin blocks)
    // onto the green leaf, but no further. Stored in image fractions (0–1), so they stay in place when the canvas is resized.
    function addTears(pi, cx, cy) {
      const blockW = (M.cell / M.imgW) * width;
      // on a leaf, and on the patch or within tearMargin blocks of it
      const m = CONFIG.tearMargin;
      const allowed = (x, y) => {
        const i = blockAt(x, y);
        if (i < 0 || !leaf[i]) return false;
        const bx = i % M.w, by = (i / M.w) | 0;
        for (let dy = -m; dy <= m; dy++) for (let dx = -m; dx <= m; dx++) {
          const nx = bx + dx, ny = by + dy;
          if (nx >= 0 && ny >= 0 && nx < M.w && ny < M.h && patchOf[nx + ny * M.w] === pi) return true;
        }
        return false;
      };
      const lines = [];
      const walk = (x, y, dir, steps, w) => {
        const pts = [[x / width, y / height]];
        for (let k = 0; k < steps; k++) {
          dir += random(-0.55, 0.55);
          const len = blockW * random(0.5, 1.1);
          const nx = x + Math.cos(dir) * len, ny = y + Math.sin(dir) * len;
          if (!allowed(nx, ny)) break;
          x = nx; y = ny;
          pts.push([x / width, y / height]);
          if (w > 0.5 && random() < CONFIG.tearBranch) walk(x, y, dir + random(0.6, 1.1) * (random() < 0.5 ? -1 : 1), floor(steps * 0.5), w * 0.6);
        }
        if (pts.length > 1) lines.push({ pts, w });
      };
      const n = floor(random(CONFIG.tearLines[0], CONFIG.tearLines[1] + 1)), a0 = random(TWO_PI);
      for (let k = 0; k < n; k++) walk(cx, cy, a0 + (k + random(-0.25, 0.25)) * TWO_PI / n, floor(random(CONFIG.tearSteps[0], CONFIG.tearSteps[1] + 1)), 1);
      for (const l of lines) tears.push({ ...l, age: 0 });
      if (tears.length > CONFIG.tearMaxLines) tears = tears.slice(tears.length - CONFIG.tearMaxLines);
    }

    // a tear is drawn as a dark line that thins toward its end; it grows out from the click over tearGrowTime
    function drawTears(ctx) {
      if (!tears.length) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'miter';
      for (const t of tears) {
        const grow = Math.min(1, t.age / CONFIG.tearGrowTime);
        const last = Math.max(1, Math.round(grow * (t.pts.length - 1)));
        const base = CONFIG.tearWidth * S * t.w;
        for (let k = 1; k <= last; k++) {
          const [x0, y0] = t.pts[k - 1], [x1, y1] = t.pts[k];
          const taper = 1 - (k - 1) / t.pts.length;
          ctx.lineWidth = Math.max(0.5, base * taper);
          ctx.strokeStyle = CONFIG.tearColor;
          ctx.beginPath(); ctx.moveTo(x0 * width, y0 * height); ctx.lineTo(x1 * width, y1 * height); ctx.stroke();
        }
      }
      ctx.restore();
    }

    // the yellow groups living on the torn patch scatter a little, then walk back home
    function startle(s, pi, cx, cy) {
      for (const a of s.ants) {
        if (!a.emerged || a.colony.type !== 'yellow' || a.colony.patch !== pi) continue;
        if (a.state !== 'local' && a.state !== 'regroup' && a.state !== 'fleeing') continue;
        a.state = 'fleeing';
        a.fleeTimer = floor(random(CONFIG.fleeStepsMin, CONFIG.fleeStepsMax));
        a.heading = Math.atan2(a.y * s.cs - cy, a.x * s.cs - cx) + random(-0.8, 0.8);
      }
    }

    // =====================================================================
    // RENDERING
    // =====================================================================
    function makeLayer() {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(width * dpr));
      c.height = Math.max(1, Math.round(height * dpr));
      c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
      return c;
    }

    function rebuildTrailLayers() {
      trailLayer = makeLayer();
      trailCtx = trailLayer.getContext('2d');
      routeLayer = makeLayer();
      routeCtx = routeLayer.getContext('2d');
      greenFadeAccum = 0;
      blueFadeAccum = 0;
      freshTrailQueue = [];
      TRAIL_FADE_FRAMES = computeTrailFadeFrames(sim.cs);
    }

    function rgbStr(c, alpha = 1) {
      return alpha >= 1 ? `rgb(${c.r}, ${c.g}, ${c.b})` : `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha})`;
    }

    function lerpRgbColor(cA, cB, t) {
      const k = Math.max(0, Math.min(1, t));
      return {
        r: Math.round(cA.r + (cB.r - cA.r) * k),
        g: Math.round(cA.g + (cB.g - cA.g) * k),
        b: Math.round(cA.b + (cB.b - cA.b) * k),
      };
    }

    function advanceSlowTrailFadeAccumulator(accumulator, fadeRate, minStepAlpha = 0.042) {
      if (!Number.isFinite(fadeRate) || fadeRate <= 0) return { nextAccumulator: accumulator, eraseAlpha: 0 };
      const next = Math.max(0, accumulator) + fadeRate;
      if (next >= minStepAlpha) return { nextAccumulator: 0, eraseAlpha: Math.min(0.25, next) };
      return { nextAccumulator: next, eraseAlpha: 0 };
    }

    function fadeLayerSlowly(ctx, accum, fadeRate) {
      const { nextAccumulator, eraseAlpha } = advanceSlowTrailFadeAccumulator(accum, fadeRate);
      if (eraseAlpha > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = `rgba(0, 0, 0, ${eraseAlpha.toFixed(4)})`;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
      return nextAccumulator;
    }

    function updateAntRenderPositions(stepProgress) {
      const smoothing = CONFIG.motionSmoothing;
      const gaitSway = CONFIG.organicWiggle * 0.14;
      for (const ant of sim.ants) {
        if (!ant.emerged) continue;
        ant.lastTrailX = ant.renderX;
        ant.lastTrailY = ant.renderY;
        const perpX = -Math.sin(ant.heading), perpY = Math.cos(ant.heading);
        const sway = Math.sin(ant.wigglePhase + stepProgress * 1.4) * gaitSway;
        const targetX = ant.prevX + (ant.x - ant.prevX) * stepProgress + perpX * sway;
        const targetY = ant.prevY + (ant.y - ant.prevY) * stepProgress + perpY * sway;
        ant.renderX += (targetX - ant.renderX) * smoothing;
        ant.renderY += (targetY - ant.renderY) * smoothing;
      }
    }

    function emptyBatch() {
      return { worker: { red: [], light: [], yellow: [] }, route: { red: [], light: [], yellow: [] } };
    }

    function updateFeedbackTrails() {
      const cs = sim.cs, half = cs * 0.5;
      greenFadeAccum = fadeLayerSlowly(trailCtx, greenFadeAccum, CONFIG.trailFeedbackFade);
      blueFadeAccum = fadeLayerSlowly(routeCtx, blueFadeAccum, CONFIG.routeTrailFadeRate);

      const batch = emptyBatch();
      for (const ant of sim.ants) {
        if (!ant.emerged) continue;
        const d = Math.hypot(ant.renderX - ant.lastTrailX, ant.renderY - ant.lastTrailY);
        if (d < 0.02 || d > 3.5) continue;
        const travelling = ant.state === 'outbound' || ant.state === 'returning' || ant.state === 'arriving';
        (travelling ? batch.route : batch.worker)[ant.colony.type].push(
          ant.lastTrailX * cs + half, ant.lastTrailY * cs + half,
          ant.renderX * cs + half, ant.renderY * cs + half,
        );
      }
      freshTrailQueue.push(batch);
      while (freshTrailQueue.length > TRAIL_FADE_FRAMES) flushTrailBatchToLayers(freshTrailQueue.shift());
    }

    function trailStyle(kind, type, ageRatio) {
      const fresh = CONFIG.colonyTintedTrails ? COLONY_COLORS[type] : PRIMARY_BLUES[0];
      const w = CONFIG.trailWidth * Math.max(0.7, S);
      if (kind === 'worker') {
        const green = PRIMARY_GREENS[CONFIG.trailFadeTargetGreenIndex] || PRIMARY_GREENS[0];
        return { color: rgbStr(lerpRgbColor(fresh, green, ageRatio), 0.7 + 0.2 * ageRatio), width: Math.max(0.8, w * 0.82) };
      }
      const settled = CONFIG.colonyTintedTrails ? COLONY_COLORS[type] : PRIMARY_BLUES[CONFIG.routeTrailColorIndex] || PRIMARY_BLUES[1];
      return { color: rgbStr(lerpRgbColor(fresh, settled, ageRatio), 0.88), width: Math.max(1, w * 1.05) };
    }

    function strokeTrailCoords(ctx, coords, style, lineWidth) {
      if (!ctx || coords.length === 0) return;
      ctx.strokeStyle = style;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      for (let i = 0; i < coords.length; i += 4) {
        ctx.moveTo(coords[i], coords[i + 1]);
        ctx.lineTo(coords[i + 2], coords[i + 3]);
      }
      ctx.stroke();
    }

    function strokeBatchKind(ctx, batch, kind, ageRatio) {
      for (const type of COLONY_TYPES) {
        const coords = batch[kind][type];
        if (coords.length === 0) continue;
        const st = trailStyle(kind, type, ageRatio);
        strokeTrailCoords(ctx, coords, st.color, st.width);
      }
    }

    function flushTrailBatchToLayers(batch) {
      for (const [ctx, kind] of [[trailCtx, 'worker'], [routeCtx, 'route']]) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        strokeBatchKind(ctx, batch, kind, 1);
        ctx.restore();
      }
    }

    function drawFreshTrails(ctx, kind) {
      const len = freshTrailQueue.length;
      if (len === 0) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < len; i++) {
        const ageRatio = Math.min(1, (len - 1 - i) / TRAIL_FADE_FRAMES);
        strokeBatchKind(ctx, freshTrailQueue[i], kind, ageRatio);
      }
      ctx.restore();
    }

    
    function drawAnts(ctx) {
      const cs = sim.cs, half = cs * 0.5;
      for (const type of COLONY_TYPES) {
        ctx.fillStyle = rgbStr(COLONY_COLORS[type]);
        ctx.beginPath();
        for (const ant of sim.ants) {
          if (!ant.emerged || ant.colony.type !== type) continue;
          const px = ant.renderX * cs + half, py = ant.renderY * cs + half;
          ctx.moveTo(px + ant.radius, py);
          ctx.arc(px, py, ant.radius, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    }
  });
})();

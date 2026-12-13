(() => {
  const panel = document.getElementById("about");
  const openBtn = document.getElementById("info");
  const closeBtn = panel.querySelector(".about__close");
  const cnv = closeBtn.querySelector("canvas");
  const ctx = cnv.getContext("2d");

  let hideTimer = 0;

  function open(e) {
    clearTimeout(hideTimer);
    panel.hidden = false;
    document.documentElement.style.overflow = "hidden";          // the page behind stops scrolling (and the ants stay put)
    placeClose();
    startAnts(clickPoint(e));
    requestAnimationFrame(() => panel.classList.add("is-open"));   // let it render once so the fade runs
    openBtn.setAttribute("aria-expanded", "true");
    closeBtn.focus();
  }

  function close() {
    panel.classList.remove("is-open");
    openBtn.setAttribute("aria-expanded", "false");
    antsGoHome();                                                  // the dots slide back while the panel fades
    hideTimer = setTimeout(() => {                                 // after the fade in style.css
      panel.hidden = true;
      document.documentElement.style.overflow = "";
      stopAnts();
    }, 350);
    openBtn.focus();
  }

  // where the button was clicked, inside the button (keyboard: its centre)
  function clickPoint(e) {
    const r = openBtn.getBoundingClientRect();
    if (!e || !e.detail) return { x: r.width / 2, y: r.height / 2 };
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  openBtn.addEventListener("click", e => (panel.hidden ? open(e) : close()));
  closeBtn.addEventListener("click", close);
  addEventListener("keydown", e => { if (e.key === "Escape" && !panel.hidden) close(); });
  addEventListener("resize", () => { if (!panel.hidden) { placeClose(); startAnts(null); } });

  // ---------- close button: same box as the info button ----------
  function placeClose() {
    const r = openBtn.getBoundingClientRect();
    Object.assign(closeBtn.style, {
      left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px",
    });
  }

  // ---------- close button ants ----------
  // The close button is made of the very same dots as the info button on the landing page
  // (copied from sketch.js: same colours, round dots, same sizes). When the info button is clicked,
  // the dots ripple out from the click: each one is pushed a little away from it and glides to a
  // new spot close by, then keeps milling there. On closing they glide back to where they started.
  const MOVE = 0.75;        // seconds a dot takes to reach its new spot
  const RIPPLE = 0.3;       // seconds the ripple takes to cross the button (dots near the click go first)
  const PUSH = 5;           // px a dot is pushed away from the click on its way
  const SHIFT = 6;          // px: how far a dot's new spot can be from its old one
  const BACK = 0.3;         // seconds to glide back when closing (the panel fades out in 0.35 s)

  let ants = [], raf = 0, w = 0, h = 0, bleed = 0, t0 = 0, closing = false;
  const easeIO = x => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));

  function startAnts(click) {
    stopAnts();
    if (typeof info === "undefined" || !info) return;             // shape image from sketch.js not loaded yet
    const r = closeBtn.getBoundingClientRect();
    w = r.width; h = r.height;
    // the canvas is bigger than the button by --bleed on every side (style.css); draw in button coordinates
    bleed = (cnv.getBoundingClientRect().width - w) / 2;
    const dpr = Math.min(2, devicePixelRatio || 1);
    cnv.width = Math.round((w + 2 * bleed) * dpr); cnv.height = Math.round((h + 2 * bleed) * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, bleed * dpr, bleed * dpr);

    // shape: the info blob
    const m = document.createElement("canvas");
    m.width = Math.ceil(w); m.height = Math.ceil(h);
    const g = m.getContext("2d", { willReadFrequently: true });
    g.drawImage(info.mask, 0, 0, w, h);
    const data = g.getImageData(0, 0, m.width, m.height).data;
    const inside = (x, y) => { x |= 0; y |= 0;
      return x >= 0 && y >= 0 && x < m.width && y < m.height && data[(y * m.width + x) * 4 + 3] > 100; };

    ants = copyLandingAnts();
    if (!ants.length) ants = fallbackAnts(inside);

    // a new spot for every dot, a few px away and still inside the shape
    const c = click || { x: w / 2, y: h / 2 };
    const far = Math.hypot(Math.max(c.x, w - c.x), Math.max(c.y, h - c.y)) || 1;
    for (const p of ants) {
      let nx = p.x0, ny = p.y0;
      for (let k = 0; k < 8; k++) {
        const ang = Math.random() * 6.283, d = SHIFT * (0.3 + Math.random() * 0.7);
        const tx = p.x0 + Math.cos(ang) * d, ty = p.y0 + Math.sin(ang) * d;
        if (inside(tx, ty)) { nx = tx; ny = ty; break; }
      }
      p.x1 = nx; p.y1 = ny;
      const dx = p.x0 - c.x, dy = p.y0 - c.y, dist = Math.hypot(dx, dy) || 1;
      p.px = dx / dist; p.py = dy / dist;                          // away from the click
      p.delay = (dist / far) * RIPPLE + Math.random() * 0.08;
      p.dur = MOVE * (0.8 + Math.random() * 0.4);
      p.push = PUSH * (0.6 + Math.random() * 0.8);
      if (!click) { p.delay = 0; p.dur = 0; }                      // resize: no animation, just place them
      p.wh = Math.random() * 6.283; p.wx = 0; p.wy = 0;
    }
    closing = false;
    t0 = performance.now();
    raf = requestAnimationFrame(tick);
  }

  // the dots that make up the info button on the landing page (sketch.js marks them with .btn)
  function copyLandingAnts() {
    if (typeof parts === "undefined" || typeof btn === "undefined" || !btn || typeof dotRadius !== "function") return [];
    const out = [];
    for (const p of parts) {
      if (!p.btn) continue;
      const x = p.hx + p.wx - btn.x, y = p.hy + p.wy - btn.y;
      out.push({ x0: x, y0: y, x, y, r: dotRadius(p.scout, p.sz), c: INK[p.c], a: p.a });
    }
    return out;
  }

  // only if sketch.js has no button dots yet: fill the shape on a jittered grid
  function fallbackAnts(inside) {
    const colors = typeof INK !== "undefined" ? INK : ["#fd9d24"];
    const step = Math.max(2.2, w / 45), out = [];
    for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
      const px = x + (Math.random() - 0.5) * step * 1.4, py = y + (Math.random() - 0.5) * step * 1.4;
      if (!inside(px, py)) continue;
      out.push({ x0: px, y0: py, x: px, y: py, r: 1.2 + Math.random() * 0.4,
        c: colors[(Math.random() * colors.length) | 0], a: 0.65 + Math.random() * 0.35 });
    }
    return out;
  }

  // closing: every dot glides from where it is now back to its spot on the landing page
  function antsGoHome() {
    if (!raf) return;
    for (const p of ants) { p.fx = p.x; p.fy = p.y; }
    closing = true;
    t0 = performance.now();
  }

  function stopAnts() { cancelAnimationFrame(raf); raf = 0; }

  function tick(now) {
    const s = (now - t0) / 1000;
    ctx.clearRect(-bleed, -bleed, w + 2 * bleed, h + 2 * bleed);
    for (const p of ants) {
      if (closing) {
        const e = easeIO(s / BACK);
        p.x = p.fx + (p.x0 - p.fx) * e; p.y = p.fy + (p.y0 - p.fy) * e;
      } else {
        const u = p.dur ? (s - p.delay) / p.dur : 1;
        if (u < 1) {
          // gliding to the new spot, pushed out from the click on the way
          const e = easeIO(u), bump = Math.sin(Math.PI * Math.max(0, u)) * p.push;
          p.x = p.x0 + (p.x1 - p.x0) * e + p.px * bump;
          p.y = p.y0 + (p.y1 - p.y0) * e + p.py * bump;
        } else {
          // arrived: milling, a short random walk within 2.5px of the new spot
          p.wh += (Math.random() - 0.5) * 0.7;
          p.wx += Math.cos(p.wh) * 0.08; p.wy += Math.sin(p.wh) * 0.08;
          if (p.wx * p.wx + p.wy * p.wy > 6.25) p.wh = Math.atan2(-p.wy, -p.wx);
          p.x = p.x1 + p.wx; p.y = p.y1 + p.wy;
        }
      }
      ctx.globalAlpha = p.a;
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(tick);
  }
})();

// ===================== Scrollbar =====================
// Thin custom scrollbar that stays hidden and only fades in while scrolling.
(() => {
  function addScrollbar(scroller, host) {
    const bar = document.createElement("div");
    bar.className = "scrollbar";
    bar.setAttribute("aria-hidden", "true");
    const thumb = document.createElement("div");
    thumb.className = "scrollbar__thumb";
    bar.appendChild(thumb);
    host.appendChild(bar);

    const isPage = scroller === document.documentElement;
    let hideTimer = 0;

    function update() {
      const view = isPage ? innerHeight : scroller.clientHeight;
      const total = scroller.scrollHeight;
      const top = isPage ? scrollY : scroller.scrollTop;
      if (total <= view + 1) { bar.classList.remove("is-visible"); return false; }
      const h = Math.max(32, view * view / total);                 // thumb length matches how much is in view
      thumb.style.height = h + "px";
      thumb.style.transform = `translateY(${(top / (total - view)) * (view - h)}px)`;
      return true;
    }
    

    (isPage ? window : scroller).addEventListener("scroll", () => {
      if (!update()) return;
      bar.classList.add("is-visible");
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => bar.classList.remove("is-visible"), 800);   // hide 0.8s after scrolling stops
    }, { passive: true });
    addEventListener("resize", update);
  }

  addScrollbar(document.documentElement, document.body);
  const about = document.getElementById("about");
  addScrollbar(about, about);
})();

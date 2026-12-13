(() => {
  const panel = document.getElementById("about");
  const openBtn = document.getElementById("info");
  const closeBtn = panel.querySelector(".about__close");
  const cnv = closeBtn.querySelector("canvas");
  const ctx = cnv.getContext("2d");

  let hideTimer = 0;

  function open() {
    clearTimeout(hideTimer);
    panel.hidden = false;
    document.documentElement.style.overflow = "hidden";          // the page behind stops scrolling (and the ants stay put)
    placeClose();
    startAnts();
    requestAnimationFrame(() => panel.classList.add("is-open"));   // let it render once so the fade runs
    openBtn.setAttribute("aria-expanded", "true");
    closeBtn.focus();
  }

  function close() {
    panel.classList.remove("is-open");
    openBtn.setAttribute("aria-expanded", "false");
    hideTimer = setTimeout(() => {                                 // after the fade in style.css
      panel.hidden = true;
      document.documentElement.style.overflow = "";
      stopAnts();
    }, 350);
    openBtn.focus();
  }

  openBtn.addEventListener("click", () => (panel.hidden ? open() : close()));
  closeBtn.addEventListener("click", close);
  addEventListener("keydown", e => { if (e.key === "Escape" && !panel.hidden) close(); });
  addEventListener("resize", () => { if (!panel.hidden) { placeClose(); startAnts(); } });

  // ---------- close button: same box as the info button ----------
  function placeClose() {
    const r = openBtn.getBoundingClientRect();
    Object.assign(closeBtn.style, {
      left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px",
    });
  }

  // ---------- close button ants ----------
  // the ants just mill around their spot (no mouse interaction)
  let ants = [], raf = 0, w = 0, h = 0;

  function startAnts() {
    stopAnts();
    if (typeof info === "undefined" || !info) return;             // shape image from sketch.js not loaded yet
    const r = closeBtn.getBoundingClientRect();
    w = r.width; h = r.height;
    const dpr = Math.min(2, devicePixelRatio || 1);
    cnv.width = Math.round(w * dpr); cnv.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // shape: the info blob (no × cut out)
    const m = document.createElement("canvas");
    m.width = Math.ceil(w); m.height = Math.ceil(h);
    const g = m.getContext("2d", { willReadFrequently: true });
    g.drawImage(info.mask, 0, 0, w, h);
    const data = g.getImageData(0, 0, m.width, m.height).data;
    const inside = (x, y) => { x |= 0; y |= 0;
      return x >= 0 && y >= 0 && x < m.width && y < m.height && data[(y * m.width + x) * 4 + 3] > 100; };

    // ants on a jittered grid inside the shape, coloured like the ones on the page
    const colors = typeof INK !== "undefined" ? INK : ["#fd9d24"];
    const step = Math.max(1.6, w / 60);
    ants = [];
    for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
      const px = x + (Math.random() - 0.5) * step * 1.4, py = y + (Math.random() - 0.5) * step * 1.4;
      if (!inside(px, py)) continue;
      const s = 0.9 + Math.random() * 1.3;
      ants.push({
        hx: px, hy: py, wh: Math.random() * 6.283, wx: 0, wy: 0,
        s, c: colors[(Math.random() * colors.length) | 0], a: 0.65 + Math.random() * 0.35,
      });
    }
    raf = requestAnimationFrame(tick);
  }

  function stopAnts() { cancelAnimationFrame(raf); raf = 0; }

  function tick() {
    ctx.clearRect(0, 0, w, h);
    for (const p of ants) {
      // milling: a short random walk within 2px of its spot
      p.wh += (Math.random() - 0.5) * 0.7;
      p.wx += Math.cos(p.wh) * 0.08; p.wy += Math.sin(p.wh) * 0.08;
      if (p.wx * p.wx + p.wy * p.wy > 4) p.wh = Math.atan2(-p.wy, -p.wx);
      ctx.globalAlpha = p.a;
      ctx.fillStyle = p.c;
      ctx.fillRect(p.hx + p.wx, p.hy + p.wy, p.s, p.s);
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

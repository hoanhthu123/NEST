// Phone check: open the site with ?debug at the end of the address (e.g. https://…github.io/?debug).
// A small box in the top-left corner then shows the frames per second and any JavaScript error,
// so problems can be seen on a phone, where there is no developer console.
// Without ?debug this file does nothing.
(() => {
  if (!/[?&]debug\b/.test(location.search)) return;
  const buildTag = ((document.currentScript && document.currentScript.src) || "").split("v=")[1];
  const lines = [];
  let box = null, fps = 0;
  function show() {
    if (!box) {
      if (!document.body) return;
      box = document.createElement("pre");
      box.style.cssText = "position:fixed;left:4px;top:4px;z-index:99999;margin:0;padding:6px 8px;max-width:92vw;" +
        "white-space:pre-wrap;font:11px/1.35 monospace;color:#fff;background:rgba(0,0,0,.72);pointer-events:none;";
      document.body.appendChild(box);
    }
    // build: the ?v= number of this file in index.html (shows which version the phone really runs)
    const build = buildTag || "?";
    const fix = typeof p5 === "undefined" ? "p5 NOT LOADED"
      : "iPhone fix " + (String(p5.prototype.createCanvas).includes("data-hidden") ? "on" : "OFF");
    box.textContent = "build " + build + "  fps " + fps + "  " + innerWidth + "×" + innerHeight + " @" + (devicePixelRatio || 1) +
      "\n" + fix + (lines.length ? "\n" : "") + lines.slice(-8).join("\n");
  }
  addEventListener("error", e => {
    const where = e.filename ? " (" + e.filename.split("/").pop() + ":" + e.lineno + ")" : " (failed to load: " + (e.target && (e.target.src || e.target.href)) + ")";
    lines.push("ERROR " + (e.message || "") + where); show();
  }, true);
  addEventListener("unhandledrejection", e => { lines.push("PROMISE " + (e.reason && e.reason.message || e.reason)); show(); });
  let n = 0, t0 = performance.now();
  (function tick(now) {
    n++;
    if (now - t0 >= 1000) { fps = Math.round(n * 1000 / (now - t0)); n = 0; t0 = now; show(); }
    requestAnimationFrame(tick);
  })(t0);
})();

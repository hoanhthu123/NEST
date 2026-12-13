// Background rain, seen from straight above, looking down at the ground.
// Each drop falls away from the viewer: it starts large and soft near the "camera",
// then shrinks and slides toward the point on the ground it will hit (perspective).
// Where it lands, a ring spreads out as a perfect circle (the ground is seen flat-on).
// Now and then there is a thunderclap: a soft flash and a short burst of heavier rain.
//
// Runs as its own p5 instance (so it doesn't clash with sketch.js) on a transparent canvas
// inside #rain-bg, which sits behind everything else (style.css). It never takes clicks.
(() => {
  const host = document.getElementById('rain-bg');
  if (!host) return;

  // ---------- settings ----------
  const GOLD = [212, 222, 111];      // #d4de6f — colour of the drops, ripples and splashes
  const CREAM = [255, 244, 207];     // thunder flash
  const AREA_PER_DROP = 30000;       // screen px² per drop: higher = fewer drops (was 8000)
  const CAM = 10;                    // camera height (same units as drop height)
  const TOP = 8.6;                   // drops start this high (close to the camera)

  new p5((p) => {
    let drops = [], rings = [], splashes = [];
    let flash = 0, nextThunder = 0, storm = 0;

    const dropCount = () => Math.round((p.width * p.height) / AREA_PER_DROP);

    p.setup = () => {
      p.createCanvas(p.windowWidth, p.windowHeight).parent(host);
      p.pixelDensity(1);              // thin faint lines: normal resolution is enough, and much lighter
      p.frameRate(30);                // the rain moves by elapsed time, so 30 fps looks the same at half the work
      for (let i = 0; i < dropCount(); i++) drops.push(newDrop(p.random(0, TOP)));
      nextThunder = p.millis() + p.random(6000, 14000);
    };

    p.windowResized = () => p.resizeCanvas(p.windowWidth, p.windowHeight);

    function newDrop(z) {
      return {
        gx: p.random(-0.05, 1.05) * p.width,   // where on the ground it will land
        gy: p.random(-0.05, 1.05) * p.height,
        z,                                     // height above the ground
        v: p.random(0.07, 0.11),               // fall speed per frame
        len: p.random(0.5, 1.2),               // streak length (motion blur), in height units
        a: p.random(0.35, 0.8),
      };
    }

    // ---------- perspective ----------
    // how much bigger / further from the centre a point at height z looks than one on the ground
    const scaleAt = z => CAM / (CAM - z);
    function project(gx, gy, z) {
      const f = scaleAt(z), cx = p.width / 2, cy = p.height / 2;
      return { x: cx + (gx - cx) * f, y: cy + (gy - cy) * f, f };
    }

    // ---------- draw ----------
    const about = document.getElementById('about');
    p.draw = () => {
      if (about && !about.hidden) return;   // the About panel covers the screen: no need to animate behind it
      const dt = Math.min(3, p.deltaTime / 16.67);
      p.clear();                                           // transparent: only the rain

      thunder();

      // ripples on the ground (underneath the falling rain)
      p.noFill();
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.t += dt / r.life;
        if (r.t >= 1) { rings.splice(i, 1); continue; }
        const e = 1 - Math.pow(1 - r.t, 3);               // fast at first, then slows
        const fade = Math.pow(1 - r.t, 1.6) * r.a;
        p.strokeWeight(r.w * (1 - r.t * 0.5));
        p.stroke(GOLD[0], GOLD[1], GOLD[2], 255 * fade);
        p.circle(r.x, r.y, 2 * r.R * e);
        if (r.double && r.t > 0.12) {                     // a smaller second ring follows the first
          const e2 = 1 - Math.pow(1 - (r.t - 0.12) / 0.88, 3);
          p.stroke(GOLD[0], GOLD[1], GOLD[2], 200 * fade);
          p.circle(r.x, r.y, 2 * r.R * 0.55 * e2);
        }
      }

      // tiny splash droplets
      p.noStroke();
      for (let i = splashes.length - 1; i >= 0; i--) {
        const s = splashes[i];
        s.t += dt / 18;
        if (s.t >= 1) { splashes.splice(i, 1); continue; }
        p.fill(GOLD[0], GOLD[1], GOLD[2], 200 * (1 - s.t));
        p.circle(s.x + s.dx * s.t, s.y + s.dy * s.t, 1.6);
      }

      // falling drops: streaks that point toward the centre and shrink as they fall
      const want = dropCount() * (1 + storm * 1.5);
      while (drops.length < want) drops.push(newDrop(p.random(TOP * 0.7, TOP)));
      storm = Math.max(0, storm - 0.002 * dt);

      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.z -= d.v * dt * (1 + storm * 0.5);
        if (d.z <= 0) {
          land(d.gx, d.gy);
          if (drops.length > want) { drops.splice(i, 1); continue; }
          Object.assign(d, newDrop(p.random(TOP * 0.85, TOP)));
          continue;
        }
        const head = project(d.gx, d.gy, d.z);
        const tail = project(d.gx, d.gy, Math.min(TOP + 1, d.z + d.len));
        // close to the camera the streak is soft and faint; it sharpens as it nears the ground
        const near = d.z / TOP;
        p.strokeWeight(0.6 + head.f * 0.35);
        p.stroke(GOLD[0], GOLD[1], GOLD[2], 255 * d.a * (1 - near * 0.65));
        p.line(tail.x, tail.y, head.x, head.y);
      }

      // thunder flash over the rain
      if (flash > 0.01) {
        p.noStroke();
        p.fill(CREAM[0], CREAM[1], CREAM[2], 70 * flash);
        p.rect(0, 0, p.width, p.height);
        flash *= 0.86;
      }
    };

    function land(x, y) {
      if (x < -60 || y < -60 || x > p.width + 60 || y > p.height + 60) return;
      const big = p.random() < 0.12;
      rings.push({
        x, y, t: 0,
        R: big ? p.random(70, 130) : p.random(14, 55),
        life: big ? p.random(110, 160) : p.random(50, 90),
        w: big ? 1.6 : 1.1,
        a: big ? 0.9 : p.random(0.45, 0.8),
        double: big || p.random() < 0.25,
      });
      const n = p.random(2, 5) | 0;
      for (let k = 0; k < n; k++) {
        const ang = p.random(p.TWO_PI), r = p.random(4, 12);
        splashes.push({ x, y, dx: Math.cos(ang) * r, dy: Math.sin(ang) * r, t: 0 });
      }
    }

    // ---------- thunder (automatic only; clicks are left to the page) ----------
    function thunder() {
      if (p.millis() > nextThunder) {
        strike();
        nextThunder = p.millis() + p.random(9000, 20000);
      }
    }

    function strike() {
      flash = 1;
      storm = Math.min(1, storm + 0.8);
      setTimeout(() => { flash = Math.max(flash, 0.6); }, 140);   // a second flicker
    }
  });
})();

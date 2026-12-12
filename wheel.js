// The eight-handled wheel, drawn as halftone dots. The light stays put while the wheel turns under it.
const NOTCH = Math.PI / 4;
const LIGHT = [-0.5, -0.6, 0.62];
const REST_X = -0.35, REST_Y = 0.5; // resting tilt, so it floats instead of facing you flat

// Brightness of a rounded bar/ring: d is the offset across it (-1..1), (nx, ny) the direction across it.
function tube(d, nx, ny) {
  return 0.16 + 0.9 * Math.max(0, nx * d * LIGHT[0] + ny * d * LIGHT[1] + Math.sqrt(1 - d * d) * LIGHT[2]);
}

// Brightness (0 = empty) of the wheel at a point, where the rim sits at about radius 0.9.
function shadeWheel(x, y, angle) {
  const r = Math.hypot(x, y);
  if (r > 1.32) return 0;
  const ux = r ? x / r : 0, uy = r ? y / r : 0;
  const local = Math.atan2(y, x) - angle, spoke = Math.round(local / NOTCH) * NOTCH;
  const lotus = 0.745 + 0.04 * Math.cos(8 * local); // inner ring dips between the spokes like petals
  for (const [mid, half] of [[0, 0.055], [0.125, 0.045], [0.215, 0.022], [lotus, 0.024], [0.89, 0.075]]) {
    if (Math.abs(r - mid) < half) return tube((r - mid) / half, ux, uy);
  }
  const along = r * Math.cos(local - spoke), across = r * Math.sin(local - spoke);
  let half = 0;
  if (r > 0.237 && r < 0.815) { // thin spoke with a bead, flaring into the rim
    half = 0.024 + 0.05 * Math.max(0, (along - 0.66) / 0.155) ** 2;
    half = Math.max(half, Math.sqrt(Math.max(0, 0.062 ** 2 - (along - 0.48) ** 2)));
  } else if (r > 0.965 && along < 1.03) half = 0.06; // collar
  else if (r > 0.965) { // pointed lotus-bud handle
    const u = (along - 1.03) / 0.27;
    if (u > 0 && u < 1) half = 0.2 * Math.sqrt(u) * (1 - u);
  }
  if (Math.abs(across) >= half) return 0;
  return tube(across / half, -Math.sin(spoke + angle), Math.cos(spoke + angle));
}

// Draws the wheel into a canvas sized by CSS. turn(notches) swings it; rotate(radians) sets it directly.
function mountWheel(canvas, {followsCursor = true} = {}) {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const ctx = canvas.getContext('2d');
  let angle = 0, from = 0, target = 0, started = 0, frame = 0, born = 0, grown = still.matches ? 1 : 0;
  let cursorX = -1e4, cursorY = -1e4, visible = false;
  let tiltX = REST_X, tiltY = REST_Y, aimX = REST_X, aimY = REST_Y;

  function draw() {
    const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const radius = Math.min(w, h) / 2 / 1.46, step = Math.max(4, radius / 64);
    const squashX = Math.cos(tiltX), squashY = Math.cos(tiltY);
    const metal = new Path2D(), shine = new Path2D();
    for (let py = step / 2; py < h; py += step) {
      for (let px = step / 2; px < w; px += step) {
        const x = (px - w / 2) / radius, y = (py - h / 2) / radius;
        // Perspective: the side tipped away from the viewer shrinks.
        const depth = 1 + 0.14 * (x * Math.sin(tiltX) + y * Math.sin(tiltY));
        const light = shadeWheel(x * depth / squashX, y * depth / squashY, angle);
        if (!light) continue;
        // Dots grow outwards from the hub on first sight, and scatter away from the cursor.
        const bloom = Math.max(0, Math.min(1, grown * 2.4 - Math.hypot(x, y)));
        if (!bloom) continue;
        const size = step * 0.56 * bloom * Math.sqrt(Math.min(1, light)), path = light > 0.93 ? shine : metal;
        const dx = px - cursorX, dy = py - cursorY, away = Math.hypot(dx, dy);
        const push = away < 130 ? (1 - away / 130) ** 2 * 34 / (away || 1) : 0;
        const dotX = px + dx * push, dotY = py + dy * push;
        path.moveTo(dotX + size, dotY); path.arc(dotX, dotY, size, 0, 7);
      }
    }
    const style = getComputedStyle(canvas);
    ctx.fillStyle = style.getPropertyValue('--brass'); ctx.fill(metal);
    ctx.fillStyle = style.getPropertyValue('--bone'); ctx.fill(shine);
  }
  function tick(now) {
    born ||= now; grown = Math.max(grown, Math.min(1, (now - born) / 1600));
    const t = Math.min(1, (now - started) / 1100), p = t - 1;
    angle = from + (target - from) * (1 + 2.4 * p ** 3 + 1.4 * p ** 2); // heavy swing, slight overshoot, settle
    tiltX += (aimX - tiltX) * 0.08; tiltY += (aimY - tiltY) * 0.08;
    draw();
    const moving = t < 1 || grown < 1 || Math.abs(aimX - tiltX) + Math.abs(aimY - tiltY) > 0.002;
    frame = moving ? requestAnimationFrame(tick) : 0;
  }
  const wake = () => { if (!frame && visible) frame = requestAnimationFrame(tick); };

  new ResizeObserver(draw).observe(canvas);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); }).observe(canvas);
  if (followsCursor && matchMedia('(pointer: fine)').matches) addEventListener('pointermove', e => {
    if (still.matches) return;
    if (!visible) return;
    const box = canvas.getBoundingClientRect();
    cursorX = e.clientX - box.left; cursorY = e.clientY - box.top;
    aimX = REST_X + 0.5 * (e.clientX / innerWidth - 0.5); aimY = REST_Y + 0.4 * (e.clientY / innerHeight - 0.5);
    wake();
  }, {passive: true});

  return {
    turn(notches) {
      target += notches * NOTCH;
      if (still.matches) { angle = from = target; draw(); return; }
      from = angle; started = performance.now(); wake();
    },
    rotate(radians) { angle = from = target = radians; wake(); },
  };
}

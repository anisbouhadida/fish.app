export type FishDive = ReturnType<typeof fishDive>;

export function fishDive(ctx: CanvasRenderingContext2D, image: HTMLImageElement, start = 0) {
  const W = 660,
    H = 440,
    water = 341;
  const { sin, cos, min, max, round, abs, exp, PI } = Math;
  const clamp = (x: number) => min(1, max(0, x));
  function ease(x: number) {
    x = clamp(x);
    return x * x * (3 - 2 * x);
  }
  const bump = (x: number) => exp(-x * x);
  const nx = 66,
    ny = 35,
    stride = nx + 1;
  // The 660 × 440 Silk print has a separate reflection below row 348.
  // Reuse frame and depth buffers across the whole dive.
  const frame = ctx.createImageData(W, H),
    pixels = new Uint32Array(frame.data.buffer);
  const zbuffer = new Float32Array(W * H);
  const mesh = Array.from({ length: stride * (ny + 1) }, (_, i) => ({
    u: (i % stride) * 10,
    v: Math.floor(i / stride) * 10,
    x: 0,
    y: 0,
    z: 0,
    light: 1,
  }));
  const spine = Array.from({ length: stride }, () => ({
    x: 0,
    y: 0,
    z: 0,
    dx: 0,
    dy: 0,
    dz: 0,
    pitch: 0,
    yaw: 0,
    roll: 0,
    phase: 0,
  }));
  ctx.drawImage(image, 0, 0);
  const source = new Uint32Array(ctx.getImageData(0, 0, W, H).data.buffer);
  type Vertex = (typeof mesh)[number];
  const mix = (a: number, b: number, f: number) => a + (b - a) * f;
  // A rigid skull and a chain of constant length vertebrae. The stroke travels
  // from the body into the fin rays, which roll and fold around the spine.
  function pose(t: number, dive: number, beat: number, exit: number) {
    // The gills describe the arc. Nose and tail cross the same water plane.
    const travel = t - 1.07;
    const theta = 1.41 * travel + 0.62 * travel ** 3;
    const tangent = max(-1.29, min(1.29, theta));
    const angle = Math.atan2(228 * sin(tangent), 181 * cos(tangent));
    const beyond = (theta - tangent) * 222;
    const stroke = ease((exit - 0.01) / 1.04);
    const foldIn = ease((exit - 0.05) / 0.89);

    for (let i = 0; i <= nx; i++) {
      const bone = spine[i],
        u = 10 * i,
        tail = clamp((345 - u) / 310);
      const lag = clamp((510 - u) / 470);
      const phase = 5.35 * t - 5.2 * lag + 0.45;
      const kick = bump((t - 1.76 - 0.38 * lag) / 0.26) * beat;
      const flex = ease((455 - u) / 355);
      const fold = ease((370 - u) / 340);
      const curve = clamp((505 - u) / 465);
      const arc = max(-1.52, angle - curve * (1.72 + 0.26 * bump(travel / 0.64)));
      const pitch =
        mix(arc, 1.26 - 0.91 * fold, dive) +
        beat * (0.035 + 0.185 * flex) * sin(phase + 0.65) -
        0.18 * kick * flex +
        foldIn * (0.14 + 0.78 * fold) -
        0.28 * flex * bump((exit - 0.21 - 0.24 * lag) / 0.17);
      const yaw =
        beat * (0.06 + 0.48 * flex) * sin(phase - 0.8) +
        dive * 0.22 * tail +
        (0.56 + 0.43 * flex) * (1 - ease((t - 0.48) / 0.88)) +
        0.38 * foldIn * flex;
      bone.dx = cos(pitch) * cos(yaw);
      bone.dy = sin(pitch) * cos(yaw);
      bone.dz = sin(yaw);
      bone.pitch = pitch;
      bone.yaw = yaw;
      bone.roll =
        beat * (0.045 + 0.49 * flex) * sin(phase - 0.23) + 0.19 * tail + 0.69 * foldIn * flex;
      bone.phase = phase;
    }
    const base = spine[34];
    let gx = 330 + 181 * sin(tangent) + beyond * cos(angle);
    let gy = 390 - 228 * cos(tangent) + beyond * sin(angle);
    for (let i = 54; i > 34; --i) {
      gx -= 4.22 * (spine[i].dx + spine[i - 1].dx);
      gy -= 4.22 * (spine[i].dy + spine[i - 1].dy);
    }
    base.x = mix(gx, 400 + 7 * beat * sin(3 * t), dive) + 51 * stroke;
    base.y = mix(gy, 345 + 8 * beat * sin(t * 4.7), dive) + 375 * stroke;
    base.z = 0;
    for (const dir of [-1, 1]) {
      for (let i = 34 + dir; i >= 0 && i <= nx; i += dir) {
        const b = spine[i],
          a = spine[i - dir],
          step = dir * 4.22;
        b.x = a.x + step * (a.dx + b.dx);
        b.y = a.y + step * (a.dy + b.dy);
        b.z = a.z + step * (a.dz + b.dz);
      }
    }
    for (const p of mesh) {
      const { u, v } = p,
        b = spine[u / 10],
        f = ease((485 - u) / 345);
      const y = (v - (173 + 27 * ease((u - 300) / 300))) * 0.84;
      const rim = ease((abs(y) - 19) / 108),
        free = f + 0.7 * (1 - f) * rim;
      const ray = Math.atan2(y, max(45, 440 - u));
      const wave = b.phase - 2.9 * ray - 0.8 * rim;
      const roll =
        b.roll +
        0.29 * free * sin(7.5 * ray + 1.1 * beat * sin(wave)) +
        0.26 * free * beat * sin(wave);
      const wrap = 0.47 * (1 - ease((t - 0.68 - 0.29 * f) / 0.73)) + 0.45 * foldIn;
      const fan = 1 - (0.1 * dive + wrap) * free + 0.085 * free * beat * sin(wave - 1.0);
      const lateral = y * fan * cos(roll),
        depth = y * fan * sin(roll);
      const axial = 9 * free * beat * sin(wave - 1.6) - depth * sin(b.yaw);
      const z = b.z + depth * cos(b.yaw),
        k = 1350 / (1350 - z);
      const px = b.x + axial * cos(b.pitch) - lateral * sin(b.pitch);
      const py = b.y + axial * sin(b.pitch) + lateral * cos(b.pitch);
      p.x = 330 + (px - 330) * k;
      p.y = water + (py - water) * k;
      p.z = z;
      p.light = 1 + 0.16 * free * sin(roll) * sin(8 * ray + 0.4);
    }
  }
  // Draw the textured membrane with depth testing where the fin folds over itself.
  function triangle(a: Vertex, b: Vertex, c: Vertex) {
    const x0 = max(0, Math.ceil(min(a.x, b.x, c.x))),
      x1 = min(W - 1, Math.floor(max(a.x, b.x, c.x)));
    const y0 = max(0, Math.ceil(min(a.y, b.y, c.y))),
      y1 = min(water, Math.floor(max(a.y, b.y, c.y)));
    if (x0 > x1 || y0 > y1) return;
    const bx = b.x - a.x,
      by = b.y - a.y,
      cx = c.x - a.x,
      cy = c.y - a.y;
    const det = bx * cy - by * cx;
    if (abs(det) < 0.0001) return;
    const du = cy / det,
      dv = -by / det;
    for (let y = y0; y <= y1; y++) {
      let f = ((x0 - a.x) * cy - (y - a.y) * cx) / det,
        g = ((y - a.y) * bx - (x0 - a.x) * by) / det;
      for (let x = x0; x <= x1; x++, f += du, g += dv) {
        if (f < -0.00001 || g < -0.00001 || f + g > 1.00001) continue;
        const q = 1 - f - g,
          j = y * W + x,
          z = a.z * q + b.z * f + c.z * g;
        if (z < zbuffer[j]) continue;
        const u = round(a.u * q + b.u * f + c.u * g),
          v = round(a.v * q + b.v * f + c.v * g);
        if (v >= 349 || u >= W) continue;
        const color = source[v * W + u];
        if (!(color >>> 24)) continue;
        const l = a.light * q + b.light * f + c.light * g;
        pixels[j] =
          (color & 0xff000000) |
          min(255, (color & 255) * l) |
          (min(255, ((color >> 8) & 255) * l) << 8) |
          (min(255, ((color >> 16) & 255) * l) << 16);
        zbuffer[j] = z;
      }
    }
  }
  function waterline(t: number, beat: number, exit: number) {
    for (let j = 1; j < 94; j++) {
      const wav = sin(j * 1.74 + 0.65 * sin(j * 15.18) + beat * sin(t * 4 - j * 0.14));
      const offset = round((5 + j * 0.34) * wav + beat * 6 * sin(j * 0.5 - t * 5));
      const from = water - 1 - round(j * 3.16 + 3 * wav);
      const alpha = (0.46 + 0.28 * wav) * Math.pow(1 - j / 94, 1.35);
      for (let x = max(0, -offset); x < min(W, W - offset); x++) {
        const c = pixels[from * W + x + offset];
        if (c >>> 24) pixels[(water + j) * W + x] = (c & 0x00ffffff) | (((c >>> 24) * alpha) << 24);
      }
    }
    ctx.putImageData(frame, 0, 0);
    ctx.save();
    const glint = ctx.createLinearGradient(18, water, 645, water);
    ['#7775bc00', '#938dcfaa', '#282449cc', '#8d88c6bb', '#7775bc00'].forEach((c, i) =>
      glint.addColorStop(i / 4, c),
    );
    ctx.fillStyle = glint;
    for (let i = 0; i < 12; i++) {
      ctx.globalAlpha = 0.39 + 0.25 * cos(i * 8);
      ctx.beginPath();
      ctx.ellipse(
        335 + 24 * sin(32 * i),
        water + 1 + 0.095 * i * i,
        310 - 9 * i,
        0.8 + cos(i * 2) * 0.55,
        0,
        0,
        2 * PI,
      );
      ctx.fill();
    }
    function ring(x: number, a: number, r: number) {
      if (a <= 0 || a >= 1) return;
      ctx.globalAlpha = 0.96 * (1 - a) ** 1.5;
      ctx.strokeStyle = '#7169ab';
      ctx.lineWidth = 1.9 - a;
      ctx.beginPath();
      ctx.ellipse(x, water + 1, r * Math.pow(a, 0.74), r * 0.091 * a, 0, 0, 2 * PI);
      ctx.stroke();
    }
    function spray(x: number, time: number, strength: number) {
      for (let i = 0; i < 7; i++) {
        const a = (time - 0.026 * i) / (0.45 + 0.085 * sin(i * 8));
        if (a < 0 || a >= 1) continue;
        const sign = i % 2 ? -1 : 1;
        ctx.globalAlpha = 0.82 * (1 - a * a);
        ctx.fillStyle = i % 3 ? '#695f97' : '#2a274a';
        ctx.beginPath();
        ctx.ellipse(
          x + sign * (7 + strength * (59 + 32 * sin(i * 13)) * a),
          water - 4 * a * (1 - a) * strength * (45 + 28 * cos(i * 7)),
          1.55 + (i % 2),
          3 + (i % 3),
          sign * (1 - 2 * a),
          0,
          2 * PI,
        );
        ctx.fill();
      }
    }
    const wakeTime = exit > 0 ? exit : wakeOffset ? t + wakeOffset : 0;
    for (let i = 0; i < 3; i++) {
      ring(182 - 6 * i, (t - 0.15 - 0.18 * i) / 1.27, 143 + 9 * i);
      ring(520 - 34 * i, (t - 1.65 - 0.17 * i) / 1.37, 138 + 28 * i);
      ring(400 - 4 * i, (wakeTime - 0.14 - 0.21 * i) / 1.26, 225 - 12 * i);
    }
    spray(182, t - 0.19, 0.7);
    spray(525, t - 1.65, 1);
    spray(394, wakeTime - 0.54, 0.42);
    ctx.restore();
  }
  function draw(t: number, exit = 0) {
    const dive = ease((t - 1.57) / 0.54);
    const beat = 0.86 * (1 - ease((t - 1.76) / 1.65));
    pixels.fill(0);
    zbuffer.fill(-1000);
    pose(t, dive, beat, exit);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = j * stride + i;
        triangle(mesh[a], mesh[a + 1], mesh[a + stride]);
        triangle(mesh[a + 1], mesh[a + 1 + stride], mesh[a + stride]);
      }
    waterline(t, beat, exit);
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let age = start,
    leaveAt = Infinity,
    last = 0,
    raf = 0;
  let wakeOffset = 0,
    retrying = false;
  function render(now: number) {
    if (reduced.matches) {
      draw(4);
      return;
    }
    age += last ? max(0, min(0.06, (now - last) / 1000)) : 0;
    last = now;
    // Finish the arc before folding the tail below the water. Wait there
    // during a long request. Only another failure brings the fish back.
    if (!retrying && age >= leaveAt + 1.04) {
      wakeOffset = age - leaveAt;
      age = 0;
      leaveAt = Infinity;
    }
    draw(min(age, 3.5), max(0, age - leaveAt));
    if (isFinite(leaveAt) ? age < leaveAt + 1.82 : age < 3.5) raf = requestAnimationFrame(render);
  }
  function resume() {
    cancelAnimationFrame(raf);
    last = 0;
    render(performance.now());
  }
  reduced.addEventListener('change', resume);
  resume();
  return {
    age: () => min(age, 3.5),
    submerge() {
      if (reduced.matches || isFinite(leaveAt)) return;
      leaveAt = max(1.99, age);
      resume();
    },
    setRetrying(pending: boolean) {
      if (retrying === pending) return;
      retrying = pending;
      if (pending) this.submerge();
      else if (!reduced.matches && age >= leaveAt + 1.04) resume();
    },
    destroy() {
      cancelAnimationFrame(raf);
      reduced.removeEventListener('change', resume);
    },
  };
}

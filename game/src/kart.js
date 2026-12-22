// Drawing the karts and the things beside the road. Everything is plain
// canvas shapes: a kart is a shadow, four wheels, a rounded body, a seat,
// a driver with a helmet and a scarf that flutters with speed. Roadside
// sprites (lanterns, pines, stalls...) are drawn the same way, scaled by
// their perspective size so near ones tower and far ones shrink.

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * f)));
  return `rgb(${r},${g},${b})`;
}

// Draw one kart from behind. (x, y) is the ground point under its centre,
// w its width in pixels. opts: steer (-1..1 lean), spin (radians of a
// spin-out), boost (flames), shield (bubble), scarfPhase, name, player.
export function drawKart(ctx, x, y, w, body, helmet, opts = {}) {
  const h = w * 0.82;
  const steer = opts.steer || 0;
  const spin = opts.spin || 0;
  ctx.save();
  ctx.translate(x, y);
  if (spin) ctx.rotate(Math.sin(spin) * 0.5);
  ctx.transform(1, 0, steer * -0.08, 1, 0, 0);

  // Ground shadow.
  ctx.fillStyle = 'rgba(10,14,30,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.02, w * 0.52, h * 0.10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Boost flames behind the exhausts.
  if (opts.boost) {
    for (const side of [-1, 1]) {
      const fx = side * w * 0.20;
      const flick = 0.75 + 0.45 * Math.sin((opts.scarfPhase || 0) * 22 + side);
      const grad = ctx.createLinearGradient(fx, -h * 0.16, fx, h * 0.16 * flick);
      grad.addColorStop(0, '#fff3b0');
      grad.addColorStop(0.45, '#ffb703');
      grad.addColorStop(1, 'rgba(251,84,43,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(fx - w * 0.07, -h * 0.16);
      ctx.lineTo(fx + w * 0.07, -h * 0.16);
      ctx.lineTo(fx, h * 0.18 * flick);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Rear wheels, then the smaller front wheels peeking out.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#171a24';
    roundRect(ctx, side * w * 0.40 - w * 0.11, -h * 0.34, w * 0.22, h * 0.34, w * 0.07);
    ctx.fill();
    ctx.fillStyle = '#3d4457';
    ctx.beginPath();
    ctx.ellipse(side * w * 0.40, -h * 0.17, w * 0.055, h * 0.085, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#12141d';
    roundRect(ctx, side * w * 0.34 - w * 0.075, -h * 0.46, w * 0.15, h * 0.24, w * 0.05);
    ctx.fill();
  }

  // Body: a rounded shell with a darker undertray and a racing stripe.
  ctx.fillStyle = shade(body, 0.62);
  roundRect(ctx, -w * 0.42, -h * 0.42, w * 0.84, h * 0.30, w * 0.13);
  ctx.fill();
  ctx.fillStyle = body;
  roundRect(ctx, -w * 0.40, -h * 0.56, w * 0.80, h * 0.34, w * 0.16);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  roundRect(ctx, -w * 0.07, -h * 0.56, w * 0.14, h * 0.30, w * 0.05);
  ctx.fill();
  // Nose cone between the front wheels.
  ctx.fillStyle = shade(body, 1.12);
  ctx.beginPath();
  ctx.moveTo(-w * 0.20, -h * 0.52);
  ctx.lineTo(w * 0.20, -h * 0.52);
  ctx.lineTo(w * 0.11, -h * 0.72);
  ctx.lineTo(-w * 0.11, -h * 0.72);
  ctx.closePath();
  ctx.fill();
  // Exhaust pipes.
  ctx.fillStyle = '#8d99ae';
  for (const side of [-1, 1]) {
    roundRect(ctx, side * w * 0.20 - w * 0.045, -h * 0.24, w * 0.09, h * 0.10, w * 0.03);
    ctx.fill();
  }
  // Number plate.
  if (w > 46) {
    ctx.fillStyle = '#f8f9fa';
    roundRect(ctx, -w * 0.11, -h * 0.40, w * 0.22, h * 0.17, w * 0.04);
    ctx.fill();
    ctx.fillStyle = '#14213d';
    ctx.font = `800 ${Math.round(h * 0.15)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(opts.number ?? ''), 0, -h * 0.31);
  }

  // Seat back and the driver's shoulders.
  ctx.fillStyle = '#232946';
  roundRect(ctx, -w * 0.21, -h * 0.78, w * 0.42, h * 0.34, w * 0.10);
  ctx.fill();
  ctx.fillStyle = shade(body, 0.78);
  roundRect(ctx, -w * 0.19, -h * 0.72, w * 0.38, h * 0.20, w * 0.09);
  ctx.fill();
  // Arms reaching for the wheel.
  ctx.strokeStyle = shade(body, 0.78);
  ctx.lineWidth = Math.max(2, w * 0.075);
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * w * 0.17, -h * 0.66);
    ctx.quadraticCurveTo(side * w * 0.26, -h * 0.60, side * w * 0.15 + steer * w * 0.05, -h * 0.56);
    ctx.stroke();
  }
  // Steering wheel.
  ctx.strokeStyle = '#171a24';
  ctx.lineWidth = Math.max(2, w * 0.045);
  ctx.beginPath();
  ctx.ellipse(steer * w * 0.05, -h * 0.58, w * 0.16, h * 0.075, steer * 0.5, 0, Math.PI * 2);
  ctx.stroke();

  // Scarf, fluttering behind the helmet.
  const phase = opts.scarfPhase || 0;
  ctx.fillStyle = opts.scarf || '#ffd166';
  ctx.beginPath();
  ctx.moveTo(-w * 0.05, -h * 0.86);
  ctx.quadraticCurveTo(
    -w * 0.30 - steer * w * 0.1, -h * (0.82 + 0.05 * Math.sin(phase * 9)),
    -w * (0.38 + 0.06 * Math.sin(phase * 13)), -h * (0.72 + 0.07 * Math.cos(phase * 11)),
  );
  ctx.quadraticCurveTo(-w * 0.22, -h * 0.72, -w * 0.04, -h * 0.76);
  ctx.closePath();
  ctx.fill();

  // Helmet with a stripe and a visor shadow.
  ctx.fillStyle = helmet;
  ctx.beginPath();
  ctx.arc(steer * w * 0.04, -h * 0.88, w * 0.185, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.ellipse(steer * w * 0.04, -h * 0.95, w * 0.032, h * 0.10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(20,33,61,0.55)';
  ctx.beginPath();
  ctx.ellipse(steer * w * 0.04, -h * 0.80, w * 0.15, h * 0.045, 0, 0, Math.PI);
  ctx.fill();

  // Bubble shield.
  if (opts.shield) {
    ctx.strokeStyle = 'rgba(144,224,239,0.9)';
    ctx.lineWidth = Math.max(2, w * 0.03);
    ctx.fillStyle = 'rgba(144,224,239,0.16)';
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.52, w * 0.58, h * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(0, -h * 0.52, w * 0.5, Math.PI * 1.15, Math.PI * 1.5);
    ctx.stroke();
  }

  ctx.restore();

  // Name tag above a rival, so the player learns who they are chasing.
  if (opts.name && w > 40) {
    ctx.save();
    ctx.font = `700 ${Math.max(11, Math.min(17, w * 0.16))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    const tw = ctx.measureText(opts.name).width + 14;
    ctx.fillStyle = 'rgba(13,20,40,0.62)';
    roundRect(ctx, x - tw / 2, y - h * 1.28, tw, 22, 11);
    ctx.fill();
    ctx.fillStyle = opts.player ? '#ffd166' : '#eef4ff';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.name, x, y - h * 1.28 + 12);
    ctx.restore();
  }
}

// A floating item crate: a striped box with a star, bobbing and turning.
export function drawItemBox(ctx, x, y, size, t) {
  const bob = Math.sin(t * 3.2) * size * 0.12;
  const squash = 0.82 + 0.18 * Math.abs(Math.sin(t * 2.1));
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.fillStyle = 'rgba(10,14,30,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, size * 0.62 - bob, size * 0.42, size * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.scale(squash, 1);
  const grad = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
  grad.addColorStop(0, '#ffe8a3');
  grad.addColorStop(0.5, '#ffb703');
  grad.addColorStop(1, '#fb8500');
  ctx.fillStyle = grad;
  roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = Math.max(2, size * 0.06);
  roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.18);
  ctx.stroke();
  // Star.
  ctx.fillStyle = '#fff7e0';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? size * 0.30 : size * 0.13;
    const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawCoin(ctx, x, y, size, t) {
  const wobble = Math.abs(Math.cos(t * 4)) * 0.75 + 0.25;
  ctx.save();
  ctx.translate(x, y - size * 0.5);
  ctx.fillStyle = 'rgba(10,14,30,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, size * 0.55, size * 0.4, size * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  const grad = ctx.createRadialGradient(-size * 0.15, -size * 0.2, size * 0.1, 0, 0, size * 0.55);
  grad.addColorStop(0, '#fff3b0');
  grad.addColorStop(0.7, '#ffd60a');
  grad.addColorStop(1, '#e09f00');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.5 * wobble, size * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(146,96,0,0.8)';
  ctx.lineWidth = Math.max(1.5, size * 0.06);
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.34 * wobble, size * 0.34, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawOil(ctx, x, y, w) {
  ctx.save();
  ctx.fillStyle = 'rgba(18,16,34,0.82)';
  ctx.beginPath();
  ctx.ellipse(x, y, w * 0.5, w * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(120,90,200,0.35)';
  ctx.beginPath();
  ctx.ellipse(x - w * 0.14, y - w * 0.03, w * 0.22, w * 0.06, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(90,200,220,0.3)';
  ctx.beginPath();
  ctx.ellipse(x + w * 0.18, y + w * 0.02, w * 0.16, w * 0.045, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Roadside scenery. (x, y) is the ground point, s a rough height in px.
export function drawSprite(ctx, kind, x, y, s, hue = 0, t = 0) {
  if (s < 4) return;
  ctx.save();
  ctx.translate(x, y);
  // Soft shadow to the right, away from the low sun.
  ctx.fillStyle = 'rgba(10,20,40,0.22)';
  ctx.beginPath();
  ctx.ellipse(s * 0.16, 0, s * 0.34, s * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();

  if (kind === 'lantern') {
    ctx.strokeStyle = '#3a2e39';
    ctx.lineWidth = Math.max(2, s * 0.045);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -s * 0.92);
    ctx.quadraticCurveTo(0, -s, s * 0.16, -s);
    ctx.stroke();
    const glow = 0.75 + 0.25 * Math.sin(t * 2.4 + x * 0.01);
    const grad = ctx.createRadialGradient(s * 0.18, -s * 0.88, 1, s * 0.18, -s * 0.88, s * 0.34);
    grad.addColorStop(0, `rgba(255,214,120,${0.95 * glow})`);
    grad.addColorStop(0.55, `rgba(255,150,80,${0.55 * glow})`);
    grad.addColorStop(1, 'rgba(255,120,60,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(s * 0.18, -s * 0.88, s * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hue > 0.5 ? '#ff8fa3' : '#ffd166';
    ctx.beginPath();
    ctx.ellipse(s * 0.18, -s * 0.88, s * 0.11, s * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,60,20,0.7)';
    ctx.lineWidth = Math.max(1, s * 0.02);
    for (const f of [-0.06, 0, 0.06]) {
      ctx.beginPath();
      ctx.moveTo(s * (0.18 + f), -s * 1.0);
      ctx.lineTo(s * (0.18 + f), -s * 0.76);
      ctx.stroke();
    }
  } else if (kind === 'pine') {
    ctx.fillStyle = '#5b3a29';
    ctx.fillRect(-s * 0.045, -s * 0.34, s * 0.09, s * 0.34);
    const greens = ['#14532d', '#166534', '#15803d'];
    for (let i = 0; i < 3; i++) {
      const wHalf = s * (0.42 - i * 0.10);
      const base = -s * (0.26 + i * 0.24);
      ctx.fillStyle = greens[i];
      ctx.beginPath();
      ctx.moveTo(-wHalf, base);
      ctx.lineTo(0, base - s * 0.42);
      ctx.lineTo(wHalf, base);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === 'rock') {
    ctx.fillStyle = '#7d8597';
    ctx.beginPath();
    ctx.moveTo(-s * 0.42, 0);
    ctx.lineTo(-s * 0.30, -s * 0.34);
    ctx.lineTo(-s * 0.05, -s * 0.52);
    ctx.lineTo(s * 0.30, -s * 0.40);
    ctx.lineTo(s * 0.44, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.moveTo(-s * 0.30, -s * 0.34);
    ctx.lineTo(-s * 0.05, -s * 0.52);
    ctx.lineTo(s * 0.08, -s * 0.30);
    ctx.lineTo(-s * 0.14, -s * 0.22);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'umbrella') {
    ctx.strokeStyle = '#e8e3d9';
    ctx.lineWidth = Math.max(2, s * 0.04);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(s * 0.08, -s * 0.72);
    ctx.stroke();
    const cols = hue > 0.5 ? ['#ef476f', '#fff1f2'] : ['#06d6a0', '#f1fa8c'];
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = cols[i % 2];
      ctx.beginPath();
      ctx.moveTo(s * 0.08, -s * 0.78);
      const a1 = Math.PI + (i / 6) * Math.PI;
      const a2 = Math.PI + ((i + 1) / 6) * Math.PI;
      ctx.lineTo(s * 0.08 + Math.cos(a1) * s * 0.52, -s * 0.78 - Math.sin(a1) * s * 0.30);
      ctx.lineTo(s * 0.08 + Math.cos(a2) * s * 0.52, -s * 0.78 - Math.sin(a2) * s * 0.30);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === 'tent' || kind === 'stall') {
    const wHalf = s * 0.55;
    ctx.fillStyle = '#8a5a44';
    ctx.fillRect(-wHalf, -s * 0.42, wHalf * 2, s * 0.42);
    ctx.fillStyle = '#6f4633';
    ctx.fillRect(-wHalf, -s * 0.42, wHalf * 2, s * 0.10);
    const cols = hue > 0.5 ? ['#e63946', '#f1faee'] : ['#118ab2', '#f1faee'];
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = cols[i % 2];
      const x0 = -wHalf + (i / 6) * wHalf * 2;
      ctx.beginPath();
      ctx.moveTo(x0, -s * 0.42);
      ctx.lineTo(0, -s * 0.88);
      ctx.lineTo(x0 + wHalf * 2 / 6, -s * 0.42);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(0, -s * 0.9, Math.max(2, s * 0.05), 0, Math.PI * 2);
    ctx.fill();
    if (kind === 'stall') {
      // Crates of festival fruit in front of the counter.
      const fruit = ['#ff8500', '#ef476f', '#ffd60a', '#80ed99'];
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = fruit[i];
        ctx.beginPath();
        ctx.arc(-wHalf * 0.66 + i * wHalf * 0.44, -s * 0.30, Math.max(2, s * 0.09), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (kind === 'stand') {
    const wHalf = s * 0.85;
    ctx.fillStyle = '#495867';
    ctx.fillRect(-wHalf, -s * 0.62, wHalf * 2, s * 0.62);
    const crowd = ['#ffd166', '#ef476f', '#06d6a0', '#90e0ef', '#f8f9fa', '#ff9f1c'];
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 14; i++) {
        ctx.fillStyle = crowd[(i * 3 + row * 7) % crowd.length];
        const cx = -wHalf + (i + 0.5) * (wHalf * 2 / 14);
        const cy = -s * (0.16 + row * 0.13) + Math.sin(t * 6 + i * 1.7 + row) * s * 0.012;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(1.6, s * 0.045), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#14213d';
    ctx.beginPath();
    ctx.moveTo(-wHalf * 1.06, -s * 0.62);
    ctx.lineTo(0, -s * 0.86);
    ctx.lineTo(wHalf * 1.06, -s * 0.62);
    ctx.closePath();
    ctx.fill();
    // Bunting under the roof.
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = crowd[i % crowd.length];
      const bx = -wHalf + (i / 10) * wHalf * 2;
      ctx.beginPath();
      ctx.moveTo(bx, -s * 0.60);
      ctx.lineTo(bx + wHalf * 0.2, -s * 0.60);
      ctx.lineTo(bx + wHalf * 0.1, -s * 0.48);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === 'sign') {
    ctx.fillStyle = '#5b3a29';
    ctx.fillRect(-s * 0.035, -s * 0.62, s * 0.07, s * 0.62);
    ctx.fillStyle = hue > 0.5 ? '#118ab2' : '#e63946';
    roundRect(ctx, -s * 0.34, -s * 0.92, s * 0.68, s * 0.34, s * 0.06);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = Math.max(1.5, s * 0.035);
    ctx.beginPath();
    ctx.moveTo(-s * 0.16, -s * 0.75);
    ctx.lineTo(s * 0.14, -s * 0.75);
    ctx.moveTo(s * 0.02, -s * 0.86);
    ctx.lineTo(s * 0.16, -s * 0.75);
    ctx.lineTo(s * 0.02, -s * 0.64);
    ctx.stroke();
  }
  ctx.restore();
}

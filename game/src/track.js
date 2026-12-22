// Lantern Bay Circuit: a festival loop around a seaside bay at dusk.
// The track is a list of short road segments. Each segment knows how hard
// the road bends there (curve), how high it sits (y1 -> y2), what stands
// beside it, and whether an item box or a line of coins waits on it.

export const SEG_LEN = 200;      // world units per segment
export const RUMBLE = 3;         // segments per red/white rumble band
export const ROAD_W = 2150;      // half-width of the road, world units
export const DRAW_DIST = 92;     // segments drawn ahead of the camera
export const TOTAL_LAPS = 3;

// A tiny deterministic generator, so the circuit, its scenery and its
// coin lines are the same on every load and in every screenshot.
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeIn = (a, b, t) => a + (b - a) * t * t;
const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);

export function buildTrack() {
  const segments = [];
  const rng = makeRng(20261223);

  function lastY() {
    return segments.length === 0 ? 0 : segments[segments.length - 1].y2;
  }

  function addSegment(curve, y) {
    const n = segments.length;
    segments.push({
      index: n,
      curve,
      y1: lastY(),
      y2: y,
      sprites: [],
      coins: [],
      itemBox: null,
      fog: 0,
      clip: 0,
      looped: false,
      // Projection scratch space, rewritten every frame.
      p1: { world: { x: 0, y: 0, z: n * SEG_LEN }, camera: {}, screen: {} },
      p2: { world: { x: 0, y: 0, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
    });
    const seg = segments[n];
    seg.p1.world.y = seg.y1;
    seg.p2.world.y = seg.y2;
  }

  // One stretch of road: ease the curve in, hold it, ease it out again,
  // while the height glides from where it is to startY + dy.
  function addRoad(enter, hold, leave, curve, dy) {
    const startY = lastY();
    const endY = startY + dy * SEG_LEN;
    const total = enter + hold + leave;
    for (let n = 0; n < enter; n++) {
      addSegment(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
    }
    for (let n = 0; n < hold; n++) {
      addSegment(curve, easeInOut(startY, endY, (enter + n) / total));
    }
    for (let n = 0; n < leave; n++) {
      addSegment(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
    }
  }

  const straight = (n) => addRoad(n, n, n, 0, 0);
  const bend = (n, curve, dy = 0) => addRoad(n, n, n, curve, dy);
  const hill = (n, dy) => addRoad(n, n, n, 0, dy);
  const sweep = (n, curve, dy) => addRoad(n, n, n, curve, dy);

  // The lap, corner by corner. Names are for the radio calls in main.js.
  straight(14);            // start/finish straight, grandstand on the left
  bend(16, 2.2);           // Lantern Bend, a gentle right past the stalls
  sweep(18, -3.4, 14);     // climbing left toward the lighthouse
  hill(12, 10);            // crest, the bay opens up below
  bend(14, 4.6);           // Lighthouse Hairpin entry, tightening right
  bend(10, 5.6, -8);       // the hairpin itself, dropping away
  straight(12);            // harbour straight, boats on the right
  sweep(20, -2.6, 6);      // Pinewood S, first half
  sweep(20, 2.8, -4);      // Pinewood S, second half
  bend(16, -4.4);          // Market Corner, hard left between the tents
  hill(14, -12);           // downhill run to the beach
  bend(18, 3.2, 4);        // Umbrella Curve along the sand
  straight(10);            // ferris-wheel straight
  sweep(16, -5.0, 10);     // Cliff Climb, steep left
  bend(12, -3.0, -6);      // over the cliff shoulder
  bend(18, 4.2);           // Festival Gate, right under the banners
  straight(16);            // home straight, lanterns both sides

  // Close the loop: glide the height back to the start line's height so
  // the final segment joins the first without a step.
  const closing = 24;
  const fromY = lastY();
  for (let n = 0; n < closing; n++) {
    addSegment(easeInOut(0, 0, n / closing), easeInOut(fromY, 0, (n + 1) / closing));
  }

  const total = segments.length;

  // Roadside dressing. Lantern posts line the whole circuit (it is a
  // lantern festival, after all); everything else is placed by the rng,
  // denser near the start and the market, sparse on the cliff.
  const kinds = ['pine', 'rock', 'umbrella', 'tent', 'sign', 'stall', 'pine', 'lantern'];
  for (let i = 0; i < total; i++) {
    const seg = segments[i];
    if (i % 6 === 0) {
      seg.sprites.push({ kind: 'lantern', offset: -1.55, scale: 1 });
      seg.sprites.push({ kind: 'lantern', offset: 1.55, scale: 1 });
    }
    if (i < 16) {
      // Grandstand and festival arch around the start line.
      if (i % 4 === 0) seg.sprites.push({ kind: 'stand', offset: -2.6, scale: 1.5 });
      if (i % 4 === 2) seg.sprites.push({ kind: 'stall', offset: 2.3, scale: 1.1 });
      continue;
    }
    const density = i > total * 0.72 && i < total * 0.86 ? 0.35 : 0.8;
    if (rng() < density) {
      const side = rng() < 0.5 ? -1 : 1;
      seg.sprites.push({
        kind: kinds[Math.floor(rng() * kinds.length)],
        offset: side * (1.9 + rng() * 1.7),
        scale: 0.8 + rng() * 0.7,
        hue: rng(),
      });
    }
    if (rng() < 0.3) {
      const side = rng() < 0.5 ? -1 : 1;
      seg.sprites.push({
        kind: kinds[Math.floor(rng() * kinds.length)],
        offset: side * (2.6 + rng() * 2.2),
        scale: 0.9 + rng() * 0.9,
        hue: rng(),
      });
    }
  }

  // Item boxes: a row of three crates across the road, roughly every
  // forty segments, never on the start straight or inside the hairpin.
  for (let i = 42; i < total - 30; i += 53) {
    for (const lane of [-0.58, 0, 0.58]) {
      segments[i].itemBox = segments[i].itemBox || [];
      segments[i].itemBox.push({ x: lane, takenUntil: 0, bob: rng() * Math.PI * 2 });
    }
  }

  // Coin lines: arcs of five that reward taking the racing line through
  // a bend, and short straights of coins on the harbour run.
  for (let i = 26; i < total - 12; i += 61) {
    const seg = segments[i];
    const baseLane = clamp(-seg.curve * 0.13, -0.62, 0.62);
    for (let k = 0; k < 5; k++) {
      const s = segments[(i + k * 2) % total];
      s.coins.push({ x: clamp(baseLane + Math.sin(k / 4 * Math.PI) * 0.22, -0.8, 0.8), taken: false, spin: rng() * Math.PI });
    }
  }

  return { segments, length: total * SEG_LEN, count: total };
}

// Corner names by lap fraction, for the radio ticker and the results.
const CORNERS = [
  [0.0, 'Start/Finish'],
  [0.07, 'Lantern Bend'],
  [0.16, 'Lighthouse Climb'],
  [0.27, 'Lighthouse Hairpin'],
  [0.38, 'Harbour Straight'],
  [0.47, 'Pinewood S'],
  [0.58, 'Market Corner'],
  [0.66, 'Beach Descent'],
  [0.74, 'Umbrella Curve'],
  [0.82, 'Cliff Climb'],
  [0.92, 'Festival Gate'],
];

export function cornerName(fraction) {
  let name = CORNERS[0][1];
  for (const [at, label] of CORNERS) if (fraction >= at) name = label;
  return name;
}

// The minimap outline: a hand-shaped loop (wide harbour side, pinched
// cliff side) sampled into points; a kart's lap fraction walks along it.
export function minimapPoints(n = 140) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const r = 1 + 0.22 * Math.sin(t * 2 + 0.7) + 0.13 * Math.sin(t * 3 - 1.2);
    pts.push({
      x: Math.cos(t) * r * 1.18,
      y: Math.sin(t) * r * 0.78 + 0.16 * Math.sin(t * 2),
    });
  }
  return pts;
}

export function minimapAt(points, fraction) {
  const f = ((fraction % 1) + 1) % 1;
  const idx = f * points.length;
  const a = points[Math.floor(idx) % points.length];
  const b = points[(Math.floor(idx) + 1) % points.length];
  return { x: lerp(a.x, b.x, idx - Math.floor(idx)), y: lerp(a.y, b.y, idx - Math.floor(idx)) };
}

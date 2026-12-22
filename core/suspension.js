/* CINDER 2D multi-body suspension, tire-sidewall and track simulator (Branch 08-03). Standalone: nothing in game/, engine/ or research/ uses it yet.
   Engine and gearbox stay analytical. They supply axle torque and read back driven wheel speed. This file owns everything from the axle to the road:
   chassis pitch and heave, both axles, springs, dampers, rear links, tire sidewalls, wheelie bars, track surface and air.
   It computes no engine power. Pure data in, plain objects out: no DOM, no file reads, no clock, no unseeded randomness, inputs are never mutated.

   Axes      side view, SI. x forward, z up, pitch in radians with nose up positive. x = 0 is the starting beam, where the front tires stage.
   Step      240 Hz fixed, semi-implicit. The stiff wheel / tread-band pair is solved implicitly, ROT_SUB times inside each step.
   Rates     springs, dampers and tire rates are per AXLE (both sides together), measured at the wheel.
   Grip      `gripMult` of a surface is absolute, on the same scale as RaceLab prep (street .86, strip 1.05, prepared 1.24).
   Wind      windMph is positive for a headwind.
   Torque    engine torque crosses the adapter in lb-ft at the crank, like CinderEngine rows. Everything after that is N m.

   All chassis, damper, tire and surface constants are PROPOSED. The catalog carries only grip, launch %, weight and stiffness points; nothing here is
   measured data. Catalog launch_pct is deliberately NOT applied as a grip bonus: those parts act through springs, dampers, links and mass. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CinderSuspension = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
'use strict';

const FT = .3048, IN = .0254, LB = .45359237, LBF = 4.4482216, MPH = .44704, NM = 1.355818, G = 9.80665;
const HZ = 240, DT = 1 / HZ, ROT_SUB = 4, BITE = .06, MAX_TIME = 40, FINISH = 1320, BEAMS = Object.freeze([60, 330, 594, 660, 1000, 1254, 1320]);
const RAD = Math.PI / 180, TAU = 2 * Math.PI;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const round = (x, d = 0) => { const k = 10 ** d; return Math.round(x * k) / k + 0; };
const finite = x => typeof x === 'number' && Number.isFinite(x);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function deepFreeze(o) { if (o && typeof o === 'object') { Object.values(o).forEach(deepFreeze); Object.freeze(o); } return o; }
function number(name, v, fallback, lo = -Infinity, hi = Infinity) {
  if (v == null) return fallback;
  if (!finite(v)) throw new TypeError(name + ' must be a finite number');
  return clamp(v, lo, hi);
}
/** Small deterministic generator. The same seed always gives the same track. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// ---------- track ----------
/* trackTemp and ambient in C, wind and gust in mph, best = track temperature where the surface grips best. */
const TRACK_PRESETS = deepFreeze({
  prepped_strip: { id: 'prepped_strip', name: 'Prepped NHRA Strip', ambient: [20, 27], trackTemp: [32, 42], wind: [-4, 4], gust: [0, 1.5], best: 37, description: 'Full glue launch pad, light seam, rubber groove and a clean top end.' },
  club_strip: { id: 'club_strip', name: 'Test & Tune Club Strip', ambient: [14, 33], trackTemp: [20, 52], wind: [-9, 9], gust: [0, 4], best: 36, description: 'Short prep, a real concrete-to-asphalt lip and patchy rubber.' },
  no_prep: { id: 'no_prep', name: 'No-Prep Surface', ambient: [16, 32], trackTemp: [22, 48], wind: [-8, 8], gust: [0, 4], best: 36, description: 'No glue, concrete joints and dusty marbles.' },
  street: { id: 'street', name: 'Unprepped Street', ambient: [12, 30], trackTemp: [16, 44], wind: [-8, 8], gust: [0, 5], best: 35, description: 'Rough asphalt, tar strips, paint and frost heaves.' },
  dewy_night: { id: 'dewy_night', name: 'Cool Dewy Night Strip', ambient: [12, 16], trackTemp: [14, 18], wind: [-12, 12], gust: [3, 9], best: 36, description: 'Dense cool air, damp patches from mid-track and gusts.' }
});
const COLORS = { prep: '#3b3f46', concrete: '#8c8f92', groove: '#24262b', asphalt: '#4a4d52', dust: '#8a7a5c', tar: '#15161a', paint: '#d8d8d2', heave: '#5a5c60', dew: '#5f7f96' };
const BLEND_FT = 1;                               // half width of the grip blend at a patch edge
const LIP_FADE_FT = 24;                           // the raised slab after a seam falls back to grade over this distance

/** Same preset, seed and opts always return the same track. opts can pin ambientTempC, trackTempC, windMph and gustMph. */
function generateTrack(presetId, seed = 1, opts = {}) {
  if (typeof presetId !== 'string' || !has(TRACK_PRESETS, presetId)) throw new RangeError('Unknown track preset ' + presetId);
  if (!Number.isSafeInteger(seed)) throw new TypeError('seed must be an integer');
  const P = TRACK_PRESETS[presetId], rnd = mulberry32(Math.imul(seed, 0x9E3779B1) ^ Math.imul(Object.keys(TRACK_PRESETS).indexOf(presetId) + 1, 0x85EBCA6B));
  const pick = (a, b) => lerp(a, b, rnd());
  const drawn = [pick(...P.ambient), pick(...P.trackTemp), pick(...P.wind), pick(...P.gust), pick(70, 230), pick(0, TAU)];
  const ambientTempC = round(number('ambientTempC', opts.ambientTempC, drawn[0], -30, 55), 1), trackTempC = round(number('trackTempC', opts.trackTempC, drawn[1], -20, 75), 1);
  const windMph = round(number('windMph', opts.windMph, drawn[2], -40, 40), 1), gustMph = round(number('gustMph', opts.gustMph, drawn[3], 0, 25), 1);
  // Where a surface lands in its grip range depends on track temperature as well as on the draw.
  const warmth = clamp(1 - Math.abs(trackTempC - P.best) / 22, 0, 1);
  const grip = (lo, hi) => lerp(lo, hi, clamp(.65 * rnd() + .35 * warmth, 0, 1));
  let patches = [];
  const features = [];
  const put = (startFt, endFt, kind, label, gripMult, roughness, extra = {}) => {
    const p = { startFt: round(startFt, 1), endFt: round(endFt, 1), kind, label, gripMult: round(gripMult, 4), bumpMm: 0, wavelengthFt: 0, roughness: round(roughness, 3), colorHint: COLORS[kind], ...extra };
    const cut = [];
    for (const q of patches) {
      if (q.endFt <= p.startFt || q.startFt >= p.endFt) { cut.push(q); continue; }
      if (p.startFt - q.startFt > 0) cut.push({ ...q, endFt: p.startFt });
      if (q.endFt - p.endFt > 0) cut.push({ ...q, startFt: p.endFt });
    }
    patches = [...cut, p].sort((a, b) => a.startFt - b.startFt);
  };
  const under = ft => patches.find(p => ft >= p.startFt && ft < p.endFt) || patches[patches.length - 1];
  const seam = (ft, heightMm, label) => features.push({ ft: round(ft, 2), kind: 'seam', label, heightMm: round(heightMm, 2), widthFt: .7, event: heightMm >= 2.5 });
  const joint = (ft, heightMm, label = 'expansion joint') => features.push({ ft: round(ft, 2), kind: 'joint', label, heightMm: round(heightMm, 2), widthFt: .8, event: false });

  if (presetId === 'prepped_strip') {
    const s = pick(60, 90), end = pick(322, 330);
    put(0, s, 'prep', 'VHT launch pad', grip(1.265, 1.30), .12);
    put(s, end, 'prep', 'VHT asphalt', grip(1.24, 1.285), .16);
    put(end, pick(860, 940), 'groove', 'Rubber groove', grip(1.13, 1.18), .2);
    put(patches[2].endFt, FINISH, 'asphalt', 'Clean top end', grip(1.05, 1.10), .22);
    seam(s, pick(.8, 1.8), 'pad seam');
  } else if (presetId === 'club_strip') {
    const s = pick(100, 140);
    put(0, s, 'prep', 'Club launch pad', grip(1.09, 1.17), .22);
    put(s, 150, 'prep', 'Thin prep past the seam', grip(1.02, 1.10), .3);
    put(150, 300, 'asphalt', 'Bare asphalt', grip(.97, 1.04), .34);
    for (let ft = 300, worn = rnd() < .5; ft < 850; worn = !worn) {
      const to = Math.min(850, ft + pick(45, 115)), last = 850 - to < 30 ? 850 : to;
      if (worn) put(ft, last, 'asphalt', 'Worn-off groove', grip(.89, .97), .38); else put(ft, last, 'groove', 'Patchy rubber', grip(1.02, 1.11), .3);
      ft = last;
    }
    put(850, FINISH, 'asphalt', 'Club top end', grip(.95, 1.02), .36);
    seam(s, pick(3, 6), 'concrete-to-asphalt lip');
  } else if (presetId === 'no_prep') {
    const slab = pick(600, 720), edges = [0, pick(150, 260), pick(380, 500), slab];
    for (let i = 0; i < 3; i++) put(edges[i], edges[i + 1], 'concrete', i ? 'Bare concrete slab' : 'Unprepped launch slab', grip(.87, .96), .34);
    put(slab, FINISH, 'asphalt', 'Old asphalt', grip(.86, .94), .42);
    seam(slab, pick(2, 4), 'slab edge');
    for (let ft = pick(30, 55); ft < slab - 5; ft += pick(40, 55)) joint(ft, pick(1.2, 3));
    const n = 5 + Math.floor(rnd() * 4);
    for (let i = 0; i < n; i++) {
      const at = i === 0 ? pick(8, 70) : pick(90, 1230), len = i === 0 ? pick(10, 24) : pick(18, 60);
      put(at, at + len, 'dust', rnd() < .5 ? 'Dusty patch' : 'Marbles', under(at + len / 2).gripMult * pick(.84, .92), .4);
    }
  } else if (presetId === 'street') {
    for (let ft = 0, i = 0; ft < FINISH; i++) {
      const to = ft + pick(110, 230), last = FINISH - to < 60 ? FINISH : to;
      put(ft, last, 'asphalt', i ? 'Crowned asphalt' : 'Street launch spot', grip(.72, .85), pick(.6, .95));
      ft = last;
    }
    const heaves = 5 + Math.floor(rnd() * 3), lane = 1200 / heaves;
    for (let i = 0; i < heaves; i++) {
      const wavelengthFt = pick(3, 6) / FT, waves = 1 + Math.floor(rnd() * 3), at = 24 + lane * i + pick(0, Math.max(1, lane - waves * wavelengthFt - 24));
      put(at, at + waves * wavelengthFt, 'heave', rnd() < .5 ? 'Frost heave' : 'Patched dip', under(at).gripMult * pick(.96, 1), .8, { bumpMm: round((rnd() < .5 ? 1 : -1) * pick(8, 16), 1), wavelengthFt: round(wavelengthFt, 2) });
    }
    const strips = 6 + Math.floor(rnd() * 5);
    for (let i = 0; i < strips; i++) {
      const at = i === 0 ? pick(12, 90) : pick(100, 1290), paint = rnd() < .4;
      if ([0, 6, 12].some(d => under(at + d).kind === 'heave')) continue;     // paint never cuts a dip in half, so the height stays continuous
      put(at, at + (paint ? pick(6, 11) : pick(3.5, 6)), paint ? 'paint' : 'tar', paint ? 'Painted crosswalk' : 'Tar strip', grip(.60, .70), .5);
      if (!paint) joint(at + 1.5, pick(1.5, 3.5), 'tar ridge');
    }
  } else {
    const s = pick(70, 110), end = pick(230, 300);
    put(0, s, 'prep', 'Cold prep pad', grip(1.09, 1.17), .18);
    put(s, end, 'prep', 'Cold prep', grip(1.05, 1.13), .22);
    put(end, 620, 'groove', 'Cold groove', grip(.98, 1.07), .26);
    put(620, FINISH, 'asphalt', 'Cool top end', grip(.92, 1.0), .28);
    seam(s, pick(1, 2.4), 'pad seam');
    const n = 4 + Math.floor(rnd() * 4), lane = 850 / n;
    for (let i = 0; i < n; i++) {
      const at = 430 + lane * i + pick(0, lane * .45), len = pick(20, 70);
      put(at, at + len, 'dew', rnd() < .5 ? 'Damp patch' : 'Condensation', under(at + len / 2).gripMult * pick(.70, .88), .24);
    }
  }
  // Overlays can leave slivers shorter than a grip blend. Give those to a neighbour, but never stretch a heave.
  for (let i = patches.length - 1; i >= 0; i--) {
    const p = patches[i], q = [patches[i - 1], patches[i + 1]].find(n => n && !n.bumpMm);
    if (p.endFt - p.startFt < 2 * BLEND_FT + .5 && !p.bumpMm && q) { if (q.endFt === p.startFt) q.endFt = p.endFt; else q.startFt = p.startFt; patches.splice(i, 1); }
  }
  features.sort((a, b) => a.ft - b.ft);
  // Texture under everything: three waves with seeded length and phase, scaled by the local roughness.
  const waves = [4.4, 8.3, 14.6].map((ft, i) => ({ lengthFt: round(ft * pick(.88, 1.14), 3), phase: round(pick(0, TAU), 4), weight: [.28, .34, .38][i] }));
  const baseGrip = round(patches.reduce((s, p) => s + p.gripMult * (p.endFt - p.startFt), 0) / FINISH, 4);
  return attachSampler({ preset: presetId, name: P.name, seed, lengthFt: FINISH, ambientTempC, trackTempC, windMph, gustMph, gustFt: round(drawn[4], 1), gustPhase: round(drawn[5], 4),
    baseGrip, roughMm: 1.5, waves, features, patches: patches.map((p, i) => ({ id: i, ...p })) });
}
/** Adds sampleAt to plain track data, for example after JSON.parse. sampleAt is not enumerable, so tracks stay plain JSON. */
function attachSampler(track) {
  const { patches, features, waves, roughMm } = track, starts = patches.map(p => p.startFt), at = features.map(f => f.ft), last = patches.length - 1;
  const below = (list, x) => { let lo = 0, hi = list.length; while (lo < hi) { const m = lo + hi >> 1; if (list[m] <= x) lo = m + 1; else hi = m; } return lo; };   // first entry above x
  function sampleAt(feet) {
    const ft = clamp(finite(feet) ? feet : 0, -40, track.lengthFt + 60), i = clamp(below(starts, ft) - 1, 0, last), p = patches[i];
    let gripMult = p.gripMult, roughness = p.roughness, dRough = 0;
    // Half of each blend lies on each side of the edge, so both sides meet at the average.
    const near = ft - p.startFt < BLEND_FT && i > 0 ? i - 1 : p.endFt - ft < BLEND_FT && i < last ? i + 1 : -1;
    if (near >= 0) {
      const q = patches[near], edge = near < i ? p.startFt : p.endFt, left = near < i ? q : p, right = near < i ? p : q, u = (ft - edge + BLEND_FT) / (2 * BLEND_FT), k = smooth(u);
      gripMult = lerp(left.gripMult, right.gripMult, k); roughness = lerp(left.roughness, right.roughness, k);
      dRough = (right.roughness - left.roughness) * 6 * u * (1 - u) / (2 * BLEND_FT);
    }
    let h = 0, dh = 0;                            // mm and mm per ft
    for (const w of waves) { const k = TAU / w.lengthFt, a = k * ft + w.phase; h += w.weight * Math.sin(a); dh += w.weight * k * Math.cos(a); }
    dh = roughMm * (dh * roughness + h * dRough); h *= roughMm * roughness;
    // A heave patch holds whole waves, so its height and slope are zero at both ends.
    if (p.bumpMm && ft >= p.startFt && ft <= p.endFt) {
      const len = p.endFt - p.startFt, k = TAU * Math.max(1, Math.round(len / p.wavelengthFt)) / len, a = k * (ft - p.startFt);
      h += p.bumpMm * .5 * (1 - Math.cos(a)); dh += p.bumpMm * .5 * k * Math.sin(a);
    }
    for (let j = below(at, ft - LIP_FADE_FT - 1); j < features.length && at[j] - 1 <= ft; j++) {
      const f = features[j], d = ft - f.ft, w = f.widthFt / 2;
      if (f.kind === 'joint') { if (Math.abs(d) < w) { h += f.heightMm * .5 * (1 + Math.cos(Math.PI * d / w)); dh -= f.heightMm * .5 * Math.PI / w * Math.sin(Math.PI * d / w); } }
      else if (d > -w && d < w) { const u = (d + w) / (2 * w); h += f.heightMm * smooth(u); dh += f.heightMm * 6 * u * (1 - u) / (2 * w); }
      else if (d >= w && d < LIP_FADE_FT) { const u = (d - w) / (LIP_FADE_FT - w); h += f.heightMm * (1 - smooth(u)); dh -= f.heightMm * 6 * u * (1 - u) / (LIP_FADE_FT - w); }
    }
    return { elevationM: h / 1000, slopeRad: Math.atan(dh / 1000 / FT), gripMult, patch: p, patchIndex: i, roughness };
  }
  return Object.defineProperty(track, 'sampleAt', { value: sampleAt, enumerable: false, configurable: true, writable: true });
}
const windAt = (track, feet) => track.windMph + (track.gustMph || 0) * Math.sin(TAU * feet / (track.gustFt || 100) + (track.gustPhase || 0));

// ---------- parts ----------
/* hz        ride frequency front, rear. Wheel rate follows from the sprung mass on that axle.
   bump, reb damping ratio front, rear. Drag shocks have loose front rebound so the nose can rise.
   droop     front, rear extension travel in m. lower: ride height drop in m. adjustable: damper clicks do something. */
const SUSPENSIONS = deepFreeze({
  stock: { label: 'Stock suspension', hz: [1.35, 1.45], bump: [.22, .22], reb: [.34, .30], droop: [.085, .080], lower: 0, adjustable: false },
  suspension_lowering_springs: { label: 'Lowering springs', hz: [1.6, 1.75], bump: [.22, .24], reb: [.31, .32], droop: [.075, .070], lower: .022, adjustable: false },
  suspension_street_coilovers: { label: 'Street coilovers', hz: [1.7, 1.85], bump: [.27, .29], reb: [.40, .40], droop: [.078, .072], lower: .02, adjustable: true },
  suspension_coilover_street_kit: { label: 'Street coilover kit', hz: [1.65, 1.85], bump: [.28, .32], reb: [.38, .43], droop: [.082, .075], lower: .02, adjustable: true },
  suspension_track_coilovers: { label: 'Track coilovers', hz: [2.1, 2.15], bump: [.34, .38], reb: [.50, .50], droop: [.070, .070], lower: .025, adjustable: true },
  suspension_pro_3_way_coilovers: { label: '3-way coilovers', hz: [1.9, 2.05], bump: [.34, .42], reb: [.42, .52], droop: [.082, .078], lower: .02, adjustable: true },
  suspension_drag_coilover_kit_soft_rear: { label: 'Soft-rear drag coilovers', hz: [1.35, 1.6], bump: [.30, .37], reb: [.20, .43], droop: [.115, .090], lower: .01, adjustable: true },
  suspension_double_adjustable_drag_shocks: { label: 'Double-adjustable drag shocks', hz: [1.35, 1.65], bump: [.32, .40], reb: [.17, .46], droop: [.120, .095], lower: .005, adjustable: true },
  suspension_pro_drag_coilover_kit: { label: 'Pro drag coilovers', hz: [1.2, 1.75], bump: [.34, .42], reb: [.14, .48], droop: [.130, .100], lower: .01, adjustable: true }
});
/* icLengthM     instant center ahead of the rear axle. Its height follows from anti-squat, so a slider can move it.
   hz, zeta      fore-aft wind-up of the axle against its links: stiffness as a frequency, and damping. Soft rubber bushes ring, and that is axle hop.
   twist         share of the grip lost when driveshaft torque loads one rear tire more than the other. */
const LINKS = deepFreeze({
  stock: { label: 'Stock links', antiSquatPct: 45, icLengthM: 1.6, hz: 13, zeta: .09, twist: .36, bars: [.46, .40], adjustable: false },
  traction_bars: { label: 'Traction bars', antiSquatPct: 68, icLengthM: 1.3, hz: 17, zeta: .20, twist: .31, bars: [.55, .40], adjustable: false },
  ladder_bars: { label: 'Ladder bars', antiSquatPct: 95, icLengthM: .81, hz: 22, zeta: .30, twist: .20, bars: null, adjustable: true },
  '4_link': { label: '4-link', antiSquatPct: 102, icLengthM: 1.27, hz: 25, zeta: .36, twist: .155, bars: [.52, .44], adjustable: true },
  pro_4_link: { label: 'Pro 4-link', antiSquatPct: 108, icLengthM: 1.40, hz: 28, zeta: .42, twist: .11, bars: [.56, .47], adjustable: true }
});
const LINK_OF = Object.freeze({ chassis_traction_bars: 'traction_bars', chassis_ladder_bars: 'ladder_bars', chassis_4_link_conversion: '4_link', chassis_pro_4_link: 'pro_4_link' });
/* psi       cold default and best pressure. lossHigh and lossLow: grip lost at 36 and at 10 psi.
   radial    vertical rate per tire, N/m: base + slope x psi.   torsion: sidewall wind-up rate per tire, N m/rad: base + slope x psi.
   peak      slip ratio at peak grip.   slide: grip left when the tire is fully spinning.   fade: more grip lost per m/s of sliding speed.   band: tread inertia per axle, kg m2.
   warm      temperature range with full grip, C. */
const TIRES = deepFreeze({
  street: { label: 'Street tire', psi: 32, best: 30, lossHigh: .02, lossLow: .14, radial: [70e3, 5500], torsion: [22e3, 900], zeta: .10, peak: .11, slide: .80, fade: .012, band: 1.0, warm: [42, 90], temp: 55, wrap: 0 },
  performance: { label: 'Summer performance tire', psi: 30, best: 28, lossHigh: .04, lossLow: .13, radial: [75e3, 5500], torsion: [24e3, 950], zeta: .10, peak: .10, slide: .79, fade: .012, band: 1.05, warm: [52, 100], temp: 68, wrap: 0 },
  radial: { label: 'Drag radial', psi: 18, best: 17, lossHigh: .17, lossLow: .06, radial: [45e3, 6000], torsion: [9e3, 640], zeta: .11, peak: .125, slide: .72, fade: .023, band: 1.2, warm: [62, 105], temp: 82, wrap: .015 },
  street_slick: { label: 'DOT street slick', psi: 17, best: 16, lossHigh: .20, lossLow: .06, radial: [42e3, 6200], torsion: [6e3, 780], zeta: .14, peak: .16, slide: .79, fade: .014, band: 1.4, warm: [62, 108], temp: 84, wrap: .025 },
  drag_slick: { label: 'Drag slick', psi: 14, best: 14, lossHigh: .26, lossLow: .05, radial: [35e3, 6500], torsion: [4e3, 860], zeta: .17, peak: .19, slide: .83, fade: .011, band: 1.7, warm: [68, 110], temp: 90, wrap: .035 },
  pro_mod_slick: { label: 'Pro Mod slick', psi: 11, best: 11, lossHigh: .32, lossLow: .01, radial: [42e3, 7200], torsion: [5e3, 1150], zeta: .18, peak: .21, slide: .81, fade: .012, band: 2.4, warm: [72, 115], temp: 95, wrap: .04 }
});
// grip repeats catalog grip_mult for builds that pass bare part ids. The tests compare it with parts_database.json.
const TIRE_OF = deepFreeze({
  tires_max_performance_summer_275: { kind: 'performance', grip: 1.232, roll: 1.1 }, tires_drag_radial_275: { kind: 'radial', grip: 1.68, roll: 1.5 }, tires_street_slick_dot_275: { kind: 'street_slick', grip: 1.624, roll: 1.4 },
  tires_full_drag_slick_rear_315: { kind: 'drag_slick', grip: 2.196, roll: 1.9 }, tires_pro_mod_slick_345: { kind: 'pro_mod_slick', grip: 2.56, roll: 2.4 }
});
// bias moves static weight, as a change of the front share. stiffness repeats the catalog's chassis_stiffness points (also compared by the tests).
const BODY_PARTS = deepFreeze({
  chassis_battery_relocation: { bias: -.010 }, chassis_chromoly_back_half: { bias: -.012, stiffness: 10, unsprungRearKg: -6 }, wheels_drag_skinny_fronts_front: { bias: -.008, unsprungFrontKg: -18 },
  weight_reduction_carbon_fiber_hood: { bias: -.005 }, chassis_fiberglass_cowl_hood: { bias: -.0035 }, chassis_carbon_trunk: { bias: .0045 }, chassis_subframe_connectors: { stiffness: 4 }, chassis_half_cage: { stiffness: 4 },
  weight_reduction_full_roll_cage: { stiffness: 8, cg: .004 }, chassis_10_point_chromoly_cage: { stiffness: 12, cg: .003 }, chassis_ladder_bars: { stiffness: 1, unsprungRearKg: 4 },
  chassis_4_link_conversion: { stiffness: 2, unsprungRearKg: 3 }, chassis_pro_4_link: { stiffness: 3, unsprungRearKg: 2 }
});
// Share of tire grip the axle can use before the free wheel starts to spin.
const DIFFS = Object.freeze({ stock: .97, drivetrain_clutch_type_lsd: .985, drivetrain_electronic_awd_torque_splitter_upgrade: .99, drivetrain_billet_9in_drag_rear_end: 1 });
// Torsional stiffness of the shafts at one axle, N m/rad. Independent suspension uses long, thin half-shafts. A live axle has short, thick ones.
const SHAFT = { independent: [22e3, .03], live: [42e3, .07] }, SHAFT_PARTS = Object.freeze({ drivetrain_chromoly_axle_set: 1.4, drivetrain_billet_axle_set: 2 });
const WHEELIE_BARS = 'suspension_wheelie_bars', FACTORY_GRIP = [1, 1, 1.03, 1.07, 1.12];
const FRONT_SHARE = { RWD: .53, 'RWD-Mid': .42, 'RWD-Rear': .39, FWD: .62, AWD: .56, 'AWD-Mid': .43, 'AWD-Rear': .39 }, CG_HEIGHT = { Sedan: .535, Coupe: .515, Wagon: .555, Hatchback: .535, Roadster: .48 };
/** Setup sliders. Clicks run from 1 (soft) to 10 (stiff); 5 is as delivered. */
const TUNE_LIMITS = deepFreeze({
  tirePsi: { min: 10, max: 36, step: .5, unit: 'psi' }, frontReboundClicks: { min: 1, max: 10, step: 1, unit: 'clicks', stock: 5 }, rearBumpClicks: { min: 1, max: 10, step: 1, unit: 'clicks', stock: 5 },
  rearReboundClicks: { min: 1, max: 10, step: 1, unit: 'clicks', stock: 5 }, antiSquatPct: { min: 65, max: 150, step: 1, unit: '%' }, wheelieBarHeightIn: { min: 2.5, max: 8, step: .25, unit: 'in', stock: 4 }, tireTempC: { min: 25, max: 130, step: 1, unit: 'C' }
});
const click = n => Math.exp((n - 5) * .24);       // 1 is about .38x, 10 about 3.3x

/** Tire temperature factor: full grip inside the warm range, less when cold, less again when greasy. */
function tireTempFactor(kind, tempC) {
  const [lo, hi] = TIRES[kind].warm;
  return tempC < lo ? 1 - .15 * clamp((lo - tempC) / 50, 0, 1) : tempC > hi ? 1 - .20 * clamp((tempC - hi) / 45, 0, 1) : 1;
}
/** Pressure factor: too low folds the shoulders, too high crowns the tread and shrinks the contact patch. */
function tirePressureFactor(kind, psi) {
  const t = TIRES[kind], d = psi > t.best ? (psi - t.best) / (36 - t.best) : (t.best - psi) / Math.max(1, t.best - 10);
  return psi > t.best ? 1 - t.lossHigh * d ** 1.25 : 1 - t.lossLow * d ** 1.6;
}
function tireSetup(kind, psi, unsprungKg, side = 1) {
  const t = TIRES[kind], k = 2 * (t.radial[0] + t.radial[1] * psi), kw = 2 * (t.torsion[0] + t.torsion[1] * psi) * side;
  return { kTire: k, cTire: 2 * .07 * Math.sqrt(k * unsprungKg), kWrinkle: kw, cWrinkle: 2 * t.zeta * Math.sqrt(kw * t.band), slipPeak: t.peak, slide: t.slide, fade: t.fade, bandInertia: t.band, wrapGain: t.wrap };
}

/** chassisInfo is a RaceLab.setup() result, a drivetrain from fromRaceLab, a car_database row, or
    { massKg, drive, drivetrain, body, wheelRadiusM, wheelMassKg, grip, rollCoef, wheelbaseM, frontShare, cgHeightM, factory_tier }.
    parts is a list of catalog parts, or of bare part ids. A mass from RaceLab already includes the parts; a car row gets their weight added here. */
function buildRig(chassisInfo, parts = [], tuneOpts = {}) {
  if (!chassisInfo || typeof chassisInfo !== 'object') throw new TypeError('buildRig needs chassis information');
  if (!Array.isArray(parts)) throw new TypeError('parts must be a list');
  const s = chassisInfo.chassisInfo || chassisInfo.setup || chassisInfo, car = s.car && typeof s.car === 'object' ? s.car : s, ask = tuneOpts || {};
  const list = parts.filter(Boolean).map(p => typeof p === 'string' ? { id: p } : p), fitted = id => list.some(p => p.id === id), stat = (p, k) => p && p.stats ? p.stats[k] : undefined;
  const layout = has(FRONT_SHARE, car.drivetrain) ? car.drivetrain : has(FRONT_SHARE, s.drivetrain) ? s.drivetrain : has(FRONT_SHARE, s.drive) ? s.drive : 'RWD', drive = layout.split('-')[0];
  const curb = number('curb_weight_lb', car.curb_weight_lb, null, 1), given = number('mass', s.mass ?? s.massKg, null);
  if (given == null && curb == null) throw new TypeError('buildRig needs massKg or curb_weight_lb');
  const mass = given != null ? given : (curb + list.reduce((a, p) => a + (p.weight_lb || 0), 0)) * LB;
  if (!(mass > 300 && mass < 6000)) throw new RangeError('Car mass is out of range');
  const radius = number('wheelRadiusM', s.radius ?? s.wheelRadiusM, .33, .2, .5), wheelMass = number('wheelMassKg', s.wheelMass ?? s.wheelMassKg, .04 * mass, 8, 200);

  // springs, links, tires
  const susp = list.find(p => has(SUSPENSIONS, p.id)), S = SUSPENSIONS[susp ? susp.id : 'stock'];
  const link = list.find(p => has(LINK_OF, p.id)), linkType = drive === 'RWD' && link ? LINK_OF[link.id] : link && link.id === 'chassis_traction_bars' ? 'traction_bars' : 'stock', K = LINKS[linkType];
  const tire = list.find(p => has(TIRE_OF, p.id)) || list.find(p => p.subcategory === 'tire'), row = tire && TIRE_OF[tire.id];
  const grip = number('grip', stat(tire, 'grip_mult') ?? row?.grip ?? s.grip, FACTORY_GRIP[car.factory_tier || 0], .3, 4);
  const tireKind = row ? row.kind : tire ? (grip > 2.4 ? 'pro_mod_slick' : grip > 1.9 ? 'drag_slick' : grip > 1.5 ? 'radial' : 'performance') : 'street', T = TIRES[tireKind];
  const roll = number('rollCoef', s.roll ?? s.rollCoef, .015 * (stat(tire, 'rolling_resistance') || row?.roll || 1), 0, .2);

  // setup sliders: a slider without the hardware is ignored and listed in `locked`
  const hasWheelieBars = drive === 'RWD' && (fitted(WHEELIE_BARS) || s.hasWheelieBars === true);
  const adjustable = { tirePsi: true, tireTempC: true, frontReboundClicks: S.adjustable, rearBumpClicks: S.adjustable, rearReboundClicks: S.adjustable, antiSquatPct: K.adjustable, wheelieBarHeightIn: hasWheelieBars };
  const stock = { tirePsi: T.psi, tireTempC: T.temp, frontReboundClicks: 5, rearBumpClicks: 5, rearReboundClicks: 5, antiSquatPct: K.antiSquatPct, wheelieBarHeightIn: 4 }, tune = {}, locked = [];
  for (const k of Object.keys(TUNE_LIMITS)) {
    const v = number(k, ask[k], null, TUNE_LIMITS[k].min, TUNE_LIMITS[k].max);
    if (v != null && !adjustable[k]) locked.push(k);
    tune[k] = v != null && adjustable[k] ? v : stock[k];
  }

  // masses and geometry
  const extra = k => list.reduce((a, p) => a + (BODY_PARTS[p.id]?.[k] || 0), 0);
  const L = number('wheelbaseM', s.wheelbaseM ?? car.wheelbaseM, clamp(2.60 + (mass - 1250) * .00042, 2.60, 2.90), 1.8, 4);
  const rotary = /Rotary/.test(car.engine_layout || '') && layout === 'RWD';
  const frontShare = clamp(number('frontShare', s.frontShare, (rotary ? .505 : FRONT_SHARE[layout])) + extra('bias'), .3, .7);
  const cgH = clamp(number('cgHeightM', s.cgHeightM, CG_HEIGHT[car.body] || .52) - S.lower * .8 + extra('cg'), .35, .8);
  const wheelLb = list.filter(p => p.subcategory === 'wheel' && p.id !== 'wheels_drag_skinny_fronts_front').reduce((a, p) => a + (p.weight_lb || 0), 0) * LB / 2;
  const mFront = clamp(.045 * mass + extra('unsprungFrontKg') + wheelLb, 32, 120), mRear = clamp((drive === 'RWD' ? .054 : .042) * mass + extra('unsprungRearKg') + wheelLb, 34, 140), mSprung = mass - mFront - mRear;
  const cgToRear = (mass * frontShare * L - mFront * L) / mSprung, cgToFront = L - cgToRear, cgSprung = (mass * cgH - (mFront + mRear) * radius) / mSprung;
  const inertiaPitch = .80 * mSprung * cgToFront * cgToRear + .05 * mSprung;
  const loadF = mSprung * cgToRear / L, loadR = mSprung * cgToFront / L, wF = TAU * S.hz[0], wR = TAU * S.hz[1], kFront = loadF * wF * wF, kRear = loadR * wR * wR;
  const chassisStiffness = list.reduce((a, p) => a + (stat(p, 'chassis_stiffness') ?? BODY_PARTS[p.id]?.stiffness ?? 0), 0);
  const flex = 1 - .62 * chassisStiffness / (chassisStiffness + 9);                 // 1 is a bare unibody, about .5 a full cage

  // Wind-up also works the rear shocks, so soft valving lets the axle ring.
  const linkZeta = K.zeta * clamp(.4 + .6 * Math.sqrt(click(tune.rearBumpClicks) * click(tune.rearReboundClicks)), .5, 1.4), axleLink = (m, hz, zeta) => ({ m, k: m * (TAU * hz) ** 2, c: 2 * zeta * m * TAU * hz });
  const antiSquatPct = tune.antiSquatPct, icLengthM = K.icLengthM, icHeightM = antiSquatPct / 100 * cgH / L * icLengthM;
  const drivenPsi = tune.tirePsi, rearDriven = drive !== 'FWD', frontDriven = drive !== 'RWD', skinny = fitted('wheels_drag_skinny_fronts_front');
  const rear = rearDriven ? tireSetup(tireKind, drivenPsi, mRear) : tireSetup('street', 32, mRear), front = frontDriven ? tireSetup(tireKind, drivenPsi, mFront) : tireSetup('street', 32, mFront);
  if (skinny && !frontDriven) front.kTire *= .72;
  const diff = list.find(p => has(DIFFS, p.id)), diffShare = DIFFS[diff ? diff.id : 'stock'];
  const axles = list.find(p => has(SHAFT_PARTS, p.id)), shaftOf = SHAFT[K.adjustable ? 'live' : 'independent'], shaftK = shaftOf[0] * (axles ? SHAFT_PARTS[axles.id] : 1), shaft = { k: shaftK, c: 2 * shaftOf[1] * Math.sqrt(shaftK * wheelMass / 2) * radius };
  const splitter = fitted('drivetrain_electronic_awd_torque_splitter_upgrade'), frontTorqueShare = drive === 'FWD' ? 1 : drive === 'RWD' ? 0 : layout === 'AWD' ? (splitter ? .36 : .42) : .30;
  const axleWheelInertia = wheelMass / 2 * radius * radius, pressure = tirePressureFactor(tireKind, drivenPsi);
  const under = Math.max(0, T.best - drivenPsi) / Math.max(1, T.best - 10);

  // Link ends, relative to the sprung CG in the body frame and to the hub in the axle frame.
  const hubZ = radius - cgSprung, ic = [-cgToRear + icLengthM, icHeightM - cgSprung], axleLower = [0, -.085], axleUpper = [-.02, .135];
  const towardIC = (o, len) => { const a = [-cgToRear + o[0], hubZ + o[1]], d = Math.hypot(ic[0] - a[0], ic[1] - a[1]), t = Math.min(1, len / d); return [a[0] + (ic[0] - a[0]) * t, a[1] + (ic[1] - a[1]) * t]; };
  const barLengthM = 1.42, barHeightM = tune.wheelieBarHeightIn * IN;
  const points = {
    lowerBar: { axle: axleLower, chassis: K.bars ? towardIC(axleLower, K.bars[0]) : ic.slice() }, upperBar: { axle: axleUpper, chassis: K.bars ? towardIC(axleUpper, K.bars[1]) : ic.slice() },
    coilRear: { axle: [-.07, -.03], chassis: [-cgToRear - .02, hubZ + .47] }, coilFront: { axle: [0, -.02], chassis: [cgToFront - .03, hubZ + .52] },
    instantCenter: ic, wheelieBar: { chassis: [-cgToRear - .08, hubZ - .02], tip: [-cgToRear - barLengthM, barHeightM - cgSprung] }, bumper: [-cgToRear - .95, .27 - cgSprung]
  };
  return {
    layout, drive, massKg: mass, wheelbaseM: L, frontShare, cgH, cgSprung, cgToFront, cgToRear, mSprung, mFront, mRear, inertiaPitch, radiusM: radius, axleWheelInertia, trackWidthM: 1.55, cdA: .65,
    suspension: susp ? susp.id : 'stock', suspensionLabel: S.label, kFront, kRear, cFrontBump: 2 * S.bump[0] * loadF * wF, cFrontRebound: 2 * S.reb[0] * loadF * wF * click(tune.frontReboundClicks),
    cRearBump: 2 * S.bump[1] * loadR * wR * click(tune.rearBumpClicks), cRearRebound: 2 * S.reb[1] * loadR * wR * click(tune.rearReboundClicks),
    bumpFrontM: .075 - S.lower * .5, bumpRearM: .085 - S.lower * .5, droopFrontM: S.droop[0], droopRearM: S.droop[1], stopRate: 4.5e5,
    linkType, linkLabel: K.label, icLengthM, icHeightM, antiSquatPct, antiSquatRatio: icHeightM / icLengthM, shaft, rearLink: axleLink(mRear, K.hz, linkZeta), frontLink: axleLink(mFront, 17, .20), linkHz: K.hz, linkZeta, twistLoss: K.twist * flex * (drive === 'RWD' ? 1 : .4), camberLoss: K.adjustable ? 0 : 1, antiLiftRatio: .05 * cgH / L,
    tireKind, tireLabel: T.label, tireGrip: grip, tirePsi: drivenPsi, tireTempC: tune.tireTempC, pressureFactor: pressure, tempFactor: tireTempFactor(tireKind, tune.tireTempC), muPeak: grip * pressure * tireTempFactor(tireKind, tune.tireTempC),
    kTire: rear.kTire, cTire: rear.cTire, kWrinkle: rear.kWrinkle, cWrinkle: rear.cWrinkle, frontTire: front, rearTire: rear, rollCoef: roll * (1 + .35 * under), diffShare, frontTorqueShare, centerCoupling: drive === 'AWD' ? (splitter ? 520 : 260) : 0,
    chassisStiffness, chassisFlex: flex, hasWheelieBars, barLengthM, barHeightM, barStiffness: 4e5, barDamping: 7000, points, tune, adjustable, locked
  };
}

// ---------- drivetrain ----------
/** Couples a real CINDER build. RaceLab and ImpactLab are the instances from research/08-racing/load.cjs (R and M).
    Returns the drivetrain for simulatePass plus chassisInfo and parts for buildRig. raceOpts: { tune, launchRpm, shiftAt, stageSec }.
    parts is the engine's own list, so it leaves out parts the shared fitment rules call unused, such as coilovers no better than the factory's.
    Wastegate overshoot loads and part limits stay RaceLab diagnostics and are not repeated here. */
function fromRaceLab(RaceLab, ImpactLab, buildConfig, raceOpts = {}) {
  if (typeof RaceLab?.setup !== 'function' || !ImpactLab?.E) throw new TypeError('fromRaceLab needs a RaceLab instance and its ImpactLab instance');
  const setup = RaceLab.setup(buildConfig, raceOpts.tune ? { tune: raceOpts.tune } : {}), { x, appliedTune: t = {} } = setup, E = ImpactLab.E;
  const g = t.boostMap ? { ...x.g, tune: { ...x.g.tune, boostMap: t.boostMap } } : x.g;
  const stageSec = number('stageSec', raceOpts.stageSec, 0, 0, 8);
  return {
    setup, chassisInfo: setup, parts: g.parts, maxLoad: x.load, transbrake: !!t.transbrake, tractionControl: t.tractionControl || 0, launchRpm: raceOpts.launchRpm ?? raceOpts.launch, shiftAt: raceOpts.shiftAt,
    initialState(launchRpm) {
      let s = E.initialState(g);
      // Same turbo pre-stage as RaceLab anti-lag. stageSec instead holds the engine on the two-step at part load.
      if (t.antiLag) s.energy = Math.max(s.energy, .55 * clamp(g.tune.boost * g.tune.boostMap[0] / 100 / (g.turbo?.stats.boost_psi_max ?? g.e.boostMax), 0, 1));
      for (let i = 0; i < Math.round(stageSec / .02); i++) s = E.step(g, s, { rpm: launchRpm, dt: .02, gear: 1, load: x.load * .72, nitrous: false }).state;
      return s;
    },
    stepEngine(rpm, gear, load, dt, state, nitrous = !!g.tune.nitrous_on) {
      const next = E.step(g, state, { rpm, dt, gear, load, nitrous: load > 0 && nitrous }), row = next.row, d = ImpactLab.delivery(row, x.hold, x.efficiency);
      if (load === 0 && t.flatShift && g.m === 'turbo') next.state.energy += .75 * (state.energy - next.state.energy);
      return { tq: d.tq, crankHp: row.hp, crankTq: row.tq, psi: row.psi, state: next.state };
    }
  };
}
const copyState = s => s && typeof s === 'object' ? JSON.parse(JSON.stringify(s)) : s;
/** Accepts { setup, stepEngine, initialState } or a plain torque function:
    { gears, final, shiftTime, redline, shiftAt, launchRpm, efficiency, drive, massKg, wheelRadiusM, crankI, torqueAt(rpm, gear, load) }. load is 0..100 and torque is crank lb-ft. */
function readDrivetrain(d, opts, initialize = true) {
  if (!d || typeof d !== 'object') throw new TypeError('simulatePass needs a drivetrain');
  const s = d.setup || d, x = s.x || {}, torqueAt = d.torqueAt;
  if (typeof d.stepEngine !== 'function' && typeof torqueAt !== 'function') throw new TypeError('A drivetrain needs stepEngine or torqueAt');
  const gears = s.gears, final = s.final;
  if (!Array.isArray(gears) || !gears.length || !gears.every(r => finite(r) && r > 0) || !(finite(final) && final > 0)) throw new TypeError('A drivetrain needs gears and a final drive');
  const redline = number('redline', d.redline ?? x.rpm, 6500, 1500, 20000), idle = number('idleRpm', d.idleRpm ?? x.g?.e?.start, 1000, 0, redline - 500);
  const auto = s.transType && s.transType !== 'manual';
  const launch = number('launchRpm', opts.launchRpm ?? opts.launch ?? d.launchRpm ?? s.autoLaunch, redline * .5, idle, s.maxLaunch ?? redline - 200);
  return {
    gears, final, redline, idle, launch: finite(s.minLaunch) ? Math.max(s.minLaunch, launch) : launch, shiftTime: number('shiftTime', d.shiftTime ?? s.shift, .25, .02, 2), shiftAt: number('shiftAt', opts.shiftAt ?? d.shiftAt ?? s.autoShift, redline - 150, redline * .5, redline - 25),
    efficiency: number('efficiency', d.efficiency ?? x.efficiency, .87, .1, 1), crankI: number('crankI', s.crankI, .15, .01, 2), maxLoad: number('maxLoad', d.maxLoad ?? x.load, 100, 0, 100), tractionControl: number('tractionControl', d.tractionControl, 0, 0, 100),
    ramp: number('launchRampSec', opts.launchRampSec ?? d.launchRampSec, d.transbrake ? .05 : auto ? .14 : .10, .004, 2),
    step: d.stepEngine ? d.stepEngine.bind(d) : (rpm, gear, load, dt, state, nitrous) =>
      nitrous === undefined ? torqueAt(rpm, gear, load) : torqueAt(rpm, gear, load, nitrous),
    state: !initialize ? null : typeof d.initialState === 'function' ? d.initialState(launch) : copyState(d.initialState)
  };
}

// ---------- tire ----------
/** Grip curve over slip: 1 at the peak, falling to `slide` when spinning and a little further with sliding speed. den turns slip into m/s. Returns [value, slope]. */
function slipCurve(slip, tire, den) {
  const C = 2 - 2 / Math.PI * Math.asin(tire.slide), B = Math.tan(Math.PI / (2 * C)) / tire.slipPeak, u = B * slip, a = C * Math.atan(u);
  const fade = 1 / (1 + tire.fade * den * Math.max(0, Math.abs(slip) - tire.slipPeak));
  return [Math.sin(a) * fade, Math.cos(a) * C * B / (1 + u * u) * fade];
}
/** One implicit step for one driven axle. Chain from the gearbox out: driveline speed d, shaft twist wind, rim speed w, sidewall twist phi, tread speed b.
    u is link wind-up: the axle creeping forward against its links and bushes, which moves the contact patch. Past the grip peak less slip means more
    grip, so soft shafts and links feed on it and the tire sticks and slips at their own frequency. That is wheel hop.
    Returns [road force on the tire, thrust the links pass to the body]. */
const SOFT = .25;                                 // share of a shaft or link spring solved implicitly: enough to stay stable without damping hop away
function spinAxle(axle, tire, link, shaft, h, torque, driveInertia, rimInertia, grip, v, radius) {
  const den = Math.max(Math.abs(v), 2.6), slip = (axle.b * radius - v - axle.uVel) / den, [f, df] = slipCurve(slip, tire, den), F0 = grip * f, dF = Math.max(0, grip * df * radius / den);
  const stiff = tire.kWrinkle * (1 + Math.min(8, (axle.phi / .33) ** 4)), Q = stiff * h + tire.cWrinkle, twist = stiff * axle.phi;
  // Eliminate the wind-up speed first, then solve rim and tread together.
  const D = link.m / h + SOFT * link.k * h + link.c + dF / radius, A = (link.m / h * axle.uVel + F0 - dF * axle.b + dF / radius * axle.uVel - link.k * axle.u) / D;
  const Fc = F0 - dF * axle.b + dF / radius * (axle.uVel - A), Fb = dF * (1 - dF / D / radius);
  const Qs = SOFT * shaft.k * h + shaft.c, shaftTorque = shaft.k * axle.wind, Ad = driveInertia / h + Qs, rd = driveInertia / h * axle.d + torque - shaftTorque;
  const a11 = rimInertia / h + Q + Qs - Qs * Qs / Ad, a22 = tire.bandInertia / h + Q + radius * Fb, r1 = rimInertia / h * axle.w + shaftTorque - twist + Qs * rd / Ad, r2 = tire.bandInertia / h * axle.b + twist - radius * Fc, det = a11 * a22 - Q * Q;
  const w = Math.max(0, (r1 * a22 + r2 * Q) / det), b = Math.max(-2, (r2 * a11 + r1 * Q) / det);
  const d = Math.max(0, (rd + Qs * w) / Ad); axle.wind = clamp(axle.wind + h * (d - w), -1, 1.5); axle.d = d;
  axle.uVel = clamp(A + dF / D * b, -6, 6); axle.u = clamp(axle.u + h * axle.uVel, -.12, .12);
  axle.phi = clamp(axle.phi + h * (w - b), -.6, .6); axle.phiVel = w - b; axle.w = w; axle.b = b; axle.slip = slip;
  return [clamp(Fc + Fb * b, -grip, grip), link.k * axle.u + link.c * axle.uVel];
}

// ---------- frame geometry ----------
/** World position of a body point given as [forward, up] from the sprung CG. */
const bodyPoint = (c, p) => { const k = Math.cos(c.pitch), s = Math.sin(c.pitch); return [c.x + p[0] * k - p[1] * s, c.z + p[0] * s + p[1] * k]; };
/** The hub height is a solver state. Bar lengths are fixed, so they decide hub fore-aft position and housing angle. */
function solveAxle(rig, c, hubX, hubZ) {
  const P = rig.points, S = [P.lowerBar, P.upperBar], C = S.map(b => bodyPoint(c, b.chassis)), base = [-rig.cgToRear, rig.radiusM - rig.cgSprung];
  const len2 = S.map(b => (base[0] + b.axle[0] - b.chassis[0]) ** 2 + (base[1] + b.axle[1] - b.chassis[1]) ** 2);
  let x = hubX, a = c.pitch;
  const at = (o, x, a) => [x + o[0] * Math.cos(a) - o[1] * Math.sin(a), hubZ + o[0] * Math.sin(a) + o[1] * Math.cos(a)];
  for (let i = 0; i < 6; i++) {
    const J = [], r = [];
    for (let j = 0; j < 2; j++) {
      const A = at(S[j].axle, x, a), dx = A[0] - C[j][0], dz = A[1] - C[j][1];
      r.push(dx * dx + dz * dz - len2[j]); J.push([2 * dx, 2 * (dx * -(A[1] - hubZ) + dz * (A[0] - x))]);
    }
    const det = J[0][0] * J[1][1] - J[0][1] * J[1][0];
    if (Math.abs(det) < 1e-9) break;
    x -= clamp((r[0] * J[1][1] - r[1] * J[0][1]) / det, -.05, .05); a -= clamp((J[0][0] * r[1] - J[1][0] * r[0]) / det, -.2, .2);
  }
  return { x, z: hubZ, angle: a, lower: [at(S[0].axle, x, a), C[0]], upper: [at(S[1].axle, x, a), C[1]] };
}

// ---------- pass ----------
/** One quarter mile. opts: { launchRpm, shiftAt, launchRampSec, driver, tireTempC, launchCaptureSec, captureHz (120, 80 or 60), traceHz (48) }.
    dt: 1/480 is accepted for convergence checks only. Same inputs always give the same result. */
function simulatePass(drivetrain, rig, track, opts = {}) {
  return drivePass(drivetrain, rig, track, opts, false);
}

/** Starts staged unless startPhase is 'burnout'. Call step(seconds, { throttle: 0..1, clutch, brake, nitrous }).
    Tap mode launches with shiftUp(), clutch mode on release. Shift buttons take an optional clutch-down boolean.
    Live nitrous requests reach stepEngine as argument six or torqueAt as argument four. The engine owns delivery.
    stageBoostEnergy (0..1) targets engine state.energy on the two-step. Raw time starts at release, strip time after one foot. */
function createInteractiveSession(drivetrain, rig, track, opts = {}) {
  return drivePass(drivetrain, rig, track, { ...opts, tireTempC: opts.tireTempC ?? 30, dt: DT }, true);
}

function drivePass(drivetrain, rig, track, opts, interactive) {
  if (!rig || !finite(rig.mSprung)) throw new TypeError('simulatePass needs a rig from buildRig');
  if (!track || !Array.isArray(track.patches)) throw new TypeError('simulatePass needs a track from generateTrack');
  const road = typeof track.sampleAt === 'function' ? track : attachSampler({ ...track }), D = readDrivetrain(drivetrain, opts);
  const dt = opts.dt === 1 / 480 ? opts.dt : DT, perStep = Math.round(1 / dt), h = dt / ROT_SUB, r = rig, R = r.radiusM, L = r.wheelbaseM, M = r.massKg, ms = r.mSprung;
  const captureSec = number('launchCaptureSec', opts.launchCaptureSec, 1.6, 0, MAX_TIME), frameEvery = Math.max(1, Math.round(perStep / clamp(number('captureHz', opts.captureHz, 120), 20, 240))), traceEvery = Math.max(1, Math.round(perStep / clamp(number('traceHz', opts.traceHz, 48), 5, 240)));

  // static loads, then the unloaded tire radius that gives the rolling radius RaceLab uses
  const N0f = (ms * r.cgToRear / L + r.mFront) * G, N0r = (ms * r.cgToFront / L + r.mRear) * G, defF0 = N0f / r.frontTire.kTire, defR0 = N0r / r.rearTire.kTire, freeF = R + defF0, freeR = R + defR0;
  const springF0 = N0f - r.mFront * G, springR0 = N0r - r.mRear * G, rho = 1.2 * 293.15 / (273.15 + track.ambientTempC), rearDriven = r.frontTorqueShare < 1, frontDriven = r.frontTorqueShare > 0, rearMain = rearDriven;
  const body = { x: -r.cgToFront, z: r.cgSprung, pitch: 0 }, vel = { x: 0, z: 0, q: 0 };
  const F = { z: R, v: 0, N: N0f, comp: 0, w: 0, b: 0, phi: 0, phiVel: 0, slip: 0, show: 0, angle: 0, defl: 0, ground: 0, u: 0, uVel: 0, d: 0, wind: 0, bite: N0f }, B = { ...F, N: N0r, bite: N0r };
  let barForce = 0, tireTemp = number('tireTempC', opts.tireTempC, r.tireTempC, 20, 160), lastHeave = -1;

  const events = [], rawTimes = {}, shifts = [], launchFrames = [], trace = [];
  // The driver aims for the thrust a good example of this tire should hold, from the weight they feel on it and the surface they see, both a
  // moment late. Wrong pressure, a cold tire, hop or a dusty patch is a surprise: the tire spins, they ease off, remember where it let go and creep up on that point again.
  // opts.driver false holds full throttle.
  const driver = !interactive && opts.driver !== false, target = 1.3 * (rearMain ? r.rearTire : r.frontTire).slipPeak;
  let pedal = 1, trust = .95, limit = .95, loose = false, felt = 0, seen = road.sampleAt(rearMain ? -L / FT : 0).gripMult, weight = rearDriven ? N0r + (frontDriven ? N0f : 0) : N0f;
  let state = D.state, gear = 0, shiftEnd = 0, shiftFrom = 0, engageFrom = 0, engageSec = D.ramp, limiterSec = 0, lift = 1, rollout = null, rawZero60 = null, distance = 0, time = 0;
  let peakG = 0, gSmooth = 0, peakPitch = 0, frontRise = 0, frontAir = 0, squat = 0, peakWrinkle = 0, maxSlip = 0, spinTime = 0, hopCount = 0, barHits = 0, barPeak = 0, barOff = 1, askImpulse = 0, lostImpulse = 0;
  let spinning = false, slipFor = 0, gripFor = 0, hooked = false, shown = null, hopShown = -9, featureIndex = 0, seamWatch = null;
  const hop = { ext: 0, dir: 0, turn: 0, streak: 0, fLo: 0, fHi: 0, nLo: 1e9, nHi: 0, active: 0 }, perPatch = track.patches.map(() => ({ spin: 0, lost: 0 }));
  const log = (kind, detail, patch, feet = distance / FT) => { if (events.length < 400) events.push({ time: round(time, 3), feet: round(feet, 1), patchLabel: patch.label, kind, detail }); };

  /** Springs, stops, tires, links and bars for one step. Hub velocities are implicit in their dampers, which keeps stiff rebound settings stable. */
  function chassisStep(h, fxF, fxR, ax, sf, sr) {
    const c = Math.cos(body.pitch), s = Math.sin(body.pitch), drop = r.cgSprung - R;
    const corner = (A, m, k, bump, reb, bumpM, droopM, spring0, tire, free, stationX, station0, extra, road) => {
      const bodyZ = body.z + stationX * s, bodyV = vel.z + stationX * c * vel.q;
      A.comp = (A.z - R) - (bodyZ - station0);                                    // m from static, positive is squat
      const damper = A.v - bodyV > 0 ? bump : reb, stop = A.comp > bumpM ? r.stopRate * (A.comp - bumpM) : A.comp < -droopM ? r.stopRate * (A.comp + droopM) : 0;
      const spring = Math.max(0, spring0 + k * A.comp) + stop, defl = free + road.elevationM - A.z, touching = defl > 0, ct = touching ? tire.cTire : 0, roadV = road.slopeRad * vel.x;
      const v = (A.v + h / m * (tire.kTire * Math.max(0, defl) + ct * roadV - spring - extra - m * G + damper * bodyV)) / (1 + h / m * (damper + ct));
      A.N = Math.max(0, tire.kTire * Math.max(0, defl) + ct * (roadV - v)); A.v = v; A.defl = Math.max(0, defl); A.ground = road.elevationM;
      return spring + damper * (v - bodyV) + extra;                               // up on the body
    };
    // Tire thrust F_x acts along the line from the contact patch to the instant center, so the links push axle and body apart by F_x * icHeight / icLength.
    const upF = corner(F, r.mFront, r.kFront, r.cFrontBump, r.cFrontRebound, r.bumpFrontM, r.droopFrontM, springF0, r.frontTire, freeF, r.cgToFront, r.cgSprung, -fxF * r.antiLiftRatio, sf);
    const upR = corner(B, r.mRear, r.kRear, r.cRearBump, r.cRearRebound, r.bumpRearM, r.droopRearM, springR0, r.rearTire, freeR, -r.cgToRear, r.cgSprung, fxR * r.antiSquatRatio, sr);
    let prop = 0, propMoment = 0; barForce = 0;
    const contact = (p, k, d) => {
      const [x, z] = bodyPoint(body, p), g = road.sampleAt(x / FT).elevationM; if (z >= g) return 0;
      const f = Math.max(0, k * (g - z) - d * (vel.z + (x - body.x) * vel.q)); prop += f; propMoment += f * (x - body.x); return f;
    };
    if (r.hasWheelieBars) barForce = contact(r.points.wheelieBar.tip, r.barStiffness, r.barDamping);
    if (body.pitch > .12) contact(r.points.bumper, 3e5, 6000);                    // the rear bumper stops a runaway wheelstand
    const armF = r.cgToFront * c + drop * s, armR = r.cgToRear * c - drop * s, height = body.z - B.ground;
    const moment = upF * armF - upR * armR + propMoment + (fxF + fxR) * height - (r.mFront + r.mRear) * ax * (height - R);
    vel.z += h * ((upF + upR + prop) / ms - G); vel.q += h * moment / r.inertiaPitch;
    body.z += h * vel.z; body.pitch += h * vel.q; F.z += h * F.v; B.z += h * B.v;
  }
  function frame(feet, smp, row) {
    const c = body, hubF = bodyPoint(c, [r.cgToFront, R - r.cgSprung]), hubR = bodyPoint(c, [-r.cgToRear, R - r.cgSprung]), ax = solveAxle(r, c, hubR[0], B.z), P = r.points;
    const off = o => [ax.x + o[0] * Math.cos(ax.angle) - o[1] * Math.sin(ax.angle), ax.z + o[0] * Math.sin(ax.angle) + o[1] * Math.cos(ax.angle)];
    const pt = p => ({ x: round(p[0], 4), z: round(p[1], 4) }), pair = list => list.map(pt);
    const wheel = (A, x) => ({ x: round(x, 4), z: round(A.z, 4), compressionMm: round(A.comp * 1000, 1), normalLb: round(A.N / LBF, 1), groundY: round(A.ground, 5), wheelAngle: round(A.angle, 3), slip: round(A.show, 3),
      wrinkleDeg: round(A.phi / RAD, 2), tireDeflectMm: round(A.defl * 1000, 1), patchLengthMm: round(2000 * Math.sqrt(Math.max(0, 2 * R * A.defl - A.defl ** 2)) * .8, 0) });
    let bar = null;
    if (r.hasWheelieBars) { const tip = bodyPoint(c, P.wheelieBar.tip); bar = pair([bodyPoint(c, P.wheelieBar.chassis), [tip[0], Math.max(tip[1], road.sampleAt(tip[0] / FT).elevationM)]]); }
    return { t: round(time, 4), feet: round(feet, 3), mph: row.mph, rpm: row.rpm, gear: row.gear, chassis: { ...pt([c.x, c.z]), pitchDeg: round(c.pitch / RAD, 3) }, front: wheel(F, hubF[0]), rear: { ...wheel(B, ax.x), housingDeg: round(ax.angle / RAD, 2) },
      links: { upper: pair(ax.upper), lower: pair(ax.lower), coilRear: pair([bodyPoint(c, P.coilRear.chassis), off(P.coilRear.axle)]), coilFront: pair([bodyPoint(c, P.coilFront.chassis), [hubF[0] + P.coilFront.axle[0], F.z + P.coilFront.axle[1]]]),
        instantCenter: pt(bodyPoint(c, P.instantCenter)), wheelieBar: bar, barForceLb: round(barForce / LBF, 0) }, patch: { label: smp.patch.label, kind: smp.patch.kind, gripMult: round(smp.gripMult, 4) }, status: row.status };
  }

  // Settle on the real surface before the clock starts.
  { const sf = road.sampleAt(0), sr = road.sampleAt(-L / FT); F.z += sf.elevationM; B.z += sr.elevationM; body.z += (sf.elevationM * r.cgToRear + sr.elevationM * r.cgToFront) / L; for (let i = 0; i < perStep; i++) chassisStep(dt, 0, 0, 0, sf, sr); }

  let tick = 0, shiftDuration = D.shiftTime, liveRpm = D.idle, liveStatus = 'Launching', launchFloor = D.launch;
  function changeGear(direction, from, to, duration, patch, grade) {
    shiftFrom = from; gear += direction; shiftDuration = duration; shiftEnd = time + duration;
    engageFrom = shiftEnd; engageSec = .04; limiterSec = 0;
    const change = { time: round(time, 4), feet: round(distance / FT, 1), gear: gear + 1, from: round(from), to: round(to) };
    if (grade) change.grade = grade;
    shifts.push(change);
    log('shift', `Shift to ${gear + 1} at ${round(from)} rpm and ${round(vel.x / MPH)} mph`, patch);
  }
  function advance(input) {
    const i = tick++;
    time = i * dt;
    const v = vel.x, feet = distance / FT, sf = road.sampleAt((body.x + r.cgToFront) / FT), sr = road.sampleAt((body.x - r.cgToRear) / FT), main = rearMain ? B : F, mainRoad = rearMain ? sr : sf, patch = mainRoad.patch;
    // --- gearbox and engine: reads driven wheel speed, returns axle torque ---
    const share = r.frontTorqueShare, driven = share * F.d + (1 - share) * B.d, rpmOf = (w, g) => w * D.gears[g] * D.final * 60 / TAU;
    const wheelRpm = rpmOf(driven, gear), roadNext = gear + 1 < D.gears.length ? rpmOf(v / R, gear + 1) : 0;
    limiterSec = wheelRpm >= D.shiftAt ? limiterSec + dt : 0;
    // Shift when the car can pull the next gear, or short-shift out of a long spin.
    if (!interactive && gear + 1 < D.gears.length && time >= shiftEnd + engageSec && limiterSec > 0 && (roadNext > .42 * D.redline || limiterSec > .35 && roadNext > .2 * D.redline)) {
      const from = Math.min(D.redline, wheelRpm);
      changeGear(1, from, Math.min(from, rpmOf(driven, gear + 1)), D.shiftTime, patch);
    }
    if (interactive && (gear > 0 || input.throttle < .05)) launchFloor = Math.max(D.idle, launchFloor - 3800 * dt);
    const ratio = D.gears[gear] * D.final, shifting = time < shiftEnd, locked = rpmOf(driven, gear), floor = gear === 0 ? launchFloor : D.idle;
    const disconnected = interactive && input.clutch;
    const freeRpm = disconnected ? liveRpm + dt * (input.throttle > 0 ? 8800 * input.throttle : -3800) : Math.max(locked, floor);
    const rpm = clamp(shifting ? locked + (shiftFrom - locked) * (shiftEnd - time) / shiftDuration : freeRpm, D.idle, D.redline);
    const coupled = !shifting && !disconnected && locked >= floor;
    // A driver lifts when the nose climbs too far. Wheelie bars make that unnecessary.
    lift += (clamp(1 - (body.pitch / RAD - 8) / 5, .1, 1) - lift) * (1 - Math.exp(-dt / .05));
    const limiter = clamp((D.redline - rpm) / 60, 0, 1);
    const load = shifting || disconnected ? 0 : D.maxLoad * limiter * lift * (interactive ? input.throttle : coupled ? pedal : 1);
    const out = interactive ? D.step(rpm, gear + 1, load, dt, state, input.nitrous && load > 0) : D.step(rpm, gear + 1, load, dt, state);
    const engine = typeof out === 'number' ? { tq: out } : out;
    if (!engine || !finite(engine.tq)) throw new TypeError('The engine step must return finite torque in lb-ft');
    if (engine.state !== undefined) state = engine.state;
    const clutch = shifting || disconnected ? 0 : smooth((time - engageFrom) / engageSec);
    const fullTorque = load > 0 ? Math.max(0, engine.tq) * NM * ratio * D.efficiency / (coupled ? Math.max(.2, pedal) : 1) : 0;
    if (driver) {
      const lag = tau => 1 - Math.exp(-dt / tau);
      felt += (Math.max(0, main.show) - felt) * lag(.08); seen += (mainRoad.gripMult - seen) * lag(.25); weight += ((rearDriven ? B.N : 0) + (frontDriven ? F.N : 0) - weight) * lag(.05);
      if (felt > target && !loose) { loose = true; limit = Math.max(.55, .95 * trust); } else if (felt < .8 * target) loose = false;
      if (!loose && trust >= limit) limit = Math.min(1.25, limit + dt * .45 * (1 - felt / target));
      trust = loose ? Math.max(.6, trust - 1.3 * dt * Math.min(1, felt - target + .55)) : Math.min(limit, trust + 2.5 * dt);
      const want = fullTorque ? clamp(trust * weight * r.tireGrip * .93 * seen * R / fullTorque, .15, 1) : pedal;
      pedal += clamp(want - pedal, -9 * dt, 6 * dt); if (time === 0) pedal = want;
    }
    let axleTorque = load > 0 ? Math.max(0, engine.tq) * NM * ratio * D.efficiency * clutch * (coupled ? 1 : pedal) : 0;

    // --- grip on each axle ---
    const temp = tireTempFactor(r.tireKind, tireTemp), twist = r.twistLoss * axleTorque / D.final / r.trackWidthM;
    const gripOf = (A, sample, torqueShare) => {
      // Rubber needs a moment to bite into new load but lets go of lost load at once, so a bouncing tire averages less grip than a planted one.
      A.bite = A.N < A.bite ? A.N : A.bite + (A.N - A.bite) * (1 - Math.exp(-dt / BITE));
      if (A.bite <= 0) return 0;
      const camber = A === B && r.camberLoss ? 1 - Math.min(.09, 1.1 * Math.max(0, A.comp - .012)) : 1, sens = (A.bite / (M * G * .5)) ** -.06, wrap = 1 + r.rearTire.wrapGain * Math.min(1, Math.abs(A.phi) / .22);
      return A.bite * r.tireGrip * r.pressureFactor * temp * sample.gripMult * camber * Math.min(1.12, sens) * wrap * r.diffShare * (1 - Math.min(.3, twist * torqueShare / Math.max(A.N, 2000)));
    };
    const gripF = frontDriven ? gripOf(F, sf, share) : 0, gripR = rearDriven ? gripOf(B, sr, 1 - share) : 0;
    if (D.tractionControl && axleTorque / R > gripF + gripR) axleTorque += (.97 * (gripF + gripR) * R - axleTorque) * D.tractionControl / 100;

    // --- wheels and sidewalls ---
    const gearboxI = Math.max(.8, .006 * ratio * ratio), drive = part => (gearboxI + (coupled ? D.crankI * ratio * ratio : 0)) * part, rim = tire => Math.max(.9, r.axleWheelInertia - tire.bandInertia);
    let fxF = 0, fxR = 0, roadF = 0, roadR = 0;                                     // fx: thrust into the body. road: force at the contact patch
    for (let k = 0; k < ROT_SUB; k++) {
      const couple = r.centerCoupling * (B.d - F.d);
      if (frontDriven) { const [f, p] = spinAxle(F, r.frontTire, r.frontLink, r.shaft, h, axleTorque * share + couple, drive(share), rim(r.frontTire), gripF, v, R); roadF += f / ROT_SUB; fxF += p / ROT_SUB; }
      if (rearDriven) { const [f, p] = spinAxle(B, r.rearTire, r.rearLink, r.shaft, h, axleTorque * (1 - share) - couple, drive(1 - share), rim(r.rearTire), gripR, v, R); roadR += f / ROT_SUB; fxR += p / ROT_SUB; }
    }
    const free = (A, N0) => { const k = 1 - Math.exp(-dt * 60 * Math.min(1, A.N / N0)); A.w += (v / R - A.w) * k; A.b = A.d = A.w; };
    if (!frontDriven) free(F, N0f); if (!rearDriven) free(B, N0r);

    for (const A of [F, B]) { A.angle += A.w * dt; A.show = (A.w * R - v) / Math.max(v, 3); }
    const slipSpeed = Math.max(0, main.w * R - v), slip = Math.max(0, main.show);
    tireTemp = clamp(tireTemp + dt * (Math.max(0, roadF + roadR) * slipSpeed / 30000 - .006 * (tireTemp - track.trackTempC)), 0, 190);

    // --- car ---
    const air = v + windAt(track, feet) * MPH, drag = .5 * rho * r.cdA * air * Math.abs(air), rolling = v > .05 ? r.rollCoef * (F.N + B.N) : 0, slope = M * G * (sf.elevationM - sr.elevationM) / L;
    const freeMass = ((frontDriven ? 0 : F.N > 0 ? 1 : 0) + (rearDriven ? 0 : 1)) * r.axleWheelInertia / (R * R);
    let ax = (fxF + fxR - drag - rolling - slope) / (M + freeMass);
    if (interactive && input.brake) ax -= .95 * G;
    if (v <= 0 && ax < 0) ax = 0;

    // --- telemetry ---
    const spinNow = axleTorque > 0 && main.show > .30 && slipSpeed > 1.6, asked = fullTorque * clutch / R, lost = spinNow || pedal < .98 ? Math.max(0, asked - roadF - roadR) : 0;
    if (spinNow) { spinTime += dt; perPatch[mainRoad.patchIndex].spin += dt; }
    if (feet < 660) { askImpulse += asked * dt; lostImpulse += lost * dt; perPatch[mainRoad.patchIndex].lost += lost * dt; }
    gSmooth += (ax / G - gSmooth) * (1 - Math.exp(-dt / .03)); peakG = Math.max(peakG, gSmooth); maxSlip = Math.max(maxSlip, main.show);
    const rise = body.z + r.cgToFront * Math.sin(body.pitch) - r.cgSprung, airF = F.z - freeF - F.ground;
    peakPitch = Math.max(peakPitch, body.pitch); frontRise = Math.max(frontRise, rise); frontAir = Math.max(frontAir, airF); squat = Math.max(squat, B.comp); peakWrinkle = Math.max(peakWrinkle, Math.abs(main.phi));
    slipFor = spinNow ? slipFor + dt : 0; gripFor = spinNow || !axleTorque ? 0 : gripFor + dt;
    if (!spinning && slipFor > .03) { spinning = true; shown = { at: time, patch }; log('spin', `Tires broke loose on ${patch.label} (grip ${mainRoad.gripMult.toFixed(2)}) at ${round(v / MPH)} mph in gear ${gear + 1}`, patch, feet); }
    if (spinning && gripFor > .06) { spinning = false; hooked = true; log('hook', `Hooked back up on ${patch.label} after ${(time - shown.at).toFixed(2)} s of spin`, patch, feet); }
    if (!spinning && !hooked && gripFor > .6) { hooked = true; log('hook', `Clean launch on ${patch.label}, ${round(main.phi / RAD, 1)} deg of sidewall wrap and no wheelspin`, patch, feet); }
    // Wheel hop: under power the tire lets go, bites and lets go again at axle frequency, and thrust and tire load surge with it, several times in a row.
    const thrust = rearMain ? roadR : roadF, away = main.show - hop.ext;
    hop.fLo = Math.min(hop.fLo, thrust); hop.fHi = Math.max(hop.fHi, thrust); hop.nLo = Math.min(hop.nLo, main.N); hop.nHi = Math.max(hop.nHi, main.N);
    if (hop.dir === 0 ? Math.abs(away) > .18 : away * hop.dir < -.18) {
      const half = time - hop.turn, live = half > .014 && half < .10 && fullTorque > 0 && clutch > .5 && Math.max(hop.ext, main.show) > target && hop.fHi - hop.fLo > .15 * (rearMain ? gripR : gripF) && hop.nHi - hop.nLo > .02 * (rearMain ? N0r : N0f);
      hop.streak = live ? hop.streak + 1 : 0; hop.dir = Math.sign(away); hop.ext = main.show; hop.turn = time;
      if (hop.streak >= 3 && hop.streak % 2) {
        hopCount++; hop.active = time + .12;
        if (time - hopShown > .6) log('hop', `Wheel hop on ${patch.label}: thrust surging ${round((hop.fHi - hop.fLo) / LBF)} lb and tire load ${round((hop.nHi - hop.nLo) / LBF)} lb at ${round(1 / (2 * half))} Hz`, patch, feet);
        hopShown = time;
      }
      hop.fLo = hop.fHi = thrust; hop.nLo = hop.nHi = main.N;
    } else if (away * hop.dir > 0) { hop.ext = main.show; }
    // Seams and heaves, measured at the rear tires.
    while (featureIndex < track.features.length && track.features[featureIndex].ft <= (body.x - r.cgToRear) / FT) {
      const f = track.features[featureIndex++]; if (f.event && f.ft > 3) seamWatch = { f, from: time, lo: B.N, hi: B.N, patch: sr.patch };
    }
    if (!seamWatch && sr.patch.bumpMm && sr.patchIndex !== lastHeave) { lastHeave = sr.patchIndex; seamWatch = { f: { label: sr.patch.label.toLowerCase(), heightMm: Math.abs(sr.patch.bumpMm) }, from: time, lo: B.N, hi: B.N, patch: sr.patch }; }
    if (seamWatch) {
      seamWatch.lo = Math.min(seamWatch.lo, B.N); seamWatch.hi = Math.max(seamWatch.hi, B.N);
      if (time - seamWatch.from > .16) { const w = seamWatch; seamWatch = null; log('seam_bump', `Rear tires crossed the ${w.f.heightMm.toFixed(1)} mm ${w.f.label}: load swung ${round(w.lo / LBF)} to ${round(w.hi / LBF)} lb`, w.patch, feet); }
    }
    if (barForce > 0) { if (barOff > .08) { barHits++; log('wheelie_bar', `Wheelie bars touched down at ${(body.pitch / RAD).toFixed(1)} deg of pitch`, sr.patch, feet); } barOff = 0; barPeak = Math.max(barPeak, barForce); } else barOff += dt;
    if (interactive || i % traceEvery === 0 || (time <= captureSec + 1e-9 && i % frameEvery === 0)) {
      const status = shifting ? 'Shifting' : barForce > 0 ? 'On the bars' : time < hop.active ? 'Wheel hop' : spinNow ? 'Wheelspin' : limiter < 1 ? 'Rev limit' : airF > .01 ? 'Wheels up' : !coupled ? 'Launching' : 'Hooked';
      if (interactive) {
        liveRpm = rpm; liveStatus = disconnected && !shifting ? 'Clutch' : status;
        smoke = clamp(smoke + dt * (spinNow ? 3.2 : -3), 0, 1);
        if (limiter < 1) flame = .05;
      }
      const row = { mph: round(v / MPH, 3), rpm: round(rpm, 1), gear: gear + 1, status: interactive ? liveStatus : status };
      if (time <= captureSec + 1e-9 && i % frameEvery === 0) launchFrames.push(frame(feet, mainRoad, row));
      if (i % traceEvery === 0) trace.push(sample(time, feet, row));
    }
    function sample(t, ft, row) {
      return { t: round(t, 4), feet: round(ft, 2), ...row, psi: round(engine.psi || 0, 2), crankHp: round(engine.crankHp ?? engine.tq * rpm / 5252, 1), axleTorqueNm: round(axleTorque, 0), forceN: round(roadF + roadR, 0), accelG: round(ax / G, 3), pedalPct: round((interactive ? input.throttle : pedal) * 100), pitchDeg: round(body.pitch / RAD, 3),
        frontCompMm: round(F.comp * 1000, 1), rearCompMm: round(B.comp * 1000, 1), frontNormalLb: round(F.N / LBF, 0), rearNormalLb: round(B.N / LBF, 0), slip: round(main.show, 3), wheelMph: round(main.w * R / MPH, 2), wrinkleDeg: round(main.phi / RAD, 2),
        tireTempC: round(tireTemp, 1), barForceLb: round(barForce / LBF, 0), windMph: round(windAt(track, ft), 1), elevationMm: round(sr.elevationM * 1000, 2), gripMult: round(mainRoad.gripMult, 4), patch: patch.label, patchIndex: mainRoad.patchIndex };
    }

    // --- integrate, then read the beams inside the step ---
    chassisStep(dt, fxF, fxR, ax, sf, sr);
    const nextV = Math.max(0, v + ax * dt), nextD = distance + (v + nextV) * dt / 2, at = d => time + dt * (d - distance) / (nextD - distance);
    if (rollout === null && nextD >= FT) rollout = at(FT);
    for (const ft of BEAMS) if (distance < ft * FT && nextD >= ft * FT) rawTimes[ft] = at(ft * FT);
    if (rawZero60 === null && nextV >= 60 * MPH) rawZero60 = time + dt * (60 * MPH - v) / (nextV - v);
    body.x += nextD - distance; distance = nextD; vel.x = nextV;
    if (!finite(body.z + body.pitch + vel.z + vel.q + F.z + B.z + F.w + B.w + distance)) throw new RangeError('The chassis solver diverged');
    if (rawTimes[FINISH] != null) {
      const end = rawTimes[FINISH], part = (end - time) / dt;
      if (rawZero60 > end) rawZero60 = null;
      if (end - time < 5e-4 && trace[trace.length - 1].t === round(time, 4)) trace.pop();                    // the last sample would share its time stamp
      trace.push(sample(end, FINISH, { mph: round((v + (nextV - v) * part) / MPH, 3), rpm: round(rpm, 1), gear: gear + 1, status: 'Finish' }));
      if (interactive) {
        body.x += FINISH * FT - distance; distance = FINISH * FT; time = end;
        vel.x = v + (nextV - v) * part; liveStatus = 'Finish';
      }
      return true;
    }
    time = tick * dt;
    return interactive ? tick >= MAX_TIME * perStep : tick > MAX_TIME * perStep;
  }

  if (!interactive) {
    while (!advance()) { /* run to the last beam or timeout */ }
    return finishPass();
  }

  // The car is settled at the beam. Only the driven rims turn in the burnout box.
  const controlMode = opts.controlMode ?? 'tap', treeMode = opts.treeMode ?? 'sportsman';
  if (!['tap', 'clutch'].includes(controlMode)) throw new RangeError('Unknown control mode');
  if (!['sportsman', 'pro'].includes(treeMode)) throw new RangeError('Unknown tree mode');
  const manual = controlMode === 'clutch', pro = treeMode === 'pro', greenTime = pro ? .4 : 1.5;
  const antiLag = opts.antiLag ?? drivetrain.setup?.appliedTune?.antiLag;
  const boostTarget = number('stageBoostEnergy', opts.stageBoostEnergy, antiLag ? state?.energy || .55 : 0, 0, 1);
  const shiftGrades = [];
  let phase = 'staged', treeTicks = 0, pending = 0, reactionTime = null, foul = false, result = null;
  let launchRpmActual = null, tireTempLaunch = null, clutchDown = false, callout = null;
  let smoke = 0, flame = 0, bounce = 0, spin = 0;
  const mainSurface = () => road.sampleAt((body.x + (rearMain ? -r.cgToRear : r.cgToFront)) / FT);
  const announce = (text, tone = 'mint', duration = 1) => { callout = { text, tone, until: time + duration }; };

  function startBurnout() {
    if (phase !== 'staged') return false;
    phase = 'burnout';
    announce('Hold gas to heat tires', 'amber');
    return true;
  }
  function stage() {
    if (phase !== 'burnout' && phase !== 'staged') return false;
    phase = 'staged'; liveRpm = D.idle; smoke = flame = spin = bounce = 0;
    F.show = B.show = 0;
    announce(manual ? 'Hold clutch and gas' : 'Shift into first on green');
    return true;
  }
  function startTree() {
    if (phase === 'burnout') stage();
    if (phase !== 'staged') return false;
    phase = 'tree';
    announce(pro ? 'Pro tree' : 'Sportsman tree', 'amber');
    return true;
  }
  function launch() {
    reactionTime = treeTicks / HZ - greenTime; foul = reactionTime < 0;
    launchFloor = launchRpmActual = liveRpm; tireTempLaunch = tireTemp;
    phase = 'running'; flame = .12;
    announce(foul ? 'Red light foul' : 'Launch ' + reactionTime.toFixed(3) + ' s', foul ? 'hot' : 'mint', 1.4);
  }
  function shift(direction, clutch = clutchDown) {
    if (direction > 0 && phase === 'burnout') return stage();
    if (direction > 0 && phase === 'tree' && !manual) { launch(); return true; }
    const next = gear + direction;
    if (phase !== 'running' || time < shiftEnd || next < 0 || next >= D.gears.length) return false;
    const grind = manual && !clutch && (drivetrain.setup?.transType ?? drivetrain.transType ?? 'manual') === 'manual';
    const grade = grind ? 'grind' : direction < 0 ? 'down' : liveRpm >= D.redline - 80 ? 'late'
      : Math.abs(liveRpm - D.shiftAt) <= 320 ? 'perfect' : liveRpm < D.shiftAt ? 'early' : 'good';
    const duration = D.shiftTime * (direction < 0 ? .85 : 1) + (grind ? .09 : 0);
    const to = clamp(liveRpm * D.gears[next] / D.gears[gear], D.idle, D.redline);
    changeGear(direction, liveRpm, to, duration, mainSurface().patch, grade);
    shiftGrades.push(grade); flame = .14; liveStatus = 'Shifting';
    announce(grade === 'grind' ? 'No clutch · grind' : grade.toUpperCase() + ' shift',
      grind || grade === 'late' ? 'hot' : grade === 'early' ? 'amber' : 'mint');
    return true;
  }

  function prepare(throttle) {
    let load;
    if (phase === 'burnout') {
      const target = lerp(D.idle, D.redline - 250, throttle);
      liveRpm += (target - liveRpm) * (1 - Math.exp(-dt * 7));
      const speed = throttle > .15 ? liveRpm * TAU / (60 * D.gears[0] * D.final) : 0;
      spin += (speed - spin) * (1 - Math.exp(-dt * 9));
      for (const wheel of [F, B]) {
        if (wheel === F ? frontDriven : rearDriven) {
          wheel.angle += spin * dt;
          wheel.show = spin * R / 3;
        }
      }
      const heating = spin * R > 2;
      tireTemp = clamp(tireTemp + dt * (heating ? 4.2 + .85 * spin * R : -1.2), 20, 160);
      smoke = clamp(smoke + dt * (heating ? 2.4 : -2.2), 0, 1);
      load = throttle * D.maxLoad;
    } else {
      if (phase === 'tree') treeTicks++;
      const rev = (2600 + throttle * 5800) / (1 + D.crankI * 2.5);
      liveRpm = clamp(liveRpm + dt * (throttle > .05 ? rev : -3800), D.idle, D.launch);
      const staging = throttle > .1 && liveRpm >= D.launch - 150;
      bounce = staging ? bounce + dt : 0;
      if (staging) {
        liveRpm = Math.max(D.idle, Math.min(liveRpm, D.launch - 110 * Math.max(0, Math.sin(bounce * 48))));
        if (antiLag || liveRpm <= D.launch - 80) flame = .06;
        if (finite(state?.energy) && state.energy < boostTarget)
          state = { ...state, energy: lerp(state.energy, boostTarget, 1 - Math.exp(-dt / .12)) };
      }
      load = throttle * D.maxLoad * (staging ? .72 : .45);
      tireTemp += dt * .006 * (track.trackTempC - tireTemp);
    }
    // Carry the same engine state through the two-step and the pass. Never spray on the line.
    if (drivetrain.stepEngine) {
      const out = D.step(liveRpm, 1, load, dt, state, false);
      if (out.state !== undefined) state = out.state;
    }
  }
  function step(seconds, input = {}) {
    const throttle = clamp(Number(input.throttle) || 0, 0, 1);
    const controls = { throttle, clutch: manual && !!input.clutch, brake: !!input.brake, nitrous: !!input.nitrous && throttle > .85 };
    // Accumulate fractional ticks. Even a long pause can advance at most twelve steps.
    pending += clamp(Number(seconds) || 0, 0, .05) * HZ;
    while (pending >= 1 - 1e-10 && phase !== 'finished') {
      pending = Math.max(0, pending - 1);
      flame = Math.max(0, flame - dt);
      clutchDown = controls.clutch;
      if (phase === 'tree' && manual && !clutchDown && (throttle > .1 || treeTicks / HZ >= greenTime)) launch();
      if (phase !== 'running') prepare(throttle);
      else if (advance(controls)) {
        phase = 'finished';
        result = { ...finishPass(), interactive: true, controlMode, treeMode, reactionTime, foul, launchRpmActual, tireTempLaunch, shiftGrades };
      }
    }
    return snapshot();
  }
  function snapshot() {
    const treeTime = treeTicks / HZ, staged = phase !== 'burnout', onLine = phase === 'tree' || phase === 'staged';
    const amber = phase === 'tree' && treeTime < greenTime;
    const bulbs = { preStage: staged, stage: staged, amber1: amber && (pro || treeTime < .5),
      amber2: amber && (pro || treeTime >= .5 && treeTime < 1), amber3: amber && (pro || treeTime >= 1),
      green: !foul && treeTime >= greenTime, red: foul };
    const shiftLight = liveRpm >= D.redline - 80 ? 'limiter' : liveRpm >= D.shiftAt - 120 ? 'shift' : liveRpm >= D.shiftAt - 700 ? 'warn' : 'off';
    const feet = distance / FT, mph = vel.x / MPH, displayGear = onLine && !manual ? 0 : gear + 1;
    const status = phase === 'burnout' ? 'Burnout' : onLine ? (phase === 'tree' ? 'Tree' : 'Staged') : liveStatus;
    return { phase, bulbs, treeTime, greenTime, reactionTime, foul, controlMode, treeMode,
      gear: displayGear, maxGear: D.gears.length, rpm: liveRpm, redline: D.redline, shiftAt: D.shiftAt, launchRpm: D.launch,
      mph, feet, time, stripTime: rollout == null ? 0 : time - rollout, tireTempC: tireTemp,
      tireGripFactor: tireTempFactor(r.tireKind, tireTemp), smoke, flaming: flame > 0, shiftLight,
      stageBoostEnergy: state?.energy ?? 0, callout: callout && time <= callout.until ? { ...callout } : null,
      frame: frame(feet, mainSurface(), { mph: round(mph, 3), rpm: round(liveRpm, 1), gear: displayGear, status }),
      patchEvents: events.map(e => ({ ...e })), finished: phase === 'finished', result };
  }
  if (opts.startPhase === 'burnout') startBurnout();
  return { startBurnout, stage, startTree, shiftUp: clutch => shift(1, clutch), shiftDown: clutch => shift(-1, clutch), step, snapshot };

  function finishPass() {
    // Strip clock starts after 1 ft of rollout, like RaceLab.
    const times = {}; if (rollout != null) for (const ft of BEAMS) if (rawTimes[ft] != null) times[ft] = rawTimes[ft] - rollout;
    const trapAt = ft => times[ft] != null ? 66 * FT / (times[ft] - times[ft - 66]) / MPH : null, zero60 = rawZero60 != null && rollout != null && rawZero60 >= rollout ? rawZero60 - rollout : null;
    const worstIndex = perPatch.reduce((w, p, i) => p.lost + p.spin * 1e-3 > perPatch[w].lost + perPatch[w].spin * 1e-3 || !perPatch[w].spin && !p.spin && track.patches[i].gripMult < track.patches[w].gripMult ? i : w, 0), wp = track.patches[worstIndex];
    const hookScore = round(clamp(100 * (1 - 1.35 * (askImpulse ? lostImpulse / askImpulse : 0)) - Math.min(20, 1.5 * hopCount), 0, 100), 1);
    const runInfo = { hookScore, peakG: round(peakG, 3), peakPitchDeg: round(peakPitch / RAD, 2), maxFrontLiftIn: round(frontRise / IN, 2), maxFrontTireAirIn: round(frontAir / IN, 2), maxRearSquatIn: round(squat / IN, 2), peakWrinkleDeg: round(peakWrinkle / RAD, 2), maxSlipRatio: round(maxSlip, 3),
      spinTimeSec: round(spinTime, 3), wheelHopCount: hopCount, wheelieBarHits: barHits, wheelieBarPeakLb: round(barPeak / LBF, 0), antiSquatPct: r.antiSquatPct, tireTempEndC: round(tireTemp, 1),
      worstPatch: { id: wp.id, label: wp.label, kind: wp.kind, startFt: wp.startFt, endFt: wp.endFt, gripMult: wp.gripMult, spinTimeSec: round(perPatch[worstIndex].spin, 3) }, patchEvents: events, summary: '' };
    const result = { preset: track.preset, seed: track.seed, launchRpm: D.launch, shiftAt: D.shiftAt, rollout, times, rawTimes, et: times[FINISH] ?? null, rawEt: rawTimes[FINISH] ?? null, trap: trapAt(1320), eighthTrap: trapAt(660), sixtyFt: times[60] ?? null, zero60, rawZero60, shifts, launchFrames, trace, runInfo };
    runInfo.summary = summarize(result, r, track);
    return result;
  }
}
function summarize(p, r, track) {
  const i = p.runInfo, out = [`${r.tireLabel} at ${r.tirePsi} psi on ${track.name}: 60 ft in ${p.sixtyFt == null ? 'no time' : p.sixtyFt.toFixed(3) + ' s'}, peak ${i.peakG.toFixed(2)} g.`];
  if (i.spinTimeSec < .05) out.push(`It hooked, with ${i.peakWrinkleDeg.toFixed(1)} deg of sidewall wrap.`); else out.push(`It spun for ${i.spinTimeSec.toFixed(2)} s, worst on ${i.worstPatch.label} at ${Math.round(i.worstPatch.startFt)} ft.`);
  if (i.wheelHopCount) out.push(`Wheel hop: ${i.wheelHopCount} cycles.`);
  if (i.maxFrontTireAirIn > .5) out.push(`Front tires came up ${i.maxFrontTireAirIn.toFixed(1)} in.`);
  if (i.wheelieBarHits) out.push(`The wheelie bars carried up to ${i.wheelieBarPeakLb} lb.`);
  return out.join(' ');
}

// ---------- opponent ----------
const SKILLS = deepFreeze({
  rookie: { reaction: [.22, .42], launch: -350, shift: -400 },
  club: { reaction: [.09, .22], launch: -100, shift: -120 },
  pro: { reaction: [.02, .09], launch: 0, shift: 0 }
});
/** Reaction and total time are measured from green. Offsets in rpm replace the skill's defaults. */
function runAiOpponent(drivetrain, rig, track, opts = {}) {
  const skill = opts.skill ?? 'club', seed = opts.seed ?? track.seed;
  if (!has(SKILLS, skill)) throw new RangeError('Unknown opponent skill');
  if (!Number.isSafeInteger(seed)) throw new TypeError('seed must be an integer');
  const profile = SKILLS[skill], [min, max] = profile.reaction;
  const reactionTime = lerp(min, max, mulberry32(seed)());
  const D = readDrivetrain(drivetrain, opts, false);
  const pass = simulatePass(drivetrain, rig, track, { ...opts,
    launchRpm: D.launch + number('launchOffset', opts.launchOffset, profile.launch),
    shiftAt: D.shiftAt + number('shiftOffset', opts.shiftOffset, profile.shift) });
  const totalTime = pass.et == null ? null : reactionTime + pass.et;
  const rows = pass.trace, last = rows.length - 1;
  function sampleAtTime(t) {
    if (t <= reactionTime) return { ...rows[0], feet: 0, mph: 0, status: 'Staged', finished: false };
    if (totalTime != null && t >= totalTime) return { ...rows[last], finished: true };
    // Trace time includes the rollout. Blend it in over the launch so the first foot
    // doesn't jump at green and all timed beams from 60 ft onwards line up with ET.
    const elapsed = t - reactionTime;
    const raw = elapsed + (pass.rollout || 0) * smooth(elapsed / (pass.sixtyFt || MAX_TIME));
    if (raw >= rows[last].t) return { ...rows[last], finished: false };
    let lo = 0, hi = last;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (rows[mid].t <= raw) lo = mid; else hi = mid;
    }
    const a = rows[lo], b = rows[hi], fraction = (raw - a.t) / (b.t - a.t);
    const sample = { ...a, finished: false };
    for (const key of Object.keys(a)) {
      if (finite(a[key]) && key !== 'gear' && key !== 'patchIndex') sample[key] = lerp(a[key], b[key], fraction);
    }
    return sample;
  }
  return { skill, seed, reactionTime, foul: false, totalTime, pass, sampleAtTime };
}

// ---------- variants ----------
/** The same car on several versions of one surface. opts are passed to simulatePass; opts.track goes to generateTrack. */
function runVariants(drivetrain, rig, presetId, seeds = [1, 2, 3, 4, 5], opts = {}) {
  if (!Array.isArray(seeds) || !seeds.length) throw new TypeError('runVariants needs at least one seed');
  const runs = seeds.map(seed => {
    const track = generateTrack(presetId, seed, opts.track), pass = simulatePass(drivetrain, rig, track, opts), i = pass.runInfo, rank = ['hop', 'spin', 'wheelie_bar', 'seam_bump', 'hook', 'shift'];
    const top = rank.map(k => i.patchEvents.find(e => e.kind === k)).find(Boolean);
    return { seed, et: pass.et, rawEt: pass.rawEt, sixtyFt: pass.sixtyFt, eighthEt: pass.times[660] ?? null, trap: pass.trap, hookScore: i.hookScore, spinTimeSec: i.spinTimeSec, wheelHopCount: i.wheelHopCount, windMph: track.windMph, trackTempC: track.trackTempC, headlineEvent: top ? top.detail : '', pass };
  });
  const sorted = k => runs.map(r => r[k]).filter(finite).sort((a, b) => a - b), ets = sorted('et'), sixties = sorted('sixtyFt'), n = ets.length, mid = n >> 1, mean = ets.reduce((a, b) => a + b, 0) / n;
  const etSpread = n ? ets[n - 1] - ets[0] : null, etStdDev = n ? Math.sqrt(ets.reduce((a, x) => a + (x - mean) ** 2, 0) / n) : null;
  const consistencyGrade = n < 2 || n < runs.length ? 'n/a' : etStdDev < .015 ? 'A+' : etStdDev < .035 ? 'A' : etStdDev < .07 ? 'B' : etStdDev < .13 ? 'C' : 'D';
  return { preset: presetId, runs, stats: { count: runs.length, bestEt: ets[0] ?? null, medianEt: n ? (n % 2 ? ets[mid] : (ets[mid - 1] + ets[mid]) / 2) : null, worstEt: ets[n - 1] ?? null, etSpread, etStdDev,
    bestSixty: sixties[0] ?? null, worstSixty: sixties[sixties.length - 1] ?? null, sixtySpread: sixties.length ? sixties[sixties.length - 1] - sixties[0] : null, consistencyGrade } };
}

return { HZ, BEAMS, TRACK_PRESETS, SUSPENSIONS, LINKS, TIRES, TIRE_OF, BODY_PARTS, SHAFT_PARTS, TUNE_LIMITS, generateTrack, attachSampler, windAt, buildRig, tireTempFactor, tirePressureFactor, fromRaceLab, simulatePass, runVariants, mulberry32, createInteractiveSession, runAiOpponent };
});

// Pure 2D polar physics for a roulette ball on a spinning American wheel.
// The wheel turns continuously in one direction; the ball is thrown the other
// way, loses energy, drops from the outer track, and clicks through the frets.

const TAU = Math.PI * 2;
const POCKET_COUNT = 38;

export const DEFAULT_WHEEL_OMEGA = 2.5;

function mod(value, divisor) {
  return ((value % divisor) + divisor) % divisor;
}

function wrapAngle(value) {
  return mod(value + Math.PI, TAU) - Math.PI;
}

function sampleAt(samples, time) {
  if (!samples.length) return null;
  if (time <= samples[0].t) return samples[0];
  const last = samples[samples.length - 1];
  if (time >= last.t) return last;
  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].t <= time) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const span = b.t - a.t || 1;
  const k = (time - a.t) / span;
  return {
    t: time,
    theta: a.theta + (b.theta - a.theta) * k,
    r: a.r + (b.r - a.r) * k,
    height: (a.height ?? 0) + ((b.height ?? 0) - (a.height ?? 0)) * k,
  };
}

function pocketIndex(localAngle, step) {
  const shifted = mod(localAngle + Math.PI / 2, TAU);
  return Math.floor(shifted / step);
}

export function simulateThrow(options = {}) {
  const rng = options.rng || Math.random;
  const reducedMotion = Boolean(options.reducedMotion);
  const startWheelRotation = Number(options.startWheelRotation) || 0;
  const wheelOmega = options.wheelOmega ?? DEFAULT_WHEEL_OMEGA;
  const step = TAU / POCKET_COUNT;
  const trackRadius = options.trackRadius ?? 1.63;
  const restRadius = options.restRadius ?? 1.16;
  const dt = 1 / 120;

  // The dealer throws from roughly the same side of the table each time. The
  // wheel is already turning, so its phase at release randomizes the pocket
  // outcome without changing the throw mechanics.
  const launchAngle = 0.62 + (rng() - 0.5) * 0.08;
  const launchSpeed = reducedMotion ? 7.4 + rng() * 0.9 : 12.3 + rng() * 3.4;
  const trackFriction = reducedMotion ? 0.48 + rng() * 0.08 : 0.16 + rng() * 0.055;
  const dropThreshold = 5.35;
  const dropAccel = 2.55;
  const pocketFriction = reducedMotion ? 2.2 : 0.28;
  const restitution = 0.78;
  const settleStiffness = 52;
  const settleDamping = 10;
  const gravity = 6.5;
  const floorRestitution = 0.48;
  const fretClearance = 0.06;
  const bounceImpulse = 1.15 + rng() * 0.16;

  let t = 0;
  let theta = launchAngle;
  let omega = launchSpeed; // positive world angle, opposite the rotor's -wheelOmega
  let r = trackRadius;
  let vr = 0;
  let height = 0.012;
  let vy = 0;
  let phase = 'track';
  let u = omega + wheelOmega; // ball speed relative to the turning wheel
  let finalIndex = null;
  let lastIndex = pocketIndex(theta + startWheelRotation, step);
  const deflectorStep = Math.PI / 2;
  let lastDeflector = Math.floor((theta - launchAngle) / deflectorStep);

  const samples = [];
  const events = [];
  let sampleAccumulator = 0;
  const sampleStep = 1 / 60;

  function pushSample(force = false) {
    if (!force && sampleAccumulator < sampleStep) return;
    samples.push({ t, theta, r, height });
    if (force) sampleAccumulator = 0;
    else sampleAccumulator -= sampleStep;
  }

  pushSample(true);

  for (let stepCount = 0; stepCount < 2600; stepCount += 1) {
    if (phase === 'track') {
      omega *= Math.exp(-trackFriction * dt);
      if (omega <= dropThreshold) {
        phase = 'drop';
        vr = -0.12;
        u = omega + wheelOmega;
      } else {
        omega = Math.max(omega, 0.001);
      }
      theta += omega * dt;
    } else if (phase === 'drop') {
      vr -= dropAccel * dt;
      r += vr * dt;
      u *= Math.exp(-0.5 * dt);
      omega = u - wheelOmega;
      theta += omega * dt;
      if (r <= restRadius) {
        r = restRadius;
        vr = 0;
        height = 0;
        vy = bounceImpulse;
        phase = 'pocket';
      }
    } else if (phase === 'pocket') {
      r = restRadius;
      u *= Math.exp(-pocketFriction * dt);
      omega = u - wheelOmega;
      theta += omega * dt;
      vy -= gravity * dt;
      height += vy * dt;
      if (height <= 0) {
        height = 0;
        if (vy < -0.18) vy = -vy * floorRestitution;
        else vy = 0;
      }
      if (Math.abs(u) < 0.65 && height <= 0.002) phase = 'settle';
    } else if (phase === 'settle') {
      r = restRadius;
      height = 0;
      vy = 0;
      const wheelRotation = startWheelRotation + wheelOmega * t;
      const localAngle = theta + wheelRotation;
      const index = pocketIndex(localAngle, step);
      const center = -Math.PI / 2 + index * step + step / 2;
      const offset = wrapAngle(localAngle - center);
      u += (-offset * settleStiffness - u * settleDamping) * dt;
      omega = u - wheelOmega;
      theta += omega * dt;
      lastIndex = index;
      if (Math.abs(offset) < 0.004 && Math.abs(u) < 0.035) {
        t += dt;
        const settledWheelRotation = startWheelRotation + wheelOmega * t;
        theta = center - settledWheelRotation;
        omega = -wheelOmega;
        u = 0;
        r = restRadius;
        finalIndex = index;
        sampleAccumulator += dt;
        pushSample(true);
        break;
      }
    }

    t += dt;
    sampleAccumulator += dt;

    if (phase === 'track') {
      const deflectorIndex = Math.floor((theta - launchAngle) / deflectorStep);
      if (deflectorIndex !== lastDeflector) {
        lastDeflector = deflectorIndex;
        events.push({
          t,
          intensity: 0.14 + 0.32 * Math.min(1, omega / launchSpeed),
          kind: 'track',
        });
      }
    }

    const wheelRotation = startWheelRotation + wheelOmega * t;
    const localAngle = theta + wheelRotation;
    const index = pocketIndex(localAngle, step);
    const inPocketRing = r <= 1.505;
    const canHitFret = height < fretClearance;

    if (
      inPocketRing
      && phase === 'pocket'
      && canHitFret
      && index !== lastIndex
      && Math.abs(u) > 0.06
    ) {
      const impact = Math.min(1, Math.max(0.22, Math.abs(u) / 8.5));
      events.push({ t, intensity: impact, kind: 'fret' });
      const forward = index === (lastIndex + 1) % POCKET_COUNT;
      const boundary = forward
        ? -Math.PI / 2 + index * step
        : -Math.PI / 2 + lastIndex * step;
      // Keep the ball on the side of the fret it came from. The reflected
      // velocity then carries it away instead of double-counting the same wall.
      const localSnap = forward ? boundary - 0.002 : boundary + 0.002;
      theta = localSnap - wheelRotation;
      u = -restitution * u;
      omega = u - wheelOmega;
    } else {
      lastIndex = index;
    }

    pushSample();

    if (t > (reducedMotion ? 4.2 : 13.5)) {
      const wheelRotation = startWheelRotation + wheelOmega * t;
      const localAngle = theta + wheelRotation;
      const index = pocketIndex(localAngle, step);
      const center = -Math.PI / 2 + index * step + step / 2;
      theta = center - wheelRotation;
      omega = -wheelOmega;
      u = 0;
      r = restRadius;
      finalIndex = index;
      pushSample(true);
      break;
    }
  }

  if (finalIndex === null) {
    const wheelRotation = startWheelRotation + wheelOmega * t;
    finalIndex = pocketIndex(theta + wheelRotation, step);
  }

  return {
    samples,
    events,
    finalIndex: mod(finalIndex, POCKET_COUNT),
    duration: t,
    launchAngle,
    launchSpeed,
    sampleAt: (time) => sampleAt(samples, time),
  };
}

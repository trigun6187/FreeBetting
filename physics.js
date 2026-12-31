// Polar physics for a roulette ball on an American double-zero wheel.
//
// The model follows the motion described in the roulette physics literature:
// 1. The ball circles the fixed outer track opposite the rotor and loses energy
//    through quadratic drag and rolling/sliding friction.
// 2. When centrifugal support can no longer hold it on the inclined track
//    (Omega^2 <= (5/7)(g/R)tan(delta), about 2.76 rad/s on a 60 cm wheel), it
//    spirals down the bowl and strikes a stator deflector diamond.
// 3. The deflector collision gives the ball an inward kick and a small upward
//    bounce. It crosses the rotor, skips over low pocket frets while airborne,
//    then collides with frets as it settles into one pocket.
// 4. Collision events feed the click sounds; the final pocket is the result.

const TAU = Math.PI * 2;
const POCKET_COUNT = 38;
// A typical casino rotor starts at about 20 rpm: 20/60 rev/s * 2*pi = 2.094 rad/s,
// or 3.0 seconds per full turn. Cammegh's published RRS graph uses 20 rpm as the
// initial rotor speed; Eichberger measured 0.33 rps (~20 rpm) decaying to ~0.2 rps.
export const DEFAULT_WHEEL_OMEGA = 2.0944;

// Typical 60 cm casino wheel: R = 0.242 m, stator incline 14.75 deg.
// sqrt((5/7) * (g/R) * tan(delta)) = 2.76 rad/s.
const RIM_EXIT_OMEGA = 2.76;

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

// The bowl rises from the pocket rim at r=1.5 to the outer ball track. This is
// the visual slope in wheel.js: 0.09 units of rise over 0.34 radial units.
function bowlSurfaceHeight(radius) {
  return Math.max(0, (radius - 1.5) * (0.09 / 0.34));
}

export function simulateThrow(options = {}) {
  const rng = options.rng || Math.random;
  const reducedMotion = Boolean(options.reducedMotion);
  const startWheelRotation = Number(options.startWheelRotation) || 0;
  const wheelOmega = options.wheelOmega ?? DEFAULT_WHEEL_OMEGA;
  const step = TAU / POCKET_COUNT;
  const trackRadius = options.trackRadius ?? 1.75;
  const restRadius = options.restRadius ?? 1.16;
  const deflectorRadius = options.deflectorRadius ?? 1.62;
  const deflectorCount = options.deflectorCount ?? 8;
  const deflectorStep = TAU / deflectorCount;
  const deflectorKick = options.deflectorKick ?? 2.15;
  const deflectorKickJitter = options.deflectorKickJitter ?? 0.5;
  const deflectorLift = options.deflectorLift ?? 1.32;
  const deflectorLiftJitter = options.deflectorLiftJitter ?? 0.28;
  const dt = 1 / 120;

  // A dealer releases from roughly the same point on the table each spin. The
  // continuous rotor phase makes the pocket outcome uniform.
  const launchAngle = 0.62 + (rng() - 0.5) * 0.08;
  const launchSpeed = reducedMotion ? 11.0 + rng() * 1.0 : 12.0 + rng() * 4.5;
  const trackDrag = reducedMotion ? 0.11 : 0.022;
  const trackFriction = reducedMotion ? 1.0 : 0.12;
  const spiralAccel = 0.28;
  const pocketFriction = reducedMotion ? 2.2 : 0.5;
  const fretRestitution = 0.58;
  const floorRestitution = 0.4;
  const gravity = 6.5;
  const fretClearance = 0.06;

  let t = 0;
  let theta = launchAngle;
  let omega = launchSpeed;
  let r = trackRadius;
  let vr = 0;
  let height = bowlSurfaceHeight(trackRadius);
  let vy = 0;
  let phase = 'track';
  let u = omega + wheelOmega;
  let finalIndex = null;
  let lastPocketIndex = pocketIndex(theta + startWheelRotation, step);
  let lastDeflectorIndex = Math.floor(theta / deflectorStep);
  let lastTrackClickIndex = Math.floor(theta / (Math.PI / 2));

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

  for (let stepCount = 0; stepCount < 4200; stepCount += 1) {
    // Phase 1: the ball orbits on the inclined outer track. This uses the
    // quadratic drag + rolling friction form of the track equation.
    if (phase === 'track') {
      omega += (-trackDrag * omega * omega - trackFriction) * dt;
      if (omega <= RIM_EXIT_OMEGA) {
        phase = 'spiral';
        vr = -0.04;
      }
      height = bowlSurfaceHeight(r);
      theta += omega * dt;
    } else if (phase === 'spiral') {
      // Phase 2: after losing centrifugal support, the ball descends the
      // stator bowl and heads for the deflector diamonds.
      omega += (-trackDrag * omega * omega - trackFriction) * dt;
      vr -= spiralAccel * dt;
      r += vr * dt;
      height = bowlSurfaceHeight(r);
      theta += omega * dt;
      if (r <= deflectorRadius - 0.12) {
        // Fallback: if a diamond was missed by a hair, the next inaccessible
        // lip still gives the ball its inward and upward scatter.
        r = deflectorRadius;
        vr = -(deflectorKick + rng() * deflectorKickJitter);
        height = Math.max(height, 0.028);
        vy = deflectorLift + rng() * deflectorLiftJitter;
        events.push({ t, intensity: 0.95, kind: 'deflector' });
        phase = 'drop';
      }
    } else if (phase === 'drop') {
      // Phase 3: the diamond has kicked the ball inward. It crosses the rotor
      // while bouncing above the pocket ring.
      r += vr * dt;
      if (r <= restRadius) {
        r = restRadius;
        vr = 0;
        phase = 'pocket';
      }
      u = omega + wheelOmega;
      u *= Math.exp(-0.25 * dt);
      omega = u - wheelOmega;
      theta += omega * dt;
      vy -= gravity * dt;
      height += vy * dt;
      if (height <= 0) {
        height = 0;
        vy = vy < -0.2 ? -vy * 0.3 : 0;
      }
    } else if (phase === 'pocket') {
      // Phase 4: rotor contact. The ball can still skip on its remaining
      // bounce, then hits frets when it is low enough.
      r = restRadius;
      u *= Math.exp(-pocketFriction * dt);
      omega = u - wheelOmega;
      theta += omega * dt;
      vy -= gravity * dt;
      height += vy * dt;
      if (height <= 0) {
        height = 0;
        vy = vy < -0.2 ? -vy * floorRestitution : 0;
      }
      if (Math.abs(u) < 0.62 && height <= 0.002) phase = 'settle';
    } else if (phase === 'settle') {
      r = restRadius;
      height = 0;
      vy = 0;
      const wheelRotation = startWheelRotation + wheelOmega * t;
      const localAngle = theta + wheelRotation;
      const index = pocketIndex(localAngle, step);
      const center = -Math.PI / 2 + index * step + step / 2;
      const offset = wrapAngle(localAngle - center);
      u += (-offset * 52 - u * 10) * dt;
      omega = u - wheelOmega;
      theta += omega * dt;
      lastPocketIndex = index;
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

    // Soft click as the ball passes four reference points on the track.
    if (phase === 'track' || phase === 'spiral') {
      const clickIndex = Math.floor(theta / (Math.PI / 2));
      if (clickIndex !== lastTrackClickIndex) {
        lastTrackClickIndex = clickIndex;
        const ratio = Math.min(1, omega / launchSpeed);
        events.push({
          t,
          intensity: 0.08 + 0.18 * ratio,
          kind: 'track',
        });
      }
    }

    // Deflector strike: check angular crossing while the ball is inside the
    // annular diamond band on the stator.
    if (phase === 'spiral') {
      const deflectorIndex = Math.floor(theta / deflectorStep);
      const inDiamondBand = r <= deflectorRadius + 0.05
        && r >= deflectorRadius - 0.07;
      if (deflectorIndex !== lastDeflectorIndex) {
        lastDeflectorIndex = deflectorIndex;
        if (inDiamondBand) {
          events.push({ t, intensity: 0.98, kind: 'deflector' });
          vr = -(deflectorKick + rng() * deflectorKickJitter);
          omega = Math.max(0.75, omega * (0.55 + rng() * 0.35) + (rng() - 0.5) * 0.5);
          u = omega + wheelOmega;
          height = Math.max(height, 0.028);
          vy = deflectorLift + rng() * deflectorLiftJitter;
          phase = 'drop';
        }
      }
    }

    const wheelRotation = startWheelRotation + wheelOmega * t;
    const localAngle = theta + wheelRotation;
    const index = pocketIndex(localAngle, step);
    const canHitFret = phase === 'pocket' && height < fretClearance;

    if (canHitFret && index !== lastPocketIndex && Math.abs(u) > 0.06) {
      const impact = Math.min(1, Math.max(0.22, Math.abs(u) / 8.5));
      events.push({ t, intensity: impact, kind: 'fret' });
      const forward = index === (lastPocketIndex + 1) % POCKET_COUNT;
      const boundary = forward
        ? -Math.PI / 2 + index * step
        : -Math.PI / 2 + lastPocketIndex * step;
      const localSnap = forward ? boundary - 0.002 : boundary + 0.002;
      theta = localSnap - wheelRotation;
      u = -fretRestitution * u;
      omega = u - wheelOmega;
    } else {
      lastPocketIndex = index;
    }

    pushSample();

    if (t > (reducedMotion ? 4.5 : 20)) {
      const wheelRotation = startWheelRotation + wheelOmega * t;
      const localAngle = theta + wheelRotation;
      const index = pocketIndex(localAngle, step);
      const center = -Math.PI / 2 + index * step + step / 2;
      theta = center - wheelRotation;
      omega = -wheelOmega;
      u = 0;
      r = restRadius;
      height = 0;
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

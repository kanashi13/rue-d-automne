export type CameraMode = 'director' | 'follow' | 'street' | 'swing' | 'orbit';

export interface ChapterInfo {
  id: string;
  numeral: string;
  title: string;
  subtitle: string;
  startT: number;
  endT: number;
}

export const CHAPTERS: ChapterInfo[] = [
  {
    id: 'boulevard',
    numeral: 'I',
    title: 'Rue des Brumes',
    subtitle: 'Rain on cold stone. Neither of them hurried.',
    startT: 0.0,
    endT: 0.3,
  },
  {
    id: 'facades',
    numeral: 'II',
    title: 'Les Façades Silencieuses',
    subtitle: 'Only a few upper windows still kept the memory of warmth.',
    startT: 0.3,
    endT: 0.58,
  },
  {
    id: 'gates',
    numeral: 'III',
    title: 'La Grille du Parc',
    subtitle: 'Beyond the iron gates, the city yielded to wet leaves and silence.',
    startT: 0.58,
    endT: 0.84,
  },
  {
    id: 'swing',
    numeral: 'IV',
    title: 'La Balançoire',
    subtitle: 'An antique swing stirred in the evening air, almost unreal.',
    startT: 0.84,
    endT: 1.0,
  },
];

export const SWING_POSITION = { x: -4.2, y: 0, z: -41.5 } as const;
export const FOUNTAIN_POSITION = { x: 5.5, y: 0, z: -29.0 } as const;
export const PARK_GATE_Z = -18.0;

interface Waypoint {
  x: number;
  z: number;
}

const PATH_WAYPOINTS: Waypoint[] = [
  { x: 0.15, z: 22.0 },
  { x: -0.25, z: 12.0 },
  { x: -0.35, z: 2.0 },
  { x: 0.15, z: -9.5 },
  { x: 0.25, z: -18.0 }, // centered through park gate (x in [-3.2, 3.2])
  { x: 0.15, z: -26.0 },
  { x: -1.1, z: -32.8 },
  { x: -3.2, z: -37.2 }, // stop point looking toward swing at (-4.2, -41.5)
];

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

export function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export interface PathSample {
  x: number;
  z: number;
  yaw: number;
  speedFactor: number;
}

/**
 * Evaluates the couple's world position, facing yaw (radians, 0 = -Z forward),
 * and normalized walking speed factor [0..1] for progress t in [0..1].
 */
export function evaluatePathPoint(tRaw: number): PathSample {
  const t = clamp01(tRaw);
  const segCount = PATH_WAYPOINTS.length - 1;
  const scaled = t * segCount;
  const idx = Math.min(segCount - 1, Math.floor(scaled));
  const localT = scaled - idx;

  const p0 = PATH_WAYPOINTS[Math.max(0, idx - 1)];
  const p1 = PATH_WAYPOINTS[idx];
  const p2 = PATH_WAYPOINTS[Math.min(segCount, idx + 1)];
  const p3 = PATH_WAYPOINTS[Math.min(segCount, idx + 2)];

  const x = catmullRom(p0.x, p1.x, p2.x, p3.x, localT);
  const z = catmullRom(p0.z, p1.z, p2.z, p3.z, localT);

  // Tangent via small forward/backward sample
  const eps = 0.002;
  const tA = Math.max(0, t - eps);
  const tB = Math.min(1, t + eps);
  const pA = sampleRawSpline(tA);
  const pB = sampleRawSpline(tB);
  const dx = pB.x - pA.x;
  const dz = pB.z - pA.z;

  // Yaw where 0 means facing -Z (north) and +yaw rotates counter-clockwise around Y
  const yaw = Math.atan2(-dx, -dz);

  // Gentle arrival deceleration as the couple nears the antique swing (0.88 -> 0.985)
  const arrivalEase = 1 - smoothstep(0.88, 0.985, t);
  // Also slight gentle start ease at very beginning
  const startEase = 0.72 + 0.28 * smoothstep(0.0, 0.04, t);
  const speedFactor = t >= 0.985 ? 0 : arrivalEase * startEase;

  return { x, z, yaw, speedFactor };
}

function sampleRawSpline(t: number): Waypoint {
  const segCount = PATH_WAYPOINTS.length - 1;
  const scaled = t * segCount;
  const idx = Math.min(segCount - 1, Math.floor(scaled));
  const localT = scaled - idx;
  const p0 = PATH_WAYPOINTS[Math.max(0, idx - 1)];
  const p1 = PATH_WAYPOINTS[idx];
  const p2 = PATH_WAYPOINTS[Math.min(segCount, idx + 1)];
  const p3 = PATH_WAYPOINTS[Math.min(segCount, idx + 2)];
  return {
    x: catmullRom(p0.x, p1.x, p2.x, p3.x, localT),
    z: catmullRom(p0.z, p1.z, p2.z, p3.z, localT),
  };
}

export function getChapterForProgress(tRaw: number): ChapterInfo {
  const t = clamp01(tRaw);
  for (let i = CHAPTERS.length - 1; i >= 0; i--) {
    if (t >= CHAPTERS[i].startT) {
      return CHAPTERS[i];
    }
  }
  return CHAPTERS[0];
}

export interface WalkPose {
  leftHipPitch: number;
  rightHipPitch: number;
  leftKneePitch: number;
  rightKneePitch: number;
  leftShoulderPitch: number;
  rightShoulderPitch: number;
  pelvisBob: number;
  torsoRoll: number;
  torsoPitch: number;
  coatFlare: number;
  headYaw: number;
  headPitch: number;
}

/**
 * Generates an unhurried, melancholic walking cycle for a figure in a long coat.
 * When speedFactor drops to 0, smoothly settles into an observant resting posture.
 */
export function evaluateWalkCycle(
  phase: number,
  speedFactor: number,
  partnerSide: -1 | 1,
  elapsed: number,
): WalkPose {
  const amp = clamp01(speedFactor);
  const sL = Math.sin(phase);
  const sR = Math.sin(phase + Math.PI);

  const strideAmp = 0.34 * amp;
  const leftHipPitch = sL * strideAmp;
  const rightHipPitch = sR * strideAmp;

  // Knee bends primarily during swing-through (negative s -> backward/lift)
  const leftKneePitch = Math.max(0, -Math.cos(phase)) * 0.42 * amp;
  const rightKneePitch = Math.max(0, -Math.cos(phase + Math.PI)) * 0.42 * amp;

  // Opposite gentle arm swing; reduced for inner/umbrella arm
  const armAmp = 0.16 * amp;
  const leftShoulderPitch = sR * armAmp;
  const rightShoulderPitch = sL * armAmp;

  const pelvisBob = Math.abs(Math.sin(phase)) * 0.022 * amp + Math.sin(elapsed * 1.1) * 0.004;
  const torsoRoll = Math.cos(phase) * 0.022 * amp;
  const torsoPitch = 0.04 * amp + 0.018 * (1 - amp); // slight forward lean in wind, quiet tilt when still
  const coatFlare = 0.12 * amp + Math.abs(sL) * 0.08 * amp;

  // Occasional subtle turn of the head toward partner or upward at the swing
  const glance = Math.sin(elapsed * 0.32 + (partnerSide > 0 ? 0 : 1.4));
  const headYaw = partnerSide * (0.08 + 0.09 * Math.max(0, glance)) * (0.65 + 0.35 * (1 - amp));
  const headPitch = -0.05 * amp + 0.04 * Math.sin(elapsed * 0.45);

  return {
    leftHipPitch: leftHipPitch || 0,
    rightHipPitch: rightHipPitch || 0,
    leftKneePitch: leftKneePitch || 0,
    rightKneePitch: rightKneePitch || 0,
    leftShoulderPitch: leftShoulderPitch || 0,
    rightShoulderPitch: rightShoulderPitch || 0,
    pelvisBob: pelvisBob || 0,
    torsoRoll: torsoRoll || 0,
    torsoPitch: torsoPitch || 0,
    coatFlare: coatFlare || 0,
    headYaw: headYaw || 0,
    headPitch: headPitch || 0,
  };
}

export interface SwingState {
  angle: number;
  angularVelocity: number;
  impulseEnergy: number;
}

/**
 * Steps the antique iron swing pendulum with realistic damped harmonic motion
 * plus subtle autumn breeze excitation so it never goes dead-static.
 */
export function stepSwingPendulum(
  state: SwingState,
  dtRaw: number,
  elapsed: number,
  windStrength: number,
): SwingState {
  const dt = Math.min(0.05, Math.max(0.001, dtRaw));
  // Natural pendulum frequency omega = sqrt(g / L), L ~ 2.6m -> omega ~ 1.94 rad/s
  const omegaSq = 3.76;
  const damping = 0.22;
  // Gentle eerie irregular breeze gusts
  const breeze =
    (Math.sin(elapsed * 0.71) * 0.55 +
      Math.sin(elapsed * 1.43 + 1.2) * 0.3 +
      Math.cos(elapsed * 0.37) * 0.25) *
    0.16 *
    (0.45 + 0.75 * windStrength);

  const accel = -omegaSq * Math.sin(state.angle) - damping * state.angularVelocity + breeze;
  const nextVel = state.angularVelocity + accel * dt;
  const nextAngle = Math.max(-0.55, Math.min(0.55, state.angle + nextVel * dt));
  const nextEnergy = Math.max(0, state.impulseEnergy * Math.exp(-0.5 * dt));

  return {
    angle: nextAngle,
    angularVelocity: nextVel,
    impulseEnergy: nextEnergy,
  };
}

export interface CameraTarget {
  posX: number;
  posY: number;
  posZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
  fov: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Computes the choreographed camera position, lookAt point, and cinematic FOV
 * for any camera mode and narrative progress t in [0..1].
 */
export function evaluateCameraRig(
  mode: CameraMode,
  tRaw: number,
  elapsed: number,
): CameraTarget {
  const t = clamp01(tRaw);
  const couple = evaluatePathPoint(t);
  const forwardX = -Math.sin(couple.yaw);
  const forwardZ = -Math.cos(couple.yaw);
  const rightX = Math.cos(couple.yaw);
  const rightZ = -Math.sin(couple.yaw);

  // Subtle breathing/handheld drift (gentle, never nauseating)
  const driftX = Math.sin(elapsed * 0.35) * 0.08;
  const driftY = Math.cos(elapsed * 0.48) * 0.05;

  if (mode === 'follow') {
    return {
      posX: couple.x - forwardX * 4.4 + rightX * 1.15 + driftX,
      posY: 1.65 + driftY,
      posZ: couple.z - forwardZ * 4.4 + rightZ * 1.15,
      lookX: couple.x + forwardX * 3.5,
      lookY: 1.38,
      lookZ: couple.z + forwardZ * 3.5,
      fov: 42,
    };
  }

  if (mode === 'street') {
    // Low wide-angle architectural boulevard frame looking north down the wet cobblestones
    return {
      posX: 3.1 + driftX * 0.5,
      posY: 1.35 + driftY * 0.5,
      posZ: 24.5,
      lookX: couple.x * 0.4,
      lookY: 2.3,
      lookZ: Math.min(8, couple.z - 6),
      fov: 38,
    };
  }

  if (mode === 'swing') {
    // Quiet contemplative framing of both the standing/approaching couple and the antique swing
    return {
      posX: -7.4 + driftX * 0.5,
      posY: 1.64 + driftY * 0.5,
      posZ: -31.8,
      lookX: SWING_POSITION.x + 0.75,
      lookY: 1.48,
      lookZ: SWING_POSITION.z + 2.2,
      fov: 42,
    };
  }

  // 'director' (default): multi-act choreographed cinema cuts & sweeping dolly blends
  if (t < 0.3) {
    // Act I: Atmospheric 3/4 behind-and-side boulevard vista framing both facade rows, gaslights, & couple walking into the mist
    const u = smoothstep(0.0, 0.3, t);
    return {
      posX: lerp(2.15, 1.85, u) + driftX,
      posY: lerp(1.55, 1.72, u) + driftY,
      posZ: couple.z + lerp(5.4, 4.9, u),
      lookX: lerp(0.0, couple.x, 0.55),
      lookY: lerp(1.75, 1.55, u),
      lookZ: couple.z - 8.5,
      fov: 40,
    };
  }

  if (t < 0.58) {
    // Act II: Low front-3/4 reverse tracking shot showing faces under umbrella & lit upper European windows behind them
    const u = smoothstep(0.3, 0.58, t);
    return {
      posX: lerp(-2.4, -1.9, u) + driftX,
      posY: lerp(1.42, 1.58, u) + driftY,
      posZ: couple.z - lerp(5.6, 4.8, u),
      lookX: couple.x * 0.5,
      lookY: 1.52,
      lookZ: couple.z + 2.5,
      fov: 38,
    };
  }

  if (t < 0.84) {
    // Act III: Wide park-gate entrance shot as the couple passes through the open wrought-iron gates past the stone fountain
    const u = smoothstep(0.58, 0.84, t);
    return {
      posX: lerp(-3.6, -2.9, u) + driftX,
      posY: lerp(1.85, 1.58, u) + driftY,
      posZ: lerp(-12.2, -25.2, u),
      lookX: lerp(0.2, -0.6, u),
      lookY: 1.48,
      lookZ: lerp(-21.0, -34.0, u),
      fov: 41,
    };
  }

  // Act IV: Reverent wide-to-medium frame showing BOTH the couple approaching/pausing AND the swaying antique swing beneath the park gaslight
  const u = smoothstep(0.84, 1.0, t);
  return {
    posX: lerp(-4.9, -6.8, u) + driftX * 0.45,
    posY: lerp(1.74, 1.6, u) + driftY * 0.4,
    posZ: lerp(-27.4, -31.4, u),
    lookX: lerp(-1.75, -3.25, u),
    lookY: 1.48,
    lookZ: lerp(-36.2, -39.2, u),
    fov: lerp(44, 41, u),
  };
}

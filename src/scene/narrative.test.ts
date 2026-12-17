import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAPTERS,
  PARK_GATE_Z,
  SWING_POSITION,
  evaluateCameraRig,
  evaluatePathPoint,
  evaluateWalkCycle,
  getChapterForProgress,
  stepSwingPendulum,
} from './narrative';

test('path stays centered inside park gate opening and stops cleanly facing swing', () => {
  const start = evaluatePathPoint(0);
  assert.ok(start.speedFactor > 0.5, 'couple should begin walking smoothly');
  assert.ok(start.z > 18, 'couple starts south on cobblestone boulevard');

  // Find sample closest to PARK_GATE_Z
  let gateSample = start;
  let bestDist = Infinity;
  for (let i = 0; i <= 200; i++) {
    const s = evaluatePathPoint(i / 200);
    const d = Math.abs(s.z - PARK_GATE_Z);
    if (d < bestDist) {
      bestDist = d;
      gateSample = s;
    }
  }
  assert.ok(
    Math.abs(gateSample.x) < 2.2,
    `couple x=${gateSample.x} must pass well inside [-3.2, 3.2] park gates`,
  );

  const end = evaluatePathPoint(1);
  assert.equal(end.speedFactor, 0, 'couple comes to complete stillness at the antique swing');
  const distToSwing = Math.hypot(end.x - SWING_POSITION.x, end.z - SWING_POSITION.z);
  assert.ok(
    distToSwing > 2.5 && distToSwing < 6.0,
    `couple stops at respectful distance (${distToSwing.toFixed(2)}m) from swing`,
  );
});

test('chapters cover [0, 1] continuously without gaps', () => {
  assert.equal(CHAPTERS[0].startT, 0);
  assert.equal(CHAPTERS[CHAPTERS.length - 1].endT, 1);
  for (let i = 0; i < CHAPTERS.length - 1; i++) {
    assert.equal(CHAPTERS[i].endT, CHAPTERS[i + 1].startT);
  }
  assert.equal(getChapterForProgress(0.1).id, 'boulevard');
  assert.equal(getChapterForProgress(0.45).id, 'facades');
  assert.equal(getChapterForProgress(0.7).id, 'gates');
  assert.equal(getChapterForProgress(0.95).id, 'swing');
});

test('walk cycle limbs are anti-phase while walking and settle when still', () => {
  const stride = evaluateWalkCycle(Math.PI / 2, 1.0, 1, 2.0);
  assert.ok(
    Math.abs(stride.leftHipPitch + stride.rightHipPitch) < 1e-6,
    'left and right hips swing in opposite phase',
  );
  assert.ok(stride.leftHipPitch > 0.2, 'hip swings forward at phase pi/2');

  const still = evaluateWalkCycle(Math.PI / 2, 0.0, -1, 5.0);
  assert.equal(still.leftHipPitch, 0);
  assert.equal(still.rightHipPitch, 0);
  assert.equal(still.leftKneePitch, 0);
  assert.equal(still.coatFlare, 0);
});

test('antique swing pendulum remains bounded and responds to breeze', () => {
  let state = { angle: 0.25, angularVelocity: 0, impulseEnergy: 0.4 };
  for (let i = 0; i < 600; i++) {
    state = stepSwingPendulum(state, 1 / 60, i / 60, 0.5);
    assert.ok(Number.isFinite(state.angle), 'angle must remain finite');
    assert.ok(Math.abs(state.angle) <= 0.55, 'swing angle stays bounded');
  }
  assert.ok(state.impulseEnergy < 0.05, 'impulse energy decays over 10 seconds');
});

test('camera rig returns finite cinematic targets across all modes and acts', () => {
  const modes = ['director', 'follow', 'street', 'swing', 'orbit'] as const;
  for (const mode of modes) {
    for (const t of [0, 0.2, 0.45, 0.72, 0.96]) {
      const cam = evaluateCameraRig(mode, t, 4.2);
      assert.ok(
        Number.isFinite(cam.posX) &&
          Number.isFinite(cam.posY) &&
          Number.isFinite(cam.posZ) &&
          Number.isFinite(cam.lookX) &&
          Number.isFinite(cam.lookY) &&
          Number.isFinite(cam.lookZ),
      );
      assert.ok(cam.posY > 0.5, 'camera stays above ground');
      assert.ok(cam.fov >= 30 && cam.fov <= 55, 'cinematic focal length range');
    }
  }
});

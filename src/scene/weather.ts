import * as THREE from 'three';
import { SceneTextures } from './textures';

export interface WeatherSystem {
  group: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    focusX: number,
    focusZ: number,
    rainIntensity: number,
    windStrength: number,
    mistDensity: number,
  ) => void;
  dispose: () => void;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export function createWeatherSystem(textures: SceneTextures): WeatherSystem {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const rng = seededRandom(8429);

  // =========================================================================
  // 1. RAIN STREAKS (Wrapping 28m x 14m x 28m box around focus point)
  // =========================================================================
  const rainCount = 1700;
  const rainPositions = new Float32Array(rainCount * 6);
  const rainSeeds = new Float32Array(rainCount * 4); // xOffset, y, zOffset, speed
  const rainSpan = 28;
  const rainHeight = 14;

  for (let i = 0; i < rainCount; i++) {
    const rx = (rng() - 0.5) * rainSpan;
    const ry = rng() * rainHeight;
    const rz = (rng() - 0.5) * rainSpan;
    const spd = 11.5 + rng() * 5.0;

    rainSeeds[i * 4 + 0] = rx;
    rainSeeds[i * 4 + 1] = ry;
    rainSeeds[i * 4 + 2] = rz;
    rainSeeds[i * 4 + 3] = spd;

    rainPositions[i * 6 + 0] = rx;
    rainPositions[i * 6 + 1] = ry;
    rainPositions[i * 6 + 2] = rz;
    rainPositions[i * 6 + 3] = rx;
    rainPositions[i * 6 + 4] = ry + 0.42;
    rainPositions[i * 6 + 5] = rz;
  }

  const rainGeo = new THREE.BufferGeometry();
  const rainAttr = new THREE.BufferAttribute(rainPositions, 3);
  rainGeo.setAttribute('position', rainAttr);
  geometries.push(rainGeo);

  const rainMat = new THREE.LineBasicMaterial({
    color: 0xaab9cc,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });
  materials.push(rainMat);

  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  group.add(rainLines);

  // =========================================================================
  // 2. WET GROUND SPLASH RIPPLES (InstancedMesh)
  // =========================================================================
  const rippleCount = 80;
  const rippleGeo = new THREE.RingGeometry(0.035, 0.055, 16);
  rippleGeo.rotateX(-Math.PI / 2);
  geometries.push(rippleGeo);

  const rippleMat = new THREE.MeshBasicMaterial({
    color: 0x9aaec4,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  materials.push(rippleMat);

  const ripples = new THREE.InstancedMesh(rippleGeo, rippleMat, rippleCount);
  ripples.frustumCulled = false;
  const rippleData = new Float32Array(rippleCount * 4); // xOff, zOff, phase, speed
  for (let i = 0; i < rippleCount; i++) {
    rippleData[i * 4 + 0] = (rng() - 0.5) * 18;
    rippleData[i * 4 + 1] = (rng() - 0.5) * 20;
    rippleData[i * 4 + 2] = rng();
    rippleData[i * 4 + 3] = 1.4 + rng() * 1.1;
  }
  group.add(ripples);

  // =========================================================================
  // 3. FALLING AUTUMN LEAVES (InstancedMesh)
  // =========================================================================
  const leafCount = 210;
  const leafGeo = new THREE.PlaneGeometry(0.14, 0.14);
  geometries.push(leafGeo);

  const leafMat = new THREE.MeshStandardMaterial({
    map: textures.leafMap,
    color: 0xffffff,
    alphaTest: 0.25,
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0.02,
  });
  materials.push(leafMat);

  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  leaves.frustumCulled = false;

  const leafPalette = [0x8c4e24, 0xa86b2d, 0x6b3a1d, 0xb88035, 0x542e1a];
  const leafData = new Float32Array(leafCount * 6); // xOff, y, zOff, phase, fallSpeed, scale
  for (let i = 0; i < leafCount; i++) {
    leafData[i * 6 + 0] = (rng() - 0.5) * 24;
    leafData[i * 6 + 1] = 0.2 + rng() * 9.5;
    leafData[i * 6 + 2] = (rng() - 0.5) * 28;
    leafData[i * 6 + 3] = rng() * Math.PI * 2;
    leafData[i * 6 + 4] = 0.45 + rng() * 0.48;
    leafData[i * 6 + 5] = 0.75 + rng() * 0.65;

    _color.setHex(leafPalette[Math.floor(rng() * leafPalette.length)]);
    leaves.setColorAt(i, _color);
  }
  if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
  group.add(leaves);

  // =========================================================================
  // 4. DRIFTING LOW AUTUMN MIST WISPS
  // =========================================================================
  const mistMat = new THREE.SpriteMaterial({
    map: textures.haloMap,
    color: 0x66778a,
    transparent: true,
    opacity: 0.075,
    depthWrite: false,
  });
  materials.push(mistMat);

  const mistSprites: { sprite: THREE.Sprite; baseX: number; baseZ: number; phase: number }[] = [];
  for (let i = 0; i < 14; i++) {
    const sp = new THREE.Sprite(mistMat);
    const bx = (rng() - 0.5) * 16;
    const bz = 18 - i * 4.8;
    sp.position.set(bx, 0.7 + rng() * 0.6, bz);
    const sc = 8.5 + rng() * 6.0;
    sp.scale.set(sc * 1.6, sc * 0.42, 1);
    group.add(sp);
    mistSprites.push({ sprite: sp, baseX: bx, baseZ: bz, phase: rng() * Math.PI * 2 });
  }

  return {
    group,
    update: (dt, elapsed, focusX, focusZ, rainIntensity, windStrength, mistDensity) => {
      const clampedDt = Math.min(0.05, Math.max(0.001, dt));
      const slantX = (0.09 + windStrength * 0.14);
      const slantZ = 0.05;

      rainMat.opacity = 0.08 + rainIntensity * 0.28;
      const activeSpeedScale = 0.75 + rainIntensity * 0.45;

      // Update rain streaks
      const posArr = rainAttr.array as Float32Array;
      for (let i = 0; i < rainCount; i++) {
        const si = i * 4;
        let rx = rainSeeds[si + 0];
        let ry = rainSeeds[si + 1];
        let rz = rainSeeds[si + 2];
        const spd = rainSeeds[si + 3] * activeSpeedScale;

        ry -= spd * clampedDt;
        rx += slantX * spd * clampedDt * 0.4;
        if (ry < 0.05) {
          ry += rainHeight;
          rx = ((rx + rainSpan * 0.5) % rainSpan) - rainSpan * 0.5;
        }
        if (rx > rainSpan * 0.5) rx -= rainSpan;

        rainSeeds[si + 0] = rx;
        rainSeeds[si + 1] = ry;

        const wx = focusX + rx;
        const wz = focusZ + rz;
        const pi = i * 6;
        posArr[pi + 0] = wx;
        posArr[pi + 1] = ry;
        posArr[pi + 2] = wz;
        posArr[pi + 3] = wx - slantX * 0.46;
        posArr[pi + 4] = ry + 0.44;
        posArr[pi + 5] = wz - slantZ * 0.46;
      }
      rainAttr.needsUpdate = true;

      // Update puddle ripples
      rippleMat.opacity = 0.06 + rainIntensity * 0.24;
      for (let i = 0; i < rippleCount; i++) {
        const ri = i * 4;
        let phase = rippleData[ri + 2] + rippleData[ri + 3] * clampedDt * (0.6 + rainIntensity * 0.7);
        if (phase > 1) phase -= 1;
        rippleData[ri + 2] = phase;

        const sc = 0.4 + phase * 3.1;
        _dummy.position.set(focusX + rippleData[ri + 0], 0.028, focusZ + rippleData[ri + 1]);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(sc, 1, sc);
        _dummy.updateMatrix();
        ripples.setMatrixAt(i, _dummy.matrix);
      }
      ripples.instanceMatrix.needsUpdate = true;

      // Update falling autumn leaves
      const windX = 0.45 + windStrength * 1.15;
      for (let i = 0; i < leafCount; i++) {
        const li = i * 6;
        let lx = leafData[li + 0];
        let ly = leafData[li + 1];
        let lz = leafData[li + 2];
        const ph = leafData[li + 3];
        const fSpd = leafData[li + 4];
        const sc = leafData[li + 5];

        ly -= fSpd * clampedDt;
        lx += (windX + Math.sin(elapsed * 1.4 + ph) * 0.65) * clampedDt;
        lz += Math.cos(elapsed * 1.1 + ph) * 0.35 * clampedDt;

        if (ly < 0.04) {
          ly = 8.5 + (i % 5) * 0.5;
          lx = ((lx + 12) % 24) - 12;
        }
        if (lx > 12) lx -= 24;

        leafData[li + 0] = lx;
        leafData[li + 1] = ly;
        leafData[li + 2] = lz;

        _dummy.position.set(focusX + lx, ly, focusZ + lz);
        _dummy.rotation.set(
          elapsed * 1.8 + ph,
          elapsed * 1.3 + ph * 0.7,
          Math.sin(elapsed * 2.1 + ph) * 0.8,
        );
        _dummy.scale.setScalar(sc);
        _dummy.updateMatrix();
        leaves.setMatrixAt(i, _dummy.matrix);
      }
      leaves.instanceMatrix.needsUpdate = true;

      // Drift mist softly
      mistMat.opacity = 0.03 + mistDensity * 0.075;
      for (const m of mistSprites) {
        m.sprite.position.x = m.baseX + Math.sin(elapsed * 0.14 + m.phase) * 2.2;
      }
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

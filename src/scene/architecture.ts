import * as THREE from 'three';
import { FOUNTAIN_POSITION, PARK_GATE_Z, SWING_POSITION } from './narrative';
import { SceneTextures } from './textures';

export interface CityParkScene {
  group: THREE.Group;
  swingPivot: THREE.Group;
  swingHitTarget: THREE.Mesh;
  lanternHalos: THREE.Sprite[];
  lanternCones: THREE.Mesh[];
  heroLights: THREE.PointLight[];
  updateAtmosphere: (elapsed: number, lanternGlow: number) => void;
  dispose: () => void;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createCityAndPark(
  textures: SceneTextures,
  isSoftwareGl: boolean,
): CityParkScene {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const lanternHalos: THREE.Sprite[] = [];
  const lanternCones: THREE.Mesh[] = [];
  const heroLights: THREE.PointLight[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // --- Shared Calibrated PBR Materials ---
  const cobbleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.cobbleMap,
      bumpMap: textures.cobbleBump,
      bumpScale: 0.045,
      roughnessMap: textures.cobbleRoughness,
      roughness: 0.85,
      metalness: 0.08,
      envMapIntensity: 0.52,
    }),
  );

  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.sidewalkMap,
      roughnessMap: textures.sidewalkRoughness,
      roughness: 0.65,
      metalness: 0.08,
      envMapIntensity: 1.0,
    }),
  );

  const stoneTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x353942,
      roughness: 0.84,
      metalness: 0.04,
    }),
  );

  const facadeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.facadeMap,
      bumpMap: textures.facadeBump,
      bumpScale: 0.035,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );

  const slateRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a2029,
      roughness: 0.42, // rain-wet slate roof
      metalness: 0.15,
    }),
  );

  const castIronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x15181d,
      roughness: 0.44,
      metalness: 0.78,
    }),
  );

  const darkGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b0f17,
      roughness: 0.14,
      metalness: 0.25,
      envMapIntensity: 1.2,
    }),
  );

  const warmWindowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.windowGlowMap,
      emissive: new THREE.Color(0xe69f54),
      emissiveMap: textures.windowGlowMap,
      emissiveIntensity: 0.92,
      roughness: 0.2,
      metalness: 0.08,
    }),
  );

  const lanternCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffd599,
    }),
  );

  const agedOakMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a1e16,
      roughness: 0.78,
      metalness: 0.04,
    }),
  );

  const lawnMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.lawnMap,
      roughness: 0.92,
      metalness: 0.02,
    }),
  );

  const gravelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.gravelMap,
      roughness: 0.62,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );

  const barkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.barkMap,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );

  const contactShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );

  const haloSpriteMat = trackMat(
    new THREE.SpriteMaterial({
      map: textures.haloMap,
      color: 0xffcc88,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  const lightConeMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uGlow: { value: 1.0 },
        uColor: { value: new THREE.Color(0xffc278) },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vNormalView = normalize(normalMatrix * normal);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mvPos.xyz;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uGlow;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          float facing = abs(dot(normalize(vNormalView), normalize(vViewPos)));
          float edgeFade = pow(facing, 2.35);
          float vertFade = smoothstep(0.0, 0.78, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
          float mist = 0.86 + 0.14 * sin(vUv.y * 7.5 - uTime * 0.85 + vUv.x * 6.2831);
          float alpha = edgeFade * vertFade * mist * 0.15 * uGlow;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  const groundPoolMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.haloMap,
      color: 0xe89946,
      transparent: true,
      opacity: 0.15,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  const roadPuddleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x04070c,
      alphaMap: textures.puddleMaskMap,
      transparent: true,
      opacity: 0.68,
      roughness: 0.1,
      metalness: 0.14,
      envMapIntensity: 0.14,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );

  // =========================================================================
  // 1. GROUND PLANES (Boulevard Cobblestones, Sidewalks, Park Lawn & Path)
  // =========================================================================

  // Extended dark earth base beyond playable zone so horizon has zero cutoff
  const outerGroundGeo = trackGeo(new THREE.PlaneGeometry(240, 240));
  const outerGround = new THREE.Mesh(outerGroundGeo, lawnMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.set(0, -0.02, -30);
  outerGround.receiveShadow = true;
  group.add(outerGround);

  // Boulevard wet cobblestone carriageway (z from +34 to -18)
  const streetGeo = trackGeo(new THREE.PlaneGeometry(10.4, 52));
  const street = new THREE.Mesh(streetGeo, cobbleMat);
  street.rotation.x = -Math.PI / 2;
  street.position.set(0, 0.0, 8);
  street.receiveShadow = true;
  group.add(street);

  // Left & Right raised granite sidewalks + curbs
  const sidewalkGeo = trackGeo(new THREE.BoxGeometry(5.6, 0.16, 52));
  const curbGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.18, 52));

  for (const side of [-1, 1] as const) {
    const sw = new THREE.Mesh(sidewalkGeo, sidewalkMat);
    sw.position.set(side * 8.0, 0.06, 8);
    sw.receiveShadow = true;
    group.add(sw);

    const curb = new THREE.Mesh(curbGeo, stoneTrimMat);
    curb.position.set(side * 5.24, 0.07, 8);
    curb.receiveShadow = true;
    group.add(curb);
  }

  // Organic feathered rainwater puddles along the cobblestone street
  const puddleSpots: [number, number, number, number, number][] = [
    [-2.3, 15.8, 3.6, 2.3, 0.22],
    [2.5, 8.2, 4.1, 2.5, -0.35],
    [-1.7, 0.6, 3.5, 2.2, 0.4],
    [1.8, -9.2, 3.9, 2.6, -0.2],
  ];
  const puddlePlaneGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  for (const [px, pz, sx, sz, rot] of puddleSpots) {
    const pool = new THREE.Mesh(puddlePlaneGeo, roadPuddleMat);
    pool.rotation.x = -Math.PI / 2;
    pool.rotation.z = rot;
    pool.position.set(px, pz < -18 ? 0.029 : 0.012, pz);
    pool.scale.set(sx, sz, 1);
    group.add(pool);
  }

  // Cast-iron street bollards lining the granite curbs
  const bollardGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.075, 0.72, 10));
  const bollardBallGeo = trackGeo(new THREE.SphereGeometry(0.072, 10, 10));
  for (let bz = 26; bz >= -14; bz -= 8) {
    for (const side of [-1, 1] as const) {
      const bPost = new THREE.Mesh(bollardGeo, castIronMat);
      bPost.position.set(side * 5.05, 0.42, bz);
      bPost.castShadow = true;
      group.add(bPost);
      const bCap = new THREE.Mesh(bollardBallGeo, castIronMat);
      bCap.position.set(side * 5.05, 0.81, bz);
      group.add(bCap);
    }
  }

  // Park curving wet gravel promenade (z from -18 to -46)
  const pathPoints = [
    new THREE.Vector3(0.2, 0.02, -16.5),
    new THREE.Vector3(0.15, 0.02, -23.0),
    new THREE.Vector3(-0.35, 0.02, -29.5),
    new THREE.Vector3(-2.1, 0.02, -35.5),
    new THREE.Vector3(-4.0, 0.02, -41.5),
    new THREE.Vector3(-4.8, 0.02, -48.0),
  ];
  const pathCurve = new THREE.CatmullRomCurve3(pathPoints);
  const pathSegments = 48;
  const pathWidth = 4.2;
  const pathGeo = new THREE.BufferGeometry();
  const pathVerts: number[] = [];
  const pathUvs: number[] = [];
  const pathIndices: number[] = [];

  for (let i = 0; i <= pathSegments; i++) {
    const u = i / pathSegments;
    const pt = pathCurve.getPoint(u);
    const tan = pathCurve.getTangent(u);
    const nx = -tan.z;
    const nz = tan.x;
    const len = Math.hypot(nx, nz) || 1;
    const halfW = (pathWidth * (0.95 + 0.15 * Math.sin(u * Math.PI))) * 0.5;
    pathVerts.push(
      pt.x + (nx / len) * halfW,
      0.022,
      pt.z + (nz / len) * halfW,
      pt.x - (nx / len) * halfW,
      0.022,
      pt.z - (nz / len) * halfW,
    );
    pathUvs.push(0, u * 6, 1, u * 6);
    if (i < pathSegments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      pathIndices.push(a, c, b, b, c, d);
    }
  }
  pathGeo.setAttribute('position', new THREE.Float32BufferAttribute(pathVerts, 3));
  pathGeo.setAttribute('uv', new THREE.Float32BufferAttribute(pathUvs, 2));
  pathGeo.setIndex(pathIndices);
  pathGeo.computeVertexNormals();
  trackGeo(pathGeo);

  const parkPathMesh = new THREE.Mesh(pathGeo, gravelMat);
  parkPathMesh.receiveShadow = true;
  group.add(parkPathMesh);

  // =========================================================================
  // 2. SILENT EUROPEAN ARCHITECTURE (Townhouses flanking the Boulevard)
  // =========================================================================
  const rng = seededRandom(1912);
  const windowGeo = trackGeo(new THREE.BoxGeometry(1.15, 2.2, 0.12));
  const sillGeo = trackGeo(new THREE.BoxGeometry(1.36, 0.12, 0.22));
  const balconyDeckGeo = trackGeo(new THREE.BoxGeometry(1.65, 0.08, 0.48));
  const balconyRailGeo = trackGeo(new THREE.BoxGeometry(1.65, 0.72, 0.04));
  const doorGeo = trackGeo(new THREE.BoxGeometry(1.5, 2.9, 0.16));
  const chimneyGeo = trackGeo(new THREE.BoxGeometry(0.65, 1.8, 0.65));

  const buildTownhouse = (
    x: number,
    z: number,
    facingSign: 1 | -1,
    width: number,
    depth: number,
    floors: number,
    litMask: number,
  ) => {
    const house = new THREE.Group();
    const floorH = 3.35;
    const wallH = floors * floorH;

    // Main limestone mass
    const bodyGeo = trackGeo(new THREE.BoxGeometry(depth, wallH, width));
    const body = new THREE.Mesh(bodyGeo, facadeMat);
    body.position.set(0, wallH * 0.5, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    house.add(body);

    // Rusticated ground plinth + cornice ledges
    const plinthGeo = trackGeo(new THREE.BoxGeometry(depth + 0.18, 0.9, width + 0.08));
    const plinth = new THREE.Mesh(plinthGeo, stoneTrimMat);
    plinth.position.set(0, 0.45, 0);
    house.add(plinth);

    const corniceGeo = trackGeo(new THREE.BoxGeometry(depth + 0.45, 0.36, width + 0.2));
    const cornice = new THREE.Mesh(corniceGeo, stoneTrimMat);
    cornice.position.set(0, wallH + 0.12, 0);
    house.add(cornice);

    // Mansard slate roof (tapered prism via CylinderGeometry 4-sided rotated 45deg)
    const mansardH = 2.8;
    const roofGeo = trackGeo(
      new THREE.CylinderGeometry(
        Math.min(depth, width) * 0.46,
        Math.max(depth, width) * 0.68,
        mansardH,
        4,
      ),
    );
    const roof = new THREE.Mesh(roofGeo, slateRoofMat);
    roof.position.set(0, wallH + mansardH * 0.5 + 0.2, 0);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(depth / Math.max(depth, width), 1, width / Math.max(depth, width));
    house.add(roof);

    // Chimneys & Mansard Dormer Windows
    const ch1 = new THREE.Mesh(chimneyGeo, stoneTrimMat);
    ch1.position.set(0, wallH + mansardH + 0.6, width * 0.24);
    house.add(ch1);

    const dormerGeo = trackGeo(new THREE.BoxGeometry(1.1, 1.35, 1.15));
    const dormerCapGeo = trackGeo(new THREE.ConeGeometry(0.85, 0.65, 4));
    for (const dz of [-width * 0.24, width * 0.24]) {
      const dormer = new THREE.Mesh(dormerGeo, stoneTrimMat);
      dormer.position.set(facingSign * (depth * 0.34), wallH + 1.15, dz);
      house.add(dormer);
      const dCap = new THREE.Mesh(dormerCapGeo, slateRoofMat);
      dCap.rotation.y = Math.PI / 4;
      dCap.position.set(facingSign * (depth * 0.34), wallH + 2.12, dz);
      house.add(dCap);
    }

    // Windows & Juliet balconies along street-facing facade
    const faceX = facingSign * (depth * 0.5 + 0.04);
    const bays = Math.max(2, Math.floor(width / 2.6));
    const baySpacing = width / (bays + 0.4);
    const mullionVGeo = trackGeo(new THREE.BoxGeometry(0.05, 2.18, 0.14));
    const mullionHGeo = trackGeo(new THREE.BoxGeometry(1.14, 0.05, 0.14));

    for (let f = 0; f < floors; f++) {
      const wy = 1.85 + f * floorH;
      for (let b = 0; b < bays; b++) {
        const wz = (b - (bays - 1) * 0.5) * baySpacing;
        if (f === 0 && b === Math.floor(bays / 2)) {
          // Ground floor heavy arched timber entrance
          const door = new THREE.Mesh(doorGeo, agedOakMat);
          door.rotation.y = Math.PI / 2;
          door.position.set(faceX, 1.45, wz);
          house.add(door);
          continue;
        }
        const bit = f * 4 + b;
        const isLit = ((litMask >> bit) & 1) === 1 && f >= 1;
        const win = new THREE.Mesh(windowGeo, isLit ? warmWindowMat : darkGlassMat);
        win.rotation.y = Math.PI / 2;
        win.position.set(faceX, wy, wz);
        house.add(win);

        if (!isLit) {
          const mv = new THREE.Mesh(mullionVGeo, castIronMat);
          mv.rotation.y = Math.PI / 2;
          mv.position.set(faceX + facingSign * 0.02, wy, wz);
          house.add(mv);
          const mh = new THREE.Mesh(mullionHGeo, castIronMat);
          mh.rotation.y = Math.PI / 2;
          mh.position.set(faceX + facingSign * 0.02, wy + 0.15, wz);
          house.add(mh);
        }

        // Stone lintel & sill
        const lintel = new THREE.Mesh(sillGeo, stoneTrimMat);
        lintel.rotation.y = Math.PI / 2;
        lintel.position.set(faceX + facingSign * 0.05, wy + 1.15, wz);
        house.add(lintel);

        const sill = new THREE.Mesh(sillGeo, stoneTrimMat);
        sill.rotation.y = Math.PI / 2;
        sill.position.set(faceX + facingSign * 0.05, wy - 1.12, wz);
        house.add(sill);

        if (f === 1 || f === 2) {
          const deck = new THREE.Mesh(balconyDeckGeo, stoneTrimMat);
          deck.rotation.y = Math.PI / 2;
          deck.position.set(faceX + facingSign * 0.16, wy - 1.16, wz);
          house.add(deck);

          const rail = new THREE.Mesh(balconyRailGeo, castIronMat);
          rail.rotation.y = Math.PI / 2;
          rail.position.set(faceX + facingSign * 0.36, wy - 0.78, wz);
          house.add(rail);
        }
      }
    }

    house.position.set(x, 0, z);
    group.add(house);
  };

  // Place continuous European boulevard blocks along both sides (z from +28 down to -16)
  const blockSpecs = [
    { z: 25.0, w: 9.2, floors: 4, litL: 0b0010_0000_0000, litR: 0b0000_0100_0000 },
    { z: 15.6, w: 9.4, floors: 3, litL: 0b0000_0001_0000, litR: 0b0001_0000_0000 },
    { z: 6.2, w: 9.2, floors: 4, litL: 0b0100_0000_0000, litR: 0b0000_0010_0000 },
    { z: -3.2, w: 9.4, floors: 4, litL: 0b0000_0000_0000, litR: 0b0010_0000_0000 },
    { z: -12.6, w: 9.2, floors: 3, litL: 0b0001_0000_0000, litR: 0b0000_0000_0000 },
  ];

  for (const blk of blockSpecs) {
    buildTownhouse(-14.6, blk.z, 1, blk.w, 8.2, blk.floors, blk.litL);
    buildTownhouse(14.6, blk.z, -1, blk.w, 8.2, blk.floors === 4 ? 3 : 4, blk.litR);
  }

  // =========================================================================
  // 3. ORNATE GAS STREETLAMPS (Street, Gate, and Antique Swing)
  // =========================================================================
  const postProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.22, 0.14),
    new THREE.Vector2(0.14, 0.24),
    new THREE.Vector2(0.13, 0.85),
    new THREE.Vector2(0.08, 0.96),
    new THREE.Vector2(0.065, 3.3),
    new THREE.Vector2(0.13, 3.4),
    new THREE.Vector2(0.05, 3.48),
  ];
  const lampPostGeo = trackGeo(new THREE.LatheGeometry(postProfile, 12));
  const lanternGlassGeo = trackGeo(new THREE.CylinderGeometry(0.19, 0.13, 0.42, 6));
  const lanternCapGeo = trackGeo(new THREE.ConeGeometry(0.24, 0.24, 6));
  const lampShadowGeo = trackGeo(new THREE.CircleGeometry(0.65, 20));

  const lightConeGeo = trackGeo(new THREE.ConeGeometry(2.35, 3.65, 18, 1, true));

  const groundPoolGeo = trackGeo(new THREE.PlaneGeometry(5.8, 5.8));

  const addGasStreetlamp = (x: number, z: number, addPointLight: boolean, intensity = 5.0) => {
    const lamp = new THREE.Group();
    lamp.position.set(x, 0, z);

    const shadow = new THREE.Mesh(lampShadowGeo, contactShadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    lamp.add(shadow);

    const groundPool = new THREE.Mesh(groundPoolGeo, groundPoolMat);
    groundPool.rotation.x = -Math.PI / 2;
    groundPool.position.y = Math.abs(x) > 5.3 && z > -18 ? 0.145 : 0.026;
    lamp.add(groundPool);

    const post = new THREE.Mesh(lampPostGeo, castIronMat);
    post.castShadow = true;
    lamp.add(post);

    const glass = new THREE.Mesh(lanternGlassGeo, lanternCoreMat);
    glass.position.y = 3.69;
    lamp.add(glass);

    const cap = new THREE.Mesh(lanternCapGeo, castIronMat);
    cap.position.y = 4.01;
    lamp.add(cap);

    const halo = new THREE.Sprite(haloSpriteMat);
    halo.position.set(0, 3.7, 0);
    halo.scale.set(3.4, 3.4, 1);
    lamp.add(halo);
    lanternHalos.push(halo);

    // Misty volumetric-style light cone spilling beneath the lantern
    const cone = new THREE.Mesh(lightConeGeo, lightConeMat);
    cone.position.y = 1.82;
    lamp.add(cone);
    lanternCones.push(cone);

    if (addPointLight) {
      const pt = new THREE.PointLight(0xffa64d, intensity, 16, 1.9);
      pt.position.set(0, 3.65, 0);
      lamp.add(pt);
      heroLights.push(pt);
    }

    group.add(lamp);
  };

  // Boulevard streetlamps (4 hero PointLights total across entire world for clean GPU/software-WebGL perf)
  addGasStreetlamp(-5.6, 17.5, true, 4.9);
  addGasStreetlamp(5.6, 5.5, true, 4.8);
  addGasStreetlamp(-5.6, -6.5, false);
  addGasStreetlamp(5.6, -15.5, false);
  // Gate lantern light
  addGasStreetlamp(-3.8, PARK_GATE_Z + 1.2, true, 4.8);
  // Park path lantern (emissive halo only)
  addGasStreetlamp(2.9, -28.0, false);
  // Hero lamp beside the Antique Swing
  addGasStreetlamp(SWING_POSITION.x - 2.9, SWING_POSITION.z + 1.2, true, 5.4);

  // =========================================================================
  // 4. PARK BOUNDARY WALLS & OPEN WROUGHT-IRON GATES (z = -18)
  // =========================================================================
  const pierGeo = trackGeo(new THREE.BoxGeometry(0.95, 3.3, 0.95));
  const pierCapGeo = trackGeo(new THREE.BoxGeometry(1.12, 0.24, 1.12));
  const finialGeo = trackGeo(new THREE.SphereGeometry(0.24, 12, 10));

  for (const side of [-1, 1] as const) {
    const pier = new THREE.Mesh(pierGeo, facadeMat);
    pier.position.set(side * 3.25, 1.65, PARK_GATE_Z);
    pier.castShadow = true;
    pier.receiveShadow = true;
    group.add(pier);

    const cap = new THREE.Mesh(pierCapGeo, stoneTrimMat);
    cap.position.set(side * 3.25, 3.38, PARK_GATE_Z);
    group.add(cap);

    const finial = new THREE.Mesh(finialGeo, stoneTrimMat);
    finial.position.set(side * 3.25, 3.72, PARK_GATE_Z);
    group.add(finial);

    // Low stone parapet extending laterally
    const parapetGeo = trackGeo(new THREE.BoxGeometry(20, 0.72, 0.45));
    const parapet = new THREE.Mesh(parapetGeo, facadeMat);
    parapet.position.set(side * 13.7, 0.36, PARK_GATE_Z);
    parapet.receiveShadow = true;
    group.add(parapet);

    // Top iron rail
    const topRailGeo = trackGeo(new THREE.BoxGeometry(20, 0.06, 0.08));
    const topRail = new THREE.Mesh(topRailGeo, castIronMat);
    topRail.position.set(side * 13.7, 2.25, PARK_GATE_Z);
    group.add(topRail);
  }

  // Instanced wrought-iron fence pickets along both parapets
  const picketGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 1.65, 6));
  const picketCount = 110;
  const pickets = new THREE.InstancedMesh(picketGeo, castIronMat, picketCount);
  const dummy = new THREE.Object3D();
  let pIdx = 0;
  for (let i = 0; i < 55; i++) {
    const offset = 4.0 + i * 0.35;
    dummy.position.set(-offset, 1.5, PARK_GATE_Z);
    dummy.updateMatrix();
    pickets.setMatrixAt(pIdx++, dummy.matrix);

    dummy.position.set(offset, 1.5, PARK_GATE_Z);
    dummy.updateMatrix();
    pickets.setMatrixAt(pIdx++, dummy.matrix);
  }
  pickets.computeBoundingSphere();
  group.add(pickets);

  // Open wrought-iron double gates angled inward into the park
  const buildGateLeaf = (hingeX: number, dir: 1 | -1, openAngle: number) => {
    const leaf = new THREE.Group();
    leaf.position.set(hingeX, 0, PARK_GATE_Z);
    leaf.rotation.y = openAngle;

    const frameW = 2.65;
    const postV = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 2.65, 8)),
      castIronMat,
    );
    postV.position.set(dir * 0.06, 1.35, 0);
    leaf.add(postV);

    const hBarGeo = trackGeo(new THREE.BoxGeometry(frameW, 0.055, 0.055));
    for (const barY of [0.35, 1.45, 2.45]) {
      const bar = new THREE.Mesh(hBarGeo, castIronMat);
      bar.position.set(dir * (frameW * 0.5), barY, 0);
      leaf.add(bar);
    }

    const barVGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 2.4, 6));
    for (let k = 1; k <= 8; k++) {
      const bar = new THREE.Mesh(barVGeo, castIronMat);
      bar.position.set(dir * (k * (frameW / 9)), 1.35, 0);
      leaf.add(bar);
    }

    group.add(leaf);
  };

  buildGateLeaf(-2.75, 1, -0.95);
  buildGateLeaf(2.75, -1, 0.95);

  // Ornate wrought-iron overhead park arch spanning the gate piers
  const archGeo = trackGeo(new THREE.TorusGeometry(3.25, 0.045, 8, 28, Math.PI));
  const gateArch = new THREE.Mesh(archGeo, castIronMat);
  gateArch.position.set(0, 3.2, PARK_GATE_Z);
  group.add(gateArch);

  const archLantern = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.18, 0)), lanternCoreMat);
  archLantern.position.set(0, 6.18, PARK_GATE_Z);
  group.add(archLantern);
  const archHalo = new THREE.Sprite(haloSpriteMat);
  archHalo.position.set(0, 6.18, PARK_GATE_Z);
  archHalo.scale.set(2.4, 2.4, 1);
  group.add(archHalo);
  lanternHalos.push(archHalo);

  // =========================================================================
  // 5. OLD STONE FOUNTAIN BASIN & PARK BENCHES
  // =========================================================================
  const fountain = new THREE.Group();
  fountain.position.set(FOUNTAIN_POSITION.x, 0, FOUNTAIN_POSITION.z);

  const basinRimGeo = trackGeo(new THREE.TorusGeometry(2.35, 0.24, 12, 32));
  const basinRim = new THREE.Mesh(basinRimGeo, stoneTrimMat);
  basinRim.rotation.x = Math.PI / 2;
  basinRim.position.y = 0.34;
  basinRim.castShadow = true;
  basinRim.receiveShadow = true;
  fountain.add(basinRim);

  const basinWallGeo = trackGeo(new THREE.CylinderGeometry(2.45, 2.55, 0.44, 32, 1, true));
  const basinWall = new THREE.Mesh(basinWallGeo, facadeMat);
  basinWall.position.y = 0.22;
  fountain.add(basinWall);

  const puddleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b1017,
      roughness: 0.06, // mirror-like rainwater inside fountain
      metalness: 0.35,
      envMapIntensity: 1.4,
    }),
  );
  const waterDiscGeo = trackGeo(new THREE.CircleGeometry(2.25, 32));
  const waterDisc = new THREE.Mesh(waterDiscGeo, puddleMat);
  waterDisc.rotation.x = -Math.PI / 2;
  waterDisc.position.y = 0.22;
  fountain.add(waterDisc);

  const pedestalProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.55, 0.0),
    new THREE.Vector2(0.45, 0.35),
    new THREE.Vector2(0.24, 0.95),
    new THREE.Vector2(0.72, 1.25),
    new THREE.Vector2(0.75, 1.38),
    new THREE.Vector2(0.18, 1.42),
    new THREE.Vector2(0.14, 1.95),
    new THREE.Vector2(0.0, 2.05),
  ];
  const pedestalGeo = trackGeo(new THREE.LatheGeometry(pedestalProfile, 18));
  const pedestal = new THREE.Mesh(pedestalGeo, stoneTrimMat);
  pedestal.castShadow = true;
  fountain.add(pedestal);
  group.add(fountain);

  // Park benches along the path
  const addParkBench = (x: number, z: number, rotY: number) => {
    const bench = new THREE.Group();
    bench.position.set(x, 0, z);
    bench.rotation.y = rotY;

    const legGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.44, 0.56));
    for (const lx of [-0.72, 0.72]) {
      const leg = new THREE.Mesh(legGeo, castIronMat);
      leg.position.set(lx, 0.22, 0);
      leg.castShadow = true;
      bench.add(leg);
    }
    const slatGeo = trackGeo(new THREE.BoxGeometry(1.72, 0.05, 0.12));
    for (const sz of [-0.16, 0.0, 0.16]) {
      const slat = new THREE.Mesh(slatGeo, agedOakMat);
      slat.position.set(0, 0.45, sz);
      slat.castShadow = true;
      bench.add(slat);
    }
    for (const by of [0.64, 0.8]) {
      const back = new THREE.Mesh(slatGeo, agedOakMat);
      back.position.set(0, by, -0.24);
      back.rotation.x = 0.2;
      bench.add(back);
    }
    group.add(bench);
  };

  addParkBench(-2.9, -24.5, Math.PI * 0.48);
  addParkBench(1.9, -34.0, -Math.PI * 0.68);

  // =========================================================================
  // 6. AUTUMN PARK TREES (Sculptural bare/sparse-canopied trunks & branches)
  // =========================================================================
  const canopyLeafMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.leafMap,
      alphaTest: 0.28,
      side: THREE.DoubleSide,
      roughness: 0.84,
      metalness: 0.0,
    }),
  );

  const canopyClusters: { x: number; y: number; z: number; scale: number; color: number }[] = [];

  const buildAutumnTree = (x: number, z: number, height: number, seedVal: number) => {
    const trng = seededRandom(seedVal);
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);

    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3((trng() - 0.5) * 0.25, height * 0.32, (trng() - 0.5) * 0.25),
      new THREE.Vector3((trng() - 0.5) * 0.35, height * 0.65, (trng() - 0.5) * 0.35),
    ]);
    const trunkGeo = trackGeo(new THREE.TubeGeometry(trunkCurve, 10, 0.24, 8, false));
    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.castShadow = true;
    tree.add(trunk);

    const branchCount = 5;
    for (let b = 0; b < branchCount; b++) {
      const ang = (b / branchCount) * Math.PI * 2 + trng() * 0.5;
      const spread = 1.8 + trng() * 1.4;
      const topY = height * (0.78 + trng() * 0.26);
      const bx = Math.cos(ang) * spread;
      const bz = Math.sin(ang) * spread;
      const bCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, height * 0.52, 0),
        new THREE.Vector3(bx * 0.5, height * 0.72, bz * 0.5),
        new THREE.Vector3(bx, topY, bz),
      ]);
      const bGeo = trackGeo(new THREE.TubeGeometry(bCurve, 7, 0.085, 6, false));
      const bMesh = new THREE.Mesh(bGeo, barkMat);
      bMesh.castShadow = true;
      tree.add(bMesh);

      // Lacy autumn leaf cards near branch tips
      const clusterCount = 7;
      const autumnColors = [0x75401d, 0x8c5522, 0x5c3318, 0x9e6e2e];
      for (let c = 0; c < clusterCount; c++) {
        canopyClusters.push({
          x: x + bx + (trng() - 0.5) * 1.5,
          y: topY + (trng() - 0.35) * 1.1,
          z: z + bz + (trng() - 0.5) * 1.5,
          scale: 0.42 + trng() * 0.42,
          color: autumnColors[Math.floor(trng() * autumnColors.length)],
        });
      }
    }

    group.add(tree);
  };

  const treePlacements = [
    [-7.5, -22.5, 7.6, 101],
    [8.2, -23.0, 8.2, 102],
    [-9.5, -31.5, 8.8, 103],
    [10.4, -34.0, 7.8, 104],
    [-7.8, -44.5, 9.4, 105], // Old oak arching near the antique swing
    [4.6, -46.0, 8.4, 106],
    [-14.5, -38.0, 9.0, 107],
    [15.0, -28.0, 8.6, 108],
    [-3.0, -55.0, 9.5, 109],
    [9.2, -54.0, 8.9, 110],
  ];
  for (const [tx, tz, th, ts] of treePlacements) {
    buildAutumnTree(tx, tz, th, ts);
  }

  // Instanced lacy autumn leaf clusters
  if (canopyClusters.length > 0) {
    const tuftGeo = trackGeo(new THREE.PlaneGeometry(0.95, 0.95));
    const foliageMesh = new THREE.InstancedMesh(tuftGeo, canopyLeafMat, canopyClusters.length);
    const col = new THREE.Color();
    canopyClusters.forEach((cl, idx) => {
      dummy.position.set(cl.x, cl.y, cl.z);
      dummy.rotation.set(
        ((idx * 1.37) % Math.PI) - Math.PI * 0.5,
        (idx * 2.13) % (Math.PI * 2),
        (idx * 0.89) % Math.PI,
      );
      dummy.scale.setScalar(cl.scale);
      dummy.updateMatrix();
      foliageMesh.setMatrixAt(idx, dummy.matrix);
      col.setHex(cl.color);
      foliageMesh.setColorAt(idx, col);
    });
    foliageMesh.computeBoundingSphere();
    group.add(foliageMesh);
  }

  // =========================================================================
  // 7. THE ANTIQUE SWING (Hero Focal Landmark at SWING_POSITION)
  // =========================================================================
  const swingGroup = new THREE.Group();
  swingGroup.position.set(SWING_POSITION.x, 0, SWING_POSITION.z);
  // Angled slightly toward the approaching couple for poetic 3/4 silhouette
  swingGroup.rotation.y = 0.28;

  const swingShadow = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(1.4, 24)),
    contactShadowMat,
  );
  swingShadow.rotation.x = -Math.PI / 2;
  swingShadow.position.y = 0.018;
  swingGroup.add(swingShadow);

  // Ornate Wrought-Iron A-frame Legs
  const frameHeight = 3.05;
  const legSpreadZ = 0.85;
  const halfSpanX = 1.28;
  const legLen = Math.hypot(frameHeight, legSpreadZ);
  const legTilt = Math.atan2(legSpreadZ, frameHeight);
  const frameLegGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.048, legLen, 10));

  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      const leg = new THREE.Mesh(frameLegGeo, castIronMat);
      leg.position.set(sx * halfSpanX, frameHeight * 0.5, sz * legSpreadZ * 0.5);
      leg.rotation.x = -sz * legTilt;
      leg.castShadow = true;
      swingGroup.add(leg);
    }

    // Cast-iron side brace bar
    const brace = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.022, 0.022, legSpreadZ * 0.9, 8)),
      castIronMat,
    );
    brace.rotation.x = Math.PI / 2;
    brace.position.set(sx * halfSpanX, 1.35, 0);
    swingGroup.add(brace);

    // Decorative finial cap above A-frame apex
    const apexBall = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.075, 10, 10)), castIronMat);
    apexBall.position.set(sx * halfSpanX, frameHeight + 0.06, 0);
    swingGroup.add(apexBall);
  }

  // Heavy iron top crossbar + decorative gothic arch scrollwork beneath crossbar
  const topBar = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.048, 0.048, halfSpanX * 2 + 0.28, 12)),
    castIronMat,
  );
  topBar.rotation.z = Math.PI / 2;
  topBar.position.set(0, frameHeight, 0);
  topBar.castShadow = true;
  swingGroup.add(topBar);

  const scrollCurveL = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-halfSpanX, frameHeight - 0.55, 0),
    new THREE.Vector3(-halfSpanX + 0.35, frameHeight - 0.14, 0),
    new THREE.Vector3(-halfSpanX + 0.65, frameHeight - 0.02, 0),
  ]);
  const scrollCurveR = new THREE.CatmullRomCurve3([
    new THREE.Vector3(halfSpanX, frameHeight - 0.55, 0),
    new THREE.Vector3(halfSpanX - 0.35, frameHeight - 0.14, 0),
    new THREE.Vector3(halfSpanX - 0.65, frameHeight - 0.02, 0),
  ]);
  swingGroup.add(
    new THREE.Mesh(trackGeo(new THREE.TubeGeometry(scrollCurveL, 12, 0.018, 6, false)), castIronMat),
  );
  swingGroup.add(
    new THREE.Mesh(trackGeo(new THREE.TubeGeometry(scrollCurveR, 12, 0.018, 6, false)), castIronMat),
  );

  // Pendulum Pivot Group at crossbar height
  const swingPivot = new THREE.Group();
  swingPivot.position.set(0, frameHeight, 0);
  swingGroup.add(swingPivot);

  const ropeLen = 2.42;
  const seatHalfW = 0.52;
  const rodGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.014, ropeLen, 8));
  const ringGeo = trackGeo(new THREE.TorusGeometry(0.048, 0.012, 8, 14));

  for (const sx of [-1, 1] as const) {
    const ring = new THREE.Mesh(ringGeo, castIronMat);
    ring.rotation.y = Math.PI / 2;
    swingPivot.add(ring);
    ring.position.set(sx * seatHalfW, 0, 0);

    const rod = new THREE.Mesh(rodGeo, castIronMat);
    rod.position.set(sx * seatHalfW, -ropeLen * 0.5, 0);
    rod.castShadow = true;
    swingPivot.add(rod);
  }

  // Worn antique dark oak seat plank
  const seatGeo = trackGeo(new THREE.BoxGeometry(1.18, 0.055, 0.36));
  const seat = new THREE.Mesh(seatGeo, agedOakMat);
  seat.position.set(0, -ropeLen, 0);
  seat.castShadow = true;
  swingPivot.add(seat);

  // Iron side brackets holding the plank
  const bracketGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.09, 0.38));
  for (const sx of [-1, 1] as const) {
    const br = new THREE.Mesh(bracketGeo, castIronMat);
    br.position.set(sx * seatHalfW, -ropeLen, 0);
    swingPivot.add(br);
  }

  // Invisible simplified proxy box for direct click-to-stir raycasting on the swing
  const swingHitTarget = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.8, 3.3, 1.8)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  swingHitTarget.position.set(0, 1.65, 0);
  swingGroup.add(swingHitTarget);

  group.add(swingGroup);

  // =========================================================================
  // 8. DISTANT EUROPEAN SKYLINE, PARK STONE ARCH & PALE AUTUMN MOON
  // =========================================================================
  const skylineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10141c,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );

  // Weathered park stone archway silhouetted in the mist beyond the swing
  const ruinArch = new THREE.Group();
  ruinArch.position.set(-2.5, 0, -54);
  for (const sx of [-2.4, 2.4] as const) {
    const colMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.85, 4.4, 0.85)), facadeMat);
    colMesh.position.set(sx, 2.2, 0);
    ruinArch.add(colMesh);
  }
  const ruinTop = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(2.4, 0.36, 8, 24, Math.PI)), facadeMat);
  ruinTop.position.set(0, 4.2, 0);
  ruinArch.add(ruinTop);
  group.add(ruinArch);

  // Pale autumn crescent moon peeking softly high above the spire (zero dark cutout artifact)
  const moonMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.moonMap,
      fog: false,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    }),
  );
  const moon = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(8.2, 8.2)), moonMat);
  moon.position.set(16, 26, -98);
  group.add(moon);

  // Distant gothic spire silhouette rising softly out of the fog
  const spireGroup = new THREE.Group();
  spireGroup.position.set(-16, 0, -78);
  const tower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6, 22, 6)), skylineMat);
  tower.position.y = 11;
  spireGroup.add(tower);
  const steeple = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(3.2, 16, 4)), skylineMat);
  steeple.rotation.y = Math.PI / 4;
  steeple.position.y = 30;
  spireGroup.add(steeple);
  group.add(spireGroup);

  // Distant silhouette roofs & faint pinprick warm lights
  const pinGeo = trackGeo(new THREE.PlaneGeometry(0.55, 0.75));
  for (let i = 0; i < 10; i++) {
    const dx = -38 + i * 8.5 + (rng() - 0.5) * 3;
    const dz = -64 - rng() * 18;
    const h = 11 + rng() * 11;
    const bldg = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(7.2, h, 6.5)),
      skylineMat,
    );
    bldg.position.set(dx, h * 0.5, dz);
    group.add(bldg);

    if (i % 2 === 0) {
      const pin = new THREE.Mesh(pinGeo, warmWindowMat);
      pin.position.set(dx + (rng() - 0.5) * 2.2, h * 0.65, dz + 3.3);
      group.add(pin);
    }
  }

  return {
    group,
    swingPivot,
    swingHitTarget,
    lanternHalos,
    lanternCones,
    heroLights,
    updateAtmosphere: (elapsed: number, lanternGlow: number) => {
      // Subtle organic gaslight flicker (restrained, melancholic, never strobe)
      for (let i = 0; i < heroLights.length; i++) {
        const base = i === 3 ? 5.4 : 4.8;
        const wave = Math.sin(elapsed * 2.3 + i * 1.9) * 0.18 + Math.sin(elapsed * 5.1 + i) * 0.08;
        heroLights[i].intensity = (base + wave) * lanternGlow;
      }
      for (let i = 0; i < lanternHalos.length; i++) {
        const pulse = 3.2 + Math.sin(elapsed * 1.8 + i * 1.7) * 0.12;
        lanternHalos[i].scale.set(pulse * lanternGlow, pulse * lanternGlow, 1);
        lanternHalos[i].material.opacity = 0.45 * lanternGlow;
      }
      lightConeMat.uniforms.uTime.value = elapsed;
      lightConeMat.uniforms.uGlow.value = lanternGlow;
      groundPoolMat.opacity = 0.14 * lanternGlow;
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

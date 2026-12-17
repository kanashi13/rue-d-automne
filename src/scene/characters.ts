import * as THREE from 'three';
import { WalkPose } from './narrative';
import { SceneTextures } from './textures';

export interface ArticulatedFigure {
  group: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftHip: THREE.Group;
  rightHip: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftShoulder: THREE.Group;
  rightShoulder: THREE.Group;
  coatHemFront: THREE.Group;
  coatHemBack: THREE.Group;
  scarfTail: THREE.Group;
  umbrellaGroup?: THREE.Group;
}

export interface CoupleRig {
  root: THREE.Group;
  figureA: ArticulatedFigure;
  figureB: ArticulatedFigure;
  updatePose: (
    poseA: WalkPose,
    poseB: WalkPose,
    x: number,
    z: number,
    yaw: number,
    elapsed: number,
  ) => void;
  dispose: () => void;
}

function buildCoatShape(widthTop: number, widthBottom: number, height: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-widthTop * 0.5, 0);
  shape.lineTo(widthTop * 0.5, 0);
  shape.lineTo(widthBottom * 0.5, -height);
  shape.lineTo(-widthBottom * 0.5, -height);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.035,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function buildUmbrella(
  ironMat: THREE.Material,
  canopyMat: THREE.Material,
  woodMat: THREE.Material,
  trackGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
): THREE.Group {
  const umbrella = new THREE.Group();

  // Wooden shaft & curved hook handle
  const shaftGeo = trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.92, 10));
  const shaft = new THREE.Mesh(shaftGeo, woodMat);
  shaft.position.y = 0.46;
  shaft.castShadow = true;
  umbrella.add(shaft);

  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.02, 0),
    new THREE.Vector3(0, -0.05, 0),
    new THREE.Vector3(0, -0.09, 0.045),
    new THREE.Vector3(0, -0.05, 0.08),
  ]);
  const handleGeo = trackGeo(new THREE.TubeGeometry(handleCurve, 14, 0.014, 8, false));
  const handle = new THREE.Mesh(handleGeo, woodMat);
  umbrella.add(handle);

  // Scalloped 8-rib black rain-sheen canopy via LatheGeometry
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.99),
    new THREE.Vector2(0.14, 0.95),
    new THREE.Vector2(0.32, 0.87),
    new THREE.Vector2(0.52, 0.76),
    new THREE.Vector2(0.68, 0.64),
  ];
  const canopyGeo = trackGeo(new THREE.LatheGeometry(profile, 8));
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.castShadow = true;
  umbrella.add(canopy);

  // Brass ferrule tip
  const tipGeo = trackGeo(new THREE.ConeGeometry(0.014, 0.1, 8));
  const tip = new THREE.Mesh(tipGeo, ironMat);
  tip.position.y = 1.03;
  umbrella.add(tip);

  return umbrella;
}

function createPersonRig(
  options: {
    heightScale: number;
    hasUmbrella: boolean;
    hasHat: boolean;
    scarfColor: number;
    coatMat: THREE.Material;
    trouserMat: THREE.Material;
    bootMat: THREE.Material;
    skinMat: THREE.Material;
    hairMat: THREE.Material;
    ironMat: THREE.Material;
    canopyMat: THREE.Material;
    woodMat: THREE.Material;
    shadowMat: THREE.Material;
  },
  trackGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  trackMat: (m: THREE.Material) => THREE.Material,
): ArticulatedFigure {
  const s = options.heightScale;
  const group = new THREE.Group();
  group.scale.setScalar(s);

  // Ground contact shadow disc
  const shadowGeo = trackGeo(new THREE.CircleGeometry(0.42, 24));
  const shadowMesh = new THREE.Mesh(shadowGeo, options.shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.016;
  group.add(shadowMesh);

  // Pelvis pivot at ~0.92m
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.92, 0);
  group.add(pelvis);

  const pelvisGeo = trackGeo(new THREE.CylinderGeometry(0.145, 0.16, 0.16, 12));
  const pelvisMesh = new THREE.Mesh(pelvisGeo, options.coatMat);
  pelvisMesh.scale.set(1.1, 1, 0.72);
  pelvisMesh.castShadow = true;
  pelvis.add(pelvisMesh);

  // Articulated Legs (Hip -> Upper Leg -> Knee -> Lower Leg -> Boot)
  const makeLeg = (xOffset: number): { hip: THREE.Group; knee: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(xOffset, -0.04, 0);
    pelvis.add(hip);

    const thighGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.056, 0.44, 10));
    const thigh = new THREE.Mesh(thighGeo, options.trouserMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.44, 0);
    hip.add(knee);

    const shinGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.044, 0.36, 10));
    const shin = new THREE.Mesh(shinGeo, options.trouserMat);
    shin.position.y = -0.18;
    shin.castShadow = true;
    knee.add(shin);

    // Leather Boot (shaft + foot)
    const bootShaftGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.045, 0.12, 10));
    const bootShaft = new THREE.Mesh(bootShaftGeo, options.bootMat);
    bootShaft.position.y = -0.37;
    bootShaft.castShadow = true;
    knee.add(bootShaft);

    const bootFootGeo = trackGeo(new THREE.CapsuleGeometry(0.036, 0.11, 4, 8));
    const bootFoot = new THREE.Mesh(bootFootGeo, options.bootMat);
    bootFoot.rotation.x = Math.PI / 2;
    bootFoot.position.set(0, -0.415, -0.045);
    bootFoot.castShadow = true;
    knee.add(bootFoot);

    return { hip, knee };
  };

  const leftLeg = makeLeg(-0.095);
  const rightLeg = makeLeg(0.095);

  // Flowy Long Black Overcoat Skirt Panels (front/back flaps attached at waist)
  const coatHemFront = new THREE.Group();
  coatHemFront.position.set(0, -0.02, -0.08);
  pelvis.add(coatHemFront);
  const frontPanelGeo = trackGeo(buildCoatShape(0.32, 0.46, 0.64));
  const frontPanel = new THREE.Mesh(frontPanelGeo, options.coatMat);
  frontPanel.position.y = -0.32;
  frontPanel.castShadow = true;
  coatHemFront.add(frontPanel);

  const coatHemBack = new THREE.Group();
  coatHemBack.position.set(0, -0.02, 0.08);
  pelvis.add(coatHemBack);
  const backPanelGeo = trackGeo(buildCoatShape(0.34, 0.52, 0.66));
  const backPanel = new THREE.Mesh(backPanelGeo, options.coatMat);
  backPanel.position.y = -0.33;
  backPanel.castShadow = true;
  coatHemBack.add(backPanel);

  // Full side coat wrap so silhouette is tailored and continuous from every angle
  const sidePanelGeo = trackGeo(new THREE.CylinderGeometry(0.17, 0.24, 0.63, 14, 1, true));
  const sideWrap = new THREE.Mesh(sidePanelGeo, options.coatMat);
  sideWrap.position.y = -0.32;
  sideWrap.scale.set(1.08, 1, 0.72);
  pelvis.add(sideWrap);

  // Torso (waist -> chest -> high coat collar -> scarf)
  const torso = new THREE.Group();
  torso.position.set(0, 0.06, 0);
  pelvis.add(torso);

  const chestGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.145, 0.48, 12));
  const chest = new THREE.Mesh(chestGeo, options.coatMat);
  chest.position.y = 0.24;
  chest.scale.set(1.18, 1, 0.74);
  chest.castShadow = true;
  torso.add(chest);

  // Upturned gothic-romantic overcoat collar
  const collarGeo = trackGeo(new THREE.CylinderGeometry(0.105, 0.12, 0.12, 12, 1, true, 0.35, Math.PI * 1.55));
  const collar = new THREE.Mesh(collarGeo, options.coatMat);
  collar.position.set(0, 0.51, 0.01);
  collar.rotation.y = -Math.PI * 0.28;
  torso.add(collar);

  // Muted wool scarf around neck
  const scarfMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: options.scarfColor,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const scarfRingGeo = trackGeo(new THREE.TorusGeometry(0.092, 0.032, 8, 16));
  const scarfRing = new THREE.Mesh(scarfRingGeo, scarfMat);
  scarfRing.rotation.x = Math.PI / 2;
  scarfRing.position.set(0, 0.48, 0);
  torso.add(scarfRing);

  const scarfTailPivot = new THREE.Group();
  scarfTailPivot.position.set(0.04, 0.45, -0.115);
  torso.add(scarfTailPivot);

  const scarfTailGeo = trackGeo(new THREE.BoxGeometry(0.068, 0.25, 0.022));
  const scarfTail = new THREE.Mesh(scarfTailGeo, scarfMat);
  scarfTail.position.set(0, -0.11, 0);
  scarfTail.rotation.z = -0.1;
  scarfTailPivot.add(scarfTail);

  // Head & sculpted profile
  const head = new THREE.Group();
  head.position.set(0, 0.56, 0);
  torso.add(head);

  const neckGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.055, 0.09, 10));
  const neck = new THREE.Mesh(neckGeo, options.skinMat);
  neck.position.y = 0.02;
  head.add(neck);

  const skullGeo = trackGeo(new THREE.SphereGeometry(0.105, 16, 14));
  const skull = new THREE.Mesh(skullGeo, options.skinMat);
  skull.position.y = 0.125;
  skull.scale.set(0.86, 1.08, 0.95);
  skull.castShadow = true;
  head.add(skull);

  // Subtle nose bridge for profile silhouette
  const noseGeo = trackGeo(new THREE.ConeGeometry(0.016, 0.045, 6));
  const nose = new THREE.Mesh(noseGeo, options.skinMat);
  nose.rotation.x = -Math.PI * 0.45;
  nose.position.set(0, 0.12, -0.098);
  head.add(nose);

  // Hair / Hat
  const hairCapGeo = trackGeo(new THREE.SphereGeometry(0.11, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62));
  const hairCap = new THREE.Mesh(hairCapGeo, options.hairMat);
  hairCap.position.set(0, 0.135, 0.012);
  hairCap.rotation.x = 0.25;
  head.add(hairCap);

  if (options.hasHat) {
    // Classic European dark felt fedora/trilby silhouette
    const brimGeo = trackGeo(new THREE.CylinderGeometry(0.185, 0.19, 0.012, 20));
    const brim = new THREE.Mesh(brimGeo, options.coatMat);
    brim.position.set(0, 0.195, -0.01);
    brim.rotation.x = 0.06;
    brim.castShadow = true;
    head.add(brim);

    const crownGeo = trackGeo(new THREE.CylinderGeometry(0.095, 0.112, 0.1, 16));
    const crown = new THREE.Mesh(crownGeo, options.coatMat);
    crown.position.set(0, 0.245, -0.005);
    crown.rotation.x = 0.06;
    crown.castShadow = true;
    head.add(crown);
  } else {
    // Soft low chignon / swept autumn hair silhouette
    const bunGeo = trackGeo(new THREE.SphereGeometry(0.056, 10, 10));
    const bun = new THREE.Mesh(bunGeo, options.hairMat);
    bun.position.set(0, 0.095, 0.1);
    head.add(bun);
  }

  // Arms (Shoulder -> Coat Sleeve -> Gloved/Skin Hand)
  const makeArm = (xOffset: number, isUmbrellaArm: boolean): THREE.Group => {
    const shoulder = new THREE.Group();
    shoulder.position.set(xOffset, 0.44, 0);
    torso.add(shoulder);

    const upperArmGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.048, 0.28, 10));
    const upperArm = new THREE.Mesh(upperArmGeo, options.coatMat);
    upperArm.position.y = -0.14;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.28, 0);
    forearmPivot.rotation.x = isUmbrellaArm ? -1.15 : -0.28;
    shoulder.add(forearmPivot);

    const forearmGeo = trackGeo(new THREE.CylinderGeometry(0.047, 0.042, 0.26, 10));
    const forearm = new THREE.Mesh(forearmGeo, options.coatMat);
    forearm.position.y = -0.13;
    forearm.castShadow = true;
    forearmPivot.add(forearm);

    const handGeo = trackGeo(new THREE.SphereGeometry(0.036, 10, 10));
    const hand = new THREE.Mesh(handGeo, options.skinMat);
    hand.position.y = -0.27;
    forearmPivot.add(hand);

    if (isUmbrellaArm) {
      const umb = buildUmbrella(options.ironMat, options.canopyMat, options.woodMat, trackGeo);
      umb.position.set(-0.04, -0.27, -0.02);
      // Tilt umbrella upward/forward so canopy shelters both figures
      umb.rotation.x = 1.08;
      umb.rotation.z = -0.18;
      forearmPivot.add(umb);
    }

    return shoulder;
  };

  const leftShoulder = makeArm(-0.225, false);
  const rightShoulder = makeArm(0.225, options.hasUmbrella);

  return {
    group,
    pelvis,
    torso,
    head,
    leftHip: leftLeg.hip,
    rightHip: rightLeg.hip,
    leftKnee: leftLeg.knee,
    rightKnee: rightLeg.knee,
    leftShoulder,
    rightShoulder,
    coatHemFront,
    coatHemBack,
    scarfTail: scarfTailPivot,
  };
}

export function createCoupleRig(textures: SceneTextures): CoupleRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Shared calibrated PBR materials (wet black wool, dark trousers, damp leather boots)
  const coatMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.woolMap,
      roughness: 0.72,
      metalness: 0.04,
      sheen: 0.55,
      sheenRoughness: 0.75,
      sheenColor: new THREE.Color(0x28313d),
      side: THREE.DoubleSide,
    }),
  );

  const trouserMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x101216,
      roughness: 0.85,
      metalness: 0.02,
    }),
  );

  const bootMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b0b0d,
      roughness: 0.28, // damp polished leather
      metalness: 0.15,
    }),
  );

  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb99d8e,
      roughness: 0.65,
      metalness: 0.0,
    }),
  );

  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x141215,
      roughness: 0.78,
      metalness: 0.05,
    }),
  );

  const canopyMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x12151c,
      roughness: 0.22, // rain-slicked silk umbrella fabric
      metalness: 0.08,
      clearcoat: 0.6,
      clearcoatRoughness: 0.2,
      side: THREE.DoubleSide,
    }),
  );

  const ironMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8b6e44,
      roughness: 0.32,
      metalness: 0.85,
    }),
  );

  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x332116,
      roughness: 0.45,
      metalness: 0.05,
    }),
  );

  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
  );

  const figureA = createPersonRig(
    {
      heightScale: 1.01,
      hasUmbrella: true,
      hasHat: true,
      scarfColor: 0x2c2b30,
      coatMat,
      trouserMat,
      bootMat,
      skinMat,
      hairMat,
      ironMat,
      canopyMat,
      woodMat,
      shadowMat,
    },
    trackGeo,
    trackMat,
  );

  const figureB = createPersonRig(
    {
      heightScale: 0.93,
      hasUmbrella: false,
      hasHat: false,
      scarfColor: 0x5c3a2b, // subdued burnt-umber autumn scarf
      coatMat,
      trouserMat,
      bootMat,
      skinMat,
      hairMat,
      ironMat,
      canopyMat,
      woodMat,
      shadowMat,
    },
    trackGeo,
    trackMat,
  );

  // Side-by-side walking spacing beneath the shared umbrella
  figureA.group.position.set(-0.34, 0, 0);
  figureB.group.position.set(0.34, 0, 0.06);

  const root = new THREE.Group();
  root.add(figureA.group);
  root.add(figureB.group);

  const applyPose = (
    fig: ArticulatedFigure,
    pose: WalkPose,
    hasUmbrella: boolean,
    elapsed: number,
    phaseOffset: number,
  ) => {
    fig.pelvis.position.y = 0.92 + pose.pelvisBob;
    fig.torso.rotation.x = pose.torsoPitch;
    fig.torso.rotation.z = pose.torsoRoll;
    fig.head.rotation.y = pose.headYaw;
    fig.head.rotation.x = pose.headPitch;

    fig.leftHip.rotation.x = pose.leftHipPitch;
    fig.rightHip.rotation.x = pose.rightHipPitch;
    fig.leftKnee.rotation.x = pose.leftKneePitch;
    fig.rightKnee.rotation.x = pose.rightKneePitch;

    fig.leftShoulder.rotation.x = pose.leftShoulderPitch;
    // Keep umbrella arm raised steadily with only micro-sway
    fig.rightShoulder.rotation.x = hasUmbrella
      ? -0.25 + pose.rightShoulderPitch * 0.25
      : pose.rightShoulderPitch;

    // Coat hem flares outward subtly during stride
    fig.coatHemFront.rotation.x = -0.05 - pose.coatFlare * 0.65;
    fig.coatHemBack.rotation.x = 0.06 + pose.coatFlare * 0.8;

    // Scarf tail billows gently in the autumn evening breeze
    fig.scarfTail.rotation.x = -0.08 + Math.sin(elapsed * 2.4 + phaseOffset) * 0.09 + pose.coatFlare * 0.4;
    fig.scarfTail.rotation.z = -0.06 + Math.cos(elapsed * 1.9 + phaseOffset) * 0.07;
  };

  return {
    root,
    figureA,
    figureB,
    updatePose: (poseA, poseB, x, z, yaw, elapsed) => {
      root.position.set(x, 0, z);
      root.rotation.y = yaw;
      applyPose(figureA, poseA, true, elapsed, 0);
      applyPose(figureB, poseB, false, elapsed, 1.3);
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

import * as THREE from 'three';

export interface SceneTextures {
  cobbleMap: THREE.CanvasTexture;
  cobbleBump: THREE.CanvasTexture;
  cobbleRoughness: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  sidewalkRoughness: THREE.CanvasTexture;
  facadeMap: THREE.CanvasTexture;
  facadeBump: THREE.CanvasTexture;
  gravelMap: THREE.CanvasTexture;
  lawnMap: THREE.CanvasTexture;
  woolMap: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  leafMap: THREE.CanvasTexture;
  haloMap: THREE.CanvasTexture;
  lightConeMap: THREE.CanvasTexture;
  windowGlowMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  moonMap: THREE.CanvasTexture;
  puddleMaskMap: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createSceneTextures(maxAnisotropy: number): SceneTextures {
  const anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  const created: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };

  // 1. Wet Cobblestone (Albedo, Bump, Puddle-Slick Roughness)
  const [cAlb, cAlbCtx] = makeCanvas(512, 512);
  const [cBump, cBumpCtx] = makeCanvas(512, 512);
  const [cRough, cRoughCtx] = makeCanvas(512, 512);
  const rngCobble = seededRandom(1894);

  cAlbCtx.fillStyle = '#0c0f14';
  cAlbCtx.fillRect(0, 0, 512, 512);
  cBumpCtx.fillStyle = '#141414';
  cBumpCtx.fillRect(0, 0, 512, 512);
  // Wet mortar sits damp & reflective without blowing out to pure mirror white
  cRoughCtx.fillStyle = '#383838';
  cRoughCtx.fillRect(0, 0, 512, 512);

  const rows = 16;
  const cols = 10;
  const rowH = 512 / rows;
  const colW = 512 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const jitterX = (rngCobble() - 0.5) * 4;
      const jitterY = (rngCobble() - 0.5) * 2.5;
      const x = c * colW + offset + jitterX + 3;
      const y = r * rowH + jitterY + 2.5;
      const w = colW - 6;
      const h = rowH - 5;

      const shade = Math.floor(24 + rngCobble() * 20);
      const blueTint = Math.floor(shade + 5 + rngCobble() * 6);
      const warmTint = Math.floor(shade - 2 + rngCobble() * 4);
      cAlbCtx.fillStyle = `rgb(${warmTint}, ${shade + 1}, ${blueTint})`;
      cAlbCtx.beginPath();
      cAlbCtx.roundRect(x, y, w, h, 5);
      cAlbCtx.fill();

      // Bump crown
      const bGrad = cBumpCtx.createRadialGradient(
        x + w * 0.5,
        y + h * 0.5,
        2,
        x + w * 0.5,
        y + h * 0.5,
        w * 0.7,
      );
      bGrad.addColorStop(0, '#dadada');
      bGrad.addColorStop(0.7, '#989898');
      bGrad.addColorStop(1, '#262626');
      cBumpCtx.fillStyle = bGrad;
      cBumpCtx.beginPath();
      cBumpCtx.roundRect(x, y, w, h, 5);
      cBumpCtx.fill();

      // Wet stone roughness: stone tops slightly rougher (0.36..0.56), edges damp
      const roughVal = Math.floor(92 + rngCobble() * 52);
      cRoughCtx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
      cRoughCtx.beginPath();
      cRoughCtx.roundRect(x + 2, y + 2, w - 4, h - 4, 4);
      cRoughCtx.fill();
    }
  }

  // Add organic wet puddle patches across the cobblestone tile
  for (let p = 0; p < 7; p++) {
    const px = rngCobble() * 512;
    const py = rngCobble() * 512;
    const pr = 42 + rngCobble() * 68;
    const pGrad = cRoughCtx.createRadialGradient(px, py, 4, px, py, pr);
    pGrad.addColorStop(0, 'rgba(34, 34, 34, 0.9)');
    pGrad.addColorStop(0.65, 'rgba(46, 46, 46, 0.5)');
    pGrad.addColorStop(1, 'rgba(46, 46, 46, 0)');
    cRoughCtx.fillStyle = pGrad;
    cRoughCtx.beginPath();
    cRoughCtx.arc(px, py, pr, 0, Math.PI * 2);
    cRoughCtx.fill();

    // Slightly darken albedo inside water puddles
    const aGrad = cAlbCtx.createRadialGradient(px, py, 4, px, py, pr);
    aGrad.addColorStop(0, 'rgba(6, 9, 14, 0.48)');
    aGrad.addColorStop(1, 'rgba(6, 9, 14, 0)');
    cAlbCtx.fillStyle = aGrad;
    cAlbCtx.beginPath();
    cAlbCtx.arc(px, py, pr, 0, Math.PI * 2);
    cAlbCtx.fill();
  }

  const cobbleMap = track(configureTexture(cAlb, true, 4, 16, anisotropy));
  const cobbleBump = track(configureTexture(cBump, false, 4, 16, anisotropy));
  const cobbleRoughness = track(configureTexture(cRough, false, 4, 16, anisotropy));

  // 2. Sidewalk Flagstones
  const [sAlb, sAlbCtx] = makeCanvas(512, 512);
  const [sRough, sRoughCtx] = makeCanvas(512, 512);
  const rngSide = seededRandom(2041);
  sAlbCtx.fillStyle = '#181c22';
  sAlbCtx.fillRect(0, 0, 512, 512);
  sRoughCtx.fillStyle = '#242424';
  sRoughCtx.fillRect(0, 0, 512, 512);

  const slabSize = 128;
  for (let y = 0; y < 512; y += slabSize) {
    for (let x = 0; x < 512; x += slabSize) {
      const v = Math.floor(38 + rngSide() * 14);
      sAlbCtx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 7})`;
      sAlbCtx.fillRect(x + 2, y + 2, slabSize - 4, slabSize - 4);
      const r = Math.floor(55 + rngSide() * 45);
      sRoughCtx.fillStyle = `rgb(${r},${r},${r})`;
      sRoughCtx.fillRect(x + 3, y + 3, slabSize - 6, slabSize - 6);
    }
  }
  const sidewalkMap = track(configureTexture(sAlb, true, 2, 16, anisotropy));
  const sidewalkRoughness = track(configureTexture(sRough, false, 2, 16, anisotropy));

  // 3. European Ashlar Limestone Facade
  const [fAlb, fAlbCtx] = makeCanvas(512, 512);
  const [fBump, fBumpCtx] = makeCanvas(512, 512);
  const rngFac = seededRandom(7731);
  fAlbCtx.fillStyle = '#27292e';
  fAlbCtx.fillRect(0, 0, 512, 512);
  fBumpCtx.fillStyle = '#404040';
  fBumpCtx.fillRect(0, 0, 512, 512);

  const fRows = 12;
  const fCols = 6;
  const fh = 512 / fRows;
  const fw = 512 / fCols;
  for (let r = 0; r < fRows; r++) {
    const off = (r % 2) * (fw * 0.5);
    for (let c = -1; c <= fCols; c++) {
      const x = c * fw + off + 2;
      const y = r * fh + 2;
      const base = Math.floor(56 + rngFac() * 16);
      fAlbCtx.fillStyle = `rgb(${base + 4}, ${base + 2}, ${base - 1})`;
      fAlbCtx.fillRect(x, y, fw - 4, fh - 4);

      const bVal = Math.floor(165 + rngFac() * 45);
      fBumpCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      fBumpCtx.fillRect(x + 1, y + 1, fw - 6, fh - 6);
    }
  }
  // Subtle vertical rain streaks on stone
  for (let s = 0; s < 28; s++) {
    const sx = rngFac() * 512;
    const sy = rngFac() * 260;
    const len = 120 + rngFac() * 220;
    const g = fAlbCtx.createLinearGradient(sx, sy, sx, sy + len);
    g.addColorStop(0, 'rgba(12, 14, 18, 0.28)');
    g.addColorStop(1, 'rgba(12, 14, 18, 0)');
    fAlbCtx.fillStyle = g;
    fAlbCtx.fillRect(sx, sy, 3 + rngFac() * 6, len);
  }
  const facadeMap = track(configureTexture(fAlb, true, 2, 3, anisotropy));
  const facadeBump = track(configureTexture(fBump, false, 2, 3, anisotropy));

  // 4. Park Wet Gravel + Scattered Fallen Leaves
  const [gAlb, gAlbCtx] = makeCanvas(512, 512);
  const rngGrav = seededRandom(5512);
  gAlbCtx.fillStyle = '#1f201e';
  gAlbCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4800; i++) {
    const x = rngGrav() * 512;
    const y = rngGrav() * 512;
    const v = Math.floor(24 + rngGrav() * 34);
    gAlbCtx.fillStyle = `rgb(${v + 4}, ${v + 2}, ${v})`;
    gAlbCtx.fillRect(x, y, 2 + rngGrav() * 2, 2 + rngGrav() * 2);
  }
  // Muted fallen autumn leaves embedded in damp gravel
  const leafPalette = ['#6e4423', '#875728', '#52341c', '#996d32', '#3f2818'];
  for (let i = 0; i < 140; i++) {
    const lx = rngGrav() * 512;
    const ly = rngGrav() * 512;
    gAlbCtx.save();
    gAlbCtx.translate(lx, ly);
    gAlbCtx.rotate(rngGrav() * Math.PI * 2);
    gAlbCtx.fillStyle = leafPalette[Math.floor(rngGrav() * leafPalette.length)];
    gAlbCtx.beginPath();
    gAlbCtx.ellipse(0, 0, 3 + rngGrav() * 4, 1.5 + rngGrav() * 2, 0, 0, Math.PI * 2);
    gAlbCtx.fill();
    gAlbCtx.restore();
  }
  const gravelMap = track(configureTexture(gAlb, true, 6, 14, anisotropy));

  // 5. Park Autumn Lawn (Mossy Earth + Leaf Carpet)
  const [lAlb, lAlbCtx] = makeCanvas(512, 512);
  const rngLawn = seededRandom(9903);
  lAlbCtx.fillStyle = '#161b17';
  lAlbCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3600; i++) {
    const x = rngLawn() * 512;
    const y = rngLawn() * 512;
    const g = Math.floor(24 + rngLawn() * 26);
    lAlbCtx.fillStyle = `rgb(${g - 4}, ${g + 4}, ${g - 6})`;
    lAlbCtx.fillRect(x, y, 3, 3);
  }
  for (let i = 0; i < 420; i++) {
    const lx = rngLawn() * 512;
    const ly = rngLawn() * 512;
    lAlbCtx.save();
    lAlbCtx.translate(lx, ly);
    lAlbCtx.rotate(rngLawn() * Math.PI * 2);
    lAlbCtx.fillStyle = leafPalette[Math.floor(rngLawn() * leafPalette.length)];
    lAlbCtx.globalAlpha = 0.72;
    lAlbCtx.beginPath();
    lAlbCtx.ellipse(0, 0, 3.5 + rngLawn() * 4, 1.8 + rngLawn() * 2.2, 0, 0, Math.PI * 2);
    lAlbCtx.fill();
    lAlbCtx.restore();
  }
  lAlbCtx.globalAlpha = 1;
  const lawnMap = track(configureTexture(lAlb, true, 8, 8, anisotropy));

  // 6. Dark Wool Overcoat Micro-Weave
  const [wAlb, wAlbCtx] = makeCanvas(256, 256);
  const rngWool = seededRandom(3318);
  wAlbCtx.fillStyle = '#14161b';
  wAlbCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const diag = ((x + y) % 8) === 0 ? 6 : 0;
      const v = Math.floor(17 + diag + rngWool() * 7);
      wAlbCtx.fillStyle = `rgb(${v}, ${v + 1}, ${v + 4})`;
      wAlbCtx.fillRect(x, y, 2, 2);
    }
  }
  const woolMap = track(configureTexture(wAlb, true, 3, 4, anisotropy));

  // 7. Old Bark Texture
  const [bAlb, bAlbCtx] = makeCanvas(256, 512);
  const rngBark = seededRandom(4207);
  bAlbCtx.fillStyle = '#221d1a';
  bAlbCtx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 180; i++) {
    const x = rngBark() * 256;
    const w = 2 + rngBark() * 6;
    const v = Math.floor(24 + rngBark() * 26);
    bAlbCtx.fillStyle = `rgb(${v + 4}, ${v}, ${v - 4})`;
    bAlbCtx.fillRect(x, 0, w, 512);
  }
  const barkMap = track(configureTexture(bAlb, true, 2, 3, anisotropy));

  // 8. Autumn Leaf Sprite (alpha-masked organic leaf)
  const [lfCanvas, lfCtx] = makeCanvas(128, 128);
  lfCtx.clearRect(0, 0, 128, 128);
  lfCtx.fillStyle = '#ffffff';
  lfCtx.beginPath();
  lfCtx.moveTo(64, 14);
  lfCtx.bezierCurveTo(92, 34, 108, 62, 86, 94);
  lfCtx.bezierCurveTo(74, 108, 68, 112, 64, 114);
  lfCtx.bezierCurveTo(60, 112, 54, 108, 42, 94);
  lfCtx.bezierCurveTo(20, 62, 36, 34, 64, 14);
  lfCtx.closePath();
  lfCtx.fill();
  // Subtle central vein shading
  lfCtx.strokeStyle = 'rgba(180,140,100,0.5)';
  lfCtx.lineWidth = 2;
  lfCtx.beginPath();
  lfCtx.moveTo(64, 18);
  lfCtx.lineTo(64, 118);
  lfCtx.stroke();
  const leafMap = track(new THREE.CanvasTexture(lfCanvas));
  leafMap.colorSpace = THREE.SRGBColorSpace;
  leafMap.needsUpdate = true;

  // 9. Warm Gaslight Halo Sprite
  const [hCanvas, hCtx] = makeCanvas(256, 256);
  const hGrad = hCtx.createRadialGradient(128, 128, 2, 128, 128, 128);
  hGrad.addColorStop(0, 'rgba(255, 224, 168, 0.95)');
  hGrad.addColorStop(0.22, 'rgba(244, 182, 102, 0.48)');
  hGrad.addColorStop(0.55, 'rgba(205, 138, 68, 0.14)');
  hGrad.addColorStop(1, 'rgba(180, 110, 50, 0.0)');
  hCtx.fillStyle = hGrad;
  hCtx.fillRect(0, 0, 256, 256);
  const haloMap = track(new THREE.CanvasTexture(hCanvas));
  haloMap.colorSpace = THREE.SRGBColorSpace;
  haloMap.needsUpdate = true;

  // 10. Volumetric Gaslight Mist Cone Gradient (top bright -> bottom soft fade)
  const [lcCanvas, lcCtx] = makeCanvas(128, 256);
  const lcGrad = lcCtx.createLinearGradient(0, 0, 0, 256);
  lcGrad.addColorStop(0, 'rgba(255, 206, 138, 0.55)');
  lcGrad.addColorStop(0.28, 'rgba(240, 174, 96, 0.24)');
  lcGrad.addColorStop(0.75, 'rgba(195, 132, 68, 0.06)');
  lcGrad.addColorStop(1, 'rgba(195, 132, 68, 0.0)');
  lcCtx.fillStyle = lcGrad;
  lcCtx.fillRect(0, 0, 128, 256);
  const lightConeMap = track(new THREE.CanvasTexture(lcCanvas));
  lightConeMap.colorSpace = THREE.SRGBColorSpace;
  lightConeMap.needsUpdate = true;

  // 11. Warm European Window Interior Glow with Mullion Shadows
  const [wgCanvas, wgCtx] = makeCanvas(128, 256);
  const wgGrad = wgCtx.createRadialGradient(64, 140, 8, 64, 128, 125);
  wgGrad.addColorStop(0, '#ffcf8a');
  wgGrad.addColorStop(0.55, '#b87236');
  wgGrad.addColorStop(1, '#2c1c12');
  wgCtx.fillStyle = wgGrad;
  wgCtx.fillRect(0, 0, 128, 256);
  // Subtle drape/curtain fold shadow on edges
  wgCtx.fillStyle = 'rgba(18, 14, 16, 0.58)';
  wgCtx.fillRect(0, 0, 20, 256);
  wgCtx.fillRect(108, 0, 20, 256);
  // Classic French window cross mullions
  wgCtx.fillStyle = '#14161b';
  wgCtx.fillRect(60, 0, 8, 256);
  wgCtx.fillRect(0, 82, 128, 7);
  wgCtx.fillRect(0, 168, 128, 7);
  const windowGlowMap = track(new THREE.CanvasTexture(wgCanvas));
  windowGlowMap.colorSpace = THREE.SRGBColorSpace;
  windowGlowMap.needsUpdate = true;

  // 12. Soft Radial Contact Shadow Disc
  const [csCanvas, csCtx] = makeCanvas(256, 256);
  const csGrad = csCtx.createRadialGradient(128, 128, 8, 128, 128, 124);
  csGrad.addColorStop(0, 'rgba(4, 5, 8, 0.85)');
  csGrad.addColorStop(0.55, 'rgba(4, 5, 8, 0.42)');
  csGrad.addColorStop(1, 'rgba(4, 5, 8, 0.0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 256, 256);
  const contactShadowMap = track(new THREE.CanvasTexture(csCanvas));
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;
  contactShadowMap.needsUpdate = true;

  // 13. Feathered Crescent Moon with Atmospheric Halo (zero dark disc cutout)
  const [mCanvas, mCtx] = makeCanvas(256, 256);
  mCtx.clearRect(0, 0, 256, 256);
  const mHalo = mCtx.createRadialGradient(116, 128, 18, 116, 128, 122);
  mHalo.addColorStop(0, 'rgba(196, 214, 240, 0.22)');
  mHalo.addColorStop(0.45, 'rgba(164, 186, 218, 0.08)');
  mHalo.addColorStop(1, 'rgba(140, 165, 200, 0.0)');
  mCtx.fillStyle = mHalo;
  mCtx.fillRect(0, 0, 256, 256);

  const [mDiscCanvas, mDiscCtx] = makeCanvas(256, 256);
  const mDiscGrad = mDiscCtx.createRadialGradient(112, 128, 6, 122, 128, 62);
  mDiscGrad.addColorStop(0, 'rgba(232, 240, 252, 0.96)');
  mDiscGrad.addColorStop(0.84, 'rgba(206, 221, 242, 0.92)');
  mDiscGrad.addColorStop(1, 'rgba(190, 208, 234, 0.0)');
  mDiscCtx.fillStyle = mDiscGrad;
  mDiscCtx.beginPath();
  mDiscCtx.arc(122, 128, 62, 0, Math.PI * 2);
  mDiscCtx.fill();

  // Carve out the waning shadow softly via destination-out so sky fog shows cleanly through
  mDiscCtx.globalCompositeOperation = 'destination-out';
  const mCutGrad = mDiscCtx.createRadialGradient(142, 116, 40, 142, 116, 56);
  mCutGrad.addColorStop(0, 'rgba(0, 0, 0, 1.0)');
  mCutGrad.addColorStop(0.88, 'rgba(0, 0, 0, 0.96)');
  mCutGrad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  mDiscCtx.fillStyle = mCutGrad;
  mDiscCtx.beginPath();
  mDiscCtx.arc(142, 116, 56, 0, Math.PI * 2);
  mDiscCtx.fill();
  mDiscCtx.globalCompositeOperation = 'source-over';
  mCtx.drawImage(mDiscCanvas, 0, 0);

  const moonMap = track(new THREE.CanvasTexture(mCanvas));
  moonMap.colorSpace = THREE.SRGBColorSpace;
  moonMap.needsUpdate = true;

  // 14. Organic Radial-Feathered Puddle Alpha Mask (eliminates sharp oval discs)
  const [pmCanvas, pmCtx] = makeCanvas(256, 256);
  pmCtx.fillStyle = '#000000';
  pmCtx.fillRect(0, 0, 256, 256);
  const rngPuddle = seededRandom(8421);
  for (let i = 0; i < 6; i++) {
    const cx = 128 + (rngPuddle() - 0.5) * 44;
    const cy = 128 + (rngPuddle() - 0.5) * 44;
    const r = 52 + rngPuddle() * 38;
    const pMask = pmCtx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
    pMask.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    pMask.addColorStop(0.6, 'rgba(210, 210, 210, 0.55)');
    pMask.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
    pmCtx.fillStyle = pMask;
    pmCtx.beginPath();
    pmCtx.arc(cx, cy, r, 0, Math.PI * 2);
    pmCtx.fill();
  }
  const puddleMaskMap = track(new THREE.CanvasTexture(pmCanvas));
  puddleMaskMap.colorSpace = THREE.NoColorSpace;
  puddleMaskMap.needsUpdate = true;

  return {
    cobbleMap,
    cobbleBump,
    cobbleRoughness,
    sidewalkMap,
    sidewalkRoughness,
    facadeMap,
    facadeBump,
    gravelMap,
    lawnMap,
    woolMap,
    barkMap,
    leafMap,
    haloMap,
    lightConeMap,
    windowGlowMap,
    contactShadowMap,
    moonMap,
    puddleMaskMap,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}

import * as THREE from 'three';

export interface TextureLibrary {
  snow: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  iceRink: THREE.CanvasTexture;
  frozenRiver: THREE.CanvasTexture;
  panelBeige: THREE.CanvasTexture;
  panelBeigeEmissive: THREE.CanvasTexture;
  panelGray: THREE.CanvasTexture;
  panelGrayEmissive: THREE.CanvasTexture;
  brickSchool: THREE.CanvasTexture;
  brickSchoolEmissive: THREE.CanvasTexture;
  garageDoors: THREE.CanvasTexture[];
  tunnelWall: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  woodFence: THREE.CanvasTexture;
  jacketFabric: THREE.CanvasTexture;
  pantsFabric: THREE.CanvasTexture;
  scarfFabric: THREE.CanvasTexture;
  bootLeather: THREE.CanvasTexture;
  createSignTexture: (
    text: string,
    opts?: {
      subtext?: string;
      bg?: string;
      fg?: string;
      border?: string;
      width?: number;
      height?: number;
      fontSize?: number;
      fontFamily?: string;
      grime?: boolean;
      graffiti?: boolean;
    },
  ) => THREE.CanvasTexture;
  dispose: () => void;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createTextureLibrary(maxAnisotropy: number): TextureLibrary {
  const created: THREE.CanvasTexture[] = [];

  const register = (
    canvas: HTMLCanvasElement,
    isColor = true,
    repeatX = 1,
    repeatY = 1,
    wrap = true,
  ) => {
    const tex = new THREE.CanvasTexture(canvas);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, maxAnisotropy);
    if (wrap) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    } else {
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
    }
    created.push(tex);
    return tex;
  };

  // 1. Snow ground texture
  const snowCanvas = document.createElement('canvas');
  snowCanvas.width = 512;
  snowCanvas.height = 512;
  const sCtx = snowCanvas.getContext('2d')!;
  const randSnow = mulberry32(1989);
  sCtx.fillStyle = '#dde5ee';
  sCtx.fillRect(0, 0, 512, 512);
  // Soft wind drifts
  for (let i = 0; i < 65; i++) {
    const x = randSnow() * 512;
    const y = randSnow() * 512;
    const w = 50 + randSnow() * 140;
    const h = 14 + randSnow() * 38;
    const shade = randSnow() > 0.5 ? 'rgba(255,255,255,0.34)' : 'rgba(182,196,214,0.22)';
    sCtx.fillStyle = shade;
    sCtx.beginPath();
    sCtx.ellipse(x, y, w, h, randSnow() * 0.4, 0, Math.PI * 2);
    sCtx.fill();
  }
  // Subtle sparkle specks
  for (let i = 0; i < 1800; i++) {
    const x = randSnow() * 512;
    const y = randSnow() * 512;
    const r = randSnow() * 1.4;
    sCtx.fillStyle = randSnow() > 0.35 ? 'rgba(255,255,255,0.55)' : 'rgba(160,174,192,0.28)';
    sCtx.fillRect(x, y, r, r);
  }
  const snow = register(snowCanvas, true, 48, 48);

  // 2. Winter salted asphalt road with tire tracks & snowy edges
  const asphaltCanvas = document.createElement('canvas');
  asphaltCanvas.width = 512;
  asphaltCanvas.height = 512;
  const aCtx = asphaltCanvas.getContext('2d')!;
  const randAsp = mulberry32(4211);
  aCtx.fillStyle = '#333840';
  aCtx.fillRect(0, 0, 512, 512);
  // Aggregate noise
  for (let i = 0; i < 5500; i++) {
    const x = randAsp() * 512;
    const y = randAsp() * 512;
    const v = 35 + Math.floor(randAsp() * 44);
    aCtx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    aCtx.fillRect(x, y, 2, 2);
  }
  // Lighter salt/frost patches
  for (let i = 0; i < 16; i++) {
    aCtx.fillStyle = 'rgba(195,205,218,0.12)';
    aCtx.beginPath();
    aCtx.ellipse(randAsp() * 512, randAsp() * 512, 35 + randAsp() * 60, 12 + randAsp() * 35, randAsp() * Math.PI, 0, Math.PI * 2);
    aCtx.fill();
  }
  // Subtle dark wet tire ruts
  aCtx.fillStyle = 'rgba(16,19,24,0.28)';
  aCtx.fillRect(105, 0, 48, 512);
  aCtx.fillRect(359, 0, 48, 512);
  // Faded dashed Soviet white center line
  aCtx.fillStyle = 'rgba(215,220,224,0.52)';
  for (let y = 16; y < 512; y += 96) {
    aCtx.fillRect(251, y, 10, 52);
  }
  // Snow drift along left/right road edges
  const gradL = aCtx.createLinearGradient(0, 0, 68, 0);
  gradL.addColorStop(0, 'rgba(220,229,238,0.82)');
  gradL.addColorStop(1, 'rgba(220,229,238,0)');
  aCtx.fillStyle = gradL;
  aCtx.fillRect(0, 0, 68, 512);
  const gradR = aCtx.createLinearGradient(512, 0, 444, 0);
  gradR.addColorStop(0, 'rgba(220,229,238,0.82)');
  gradR.addColorStop(1, 'rgba(220,229,238,0)');
  aCtx.fillStyle = gradR;
  aCtx.fillRect(444, 0, 68, 512);
  const asphalt = register(asphaltCanvas, true, 1, 8);

  // 3. Hockey rink scratched ice texture
  const iceCanvas = document.createElement('canvas');
  iceCanvas.width = 1024;
  iceCanvas.height = 512;
  const iCtx = iceCanvas.getContext('2d')!;
  const randIce = mulberry32(9901);
  iCtx.fillStyle = '#c8dce8';
  iCtx.fillRect(0, 0, 1024, 512);
  // Cloudy frozen pockets
  for (let i = 0; i < 60; i++) {
    iCtx.fillStyle = randIce() > 0.5 ? 'rgba(235,244,250,0.28)' : 'rgba(154,185,205,0.22)';
    iCtx.beginPath();
    iCtx.ellipse(randIce() * 1024, randIce() * 512, 40 + randIce() * 90, 20 + randIce() * 50, randIce() * Math.PI, 0, Math.PI * 2);
    iCtx.fill();
  }
  // Hockey rink markings
  iCtx.lineWidth = 8;
  iCtx.strokeStyle = 'rgba(196,62,56,0.68)';
  iCtx.beginPath();
  iCtx.moveTo(512, 16);
  iCtx.lineTo(512, 496);
  iCtx.stroke();

  iCtx.lineWidth = 6;
  iCtx.strokeStyle = 'rgba(54,104,168,0.62)';
  iCtx.beginPath();
  iCtx.moveTo(332, 16);
  iCtx.lineTo(332, 496);
  iCtx.moveTo(692, 16);
  iCtx.lineTo(692, 496);
  iCtx.stroke();

  // Center circle & face-off circles
  iCtx.lineWidth = 5;
  iCtx.strokeStyle = 'rgba(54,104,168,0.6)';
  iCtx.beginPath();
  iCtx.arc(512, 256, 62, 0, Math.PI * 2);
  iCtx.stroke();
  iCtx.fillStyle = 'rgba(196,62,56,0.72)';
  iCtx.beginPath();
  iCtx.arc(512, 256, 10, 0, Math.PI * 2);
  iCtx.fill();

  iCtx.strokeStyle = 'rgba(196,62,56,0.58)';
  [
    [195, 140],
    [195, 372],
    [829, 140],
    [829, 372],
  ].forEach(([cx, cy]) => {
    iCtx.beginPath();
    iCtx.arc(cx, cy, 42, 0, Math.PI * 2);
    iCtx.stroke();
  });

  // Goal creases
  iCtx.fillStyle = 'rgba(116,174,212,0.52)';
  iCtx.beginPath();
  iCtx.arc(72, 256, 36, -Math.PI / 2, Math.PI / 2);
  iCtx.fill();
  iCtx.beginPath();
  iCtx.arc(952, 256, 36, Math.PI / 2, -Math.PI / 2);
  iCtx.fill();

  // Skate scratches across the ice
  iCtx.lineWidth = 1.2;
  for (let i = 0; i < 420; i++) {
    const sx = randIce() * 1024;
    const sy = randIce() * 512;
    const rad = 18 + randIce() * 65;
    const a0 = randIce() * Math.PI * 2;
    iCtx.strokeStyle = `rgba(255,255,255,${0.18 + randIce() * 0.25})`;
    iCtx.beginPath();
    iCtx.arc(sx, sy, rad, a0, a0 + 0.5 + randIce() * 1.1);
    iCtx.stroke();
  }
  const iceRink = register(iceCanvas, true, 1, 1, false);

  // 4. Frozen river ice & wind-swept snow
  const riverCanvas = document.createElement('canvas');
  riverCanvas.width = 512;
  riverCanvas.height = 512;
  const rCtx = riverCanvas.getContext('2d')!;
  const randRiv = mulberry32(7731);
  rCtx.fillStyle = '#aebfcc';
  rCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 70; i++) {
    rCtx.fillStyle = randRiv() > 0.45 ? 'rgba(220,231,240,0.4)' : 'rgba(112,136,158,0.28)';
    rCtx.beginPath();
    rCtx.ellipse(randRiv() * 512, randRiv() * 512, 45 + randRiv() * 110, 18 + randRiv() * 44, 0.2, 0, Math.PI * 2);
    rCtx.fill();
  }
  const frozenRiver = register(riverCanvas, true, 16, 8);

  // 5. Soviet Panel Building Facade helper (albedo + emissive window mask)
  const makePanelFacade = (
    baseColor: string,
    seamColor: string,
    cols: number,
    rows: number,
    seed: number,
    litChance: number,
    isBrick = false,
  ) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;

    const ec = document.createElement('canvas');
    ec.width = 512;
    ec.height = 512;
    const ectx = ec.getContext('2d')!;
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, 512, 512);

    const rnd = mulberry32(seed);
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle weathering or brick grain
    if (isBrick) {
      for (let y = 0; y < 512; y += 8) {
        const offset = (y / 8) % 2 === 0 ? 0 : 12;
        for (let x = -12; x < 512; x += 24) {
          const shift = Math.floor((rnd() - 0.5) * 18);
          ctx.fillStyle = `rgba(${shift > 0 ? 255 : 0},${shift > 0 ? 235 : 0},${shift > 0 ? 210 : 0},${Math.abs(shift) / 140})`;
          ctx.fillRect(x + offset, y, 22, 6);
        }
      }
      ctx.strokeStyle = 'rgba(40,34,30,0.18)';
      ctx.lineWidth = 1;
      for (let y = 0; y < 512; y += 8) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(512, y);
        ctx.stroke();
      }
    } else {
      // Precast panel weathering stains
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(60,64,70,0.08)' : 'rgba(230,235,240,0.06)';
        ctx.fillRect(rnd() * 512, rnd() * 512, 30 + rnd() * 80, 40 + rnd() * 140);
      }
    }

    const cellW = 512 / cols;
    const cellH = 512 / rows;

    // Concrete panel joints
    if (!isBrick) {
      ctx.strokeStyle = seamColor;
      ctx.lineWidth = 3;
      for (let x = 0; x <= cols; x++) {
        ctx.beginPath();
        ctx.moveTo(x * cellW, 0);
        ctx.lineTo(x * cellW, 512);
        ctx.stroke();
      }
      for (let y = 0; y <= rows; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * cellH);
        ctx.lineTo(512, y * cellH);
        ctx.stroke();
      }
    }

    // Windows
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const padX = cellW * 0.24;
        const padY = cellH * 0.22;
        const wx = col * cellW + padX;
        const wy = r * cellH + padY;
        const ww = cellW - padX * 2;
        const wh = cellH - padY * 2;

        // Window frame
        ctx.fillStyle = '#d4d8dc';
        ctx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);

        const isLit = rnd() < litChance;
        if (isLit) {
          const warm = rnd() > 0.22;
          const glow = warm ? (rnd() > 0.5 ? '#f6c87a' : '#e6a85c') : '#b8d8e8';
          ctx.fillStyle = glow;
          ctx.fillRect(wx, wy, ww, wh);
          ectx.fillStyle = glow;
          ectx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
          // Curtain shadow
          ctx.fillStyle = 'rgba(110,70,35,0.28)';
          ctx.fillRect(wx, wy, ww * 0.25, wh);
          ctx.fillRect(wx + ww * 0.78, wy, ww * 0.22, wh);
        } else {
          ctx.fillStyle = rnd() > 0.5 ? '#26313d' : '#1e2732';
          ctx.fillRect(wx, wy, ww, wh);
          // Frosty sky reflection stripe
          ctx.fillStyle = 'rgba(155,180,206,0.16)';
          ctx.fillRect(wx + 2, wy + 2, ww * 0.45, wh * 0.35);
        }

        // Soviet wooden window mullions
        ctx.strokeStyle = '#d4d8dc';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(wx + ww * 0.5, wy);
        ctx.lineTo(wx + ww * 0.5, wy + wh);
        ctx.moveTo(wx, wy + wh * 0.36);
        ctx.lineTo(wx + ww, wy + wh * 0.36);
        ctx.stroke();

        // Darken emissive across mullions
        ectx.strokeStyle = '#000000';
        ectx.lineWidth = 3;
        ectx.beginPath();
        ectx.moveTo(wx + ww * 0.5, wy);
        ectx.lineTo(wx + ww * 0.5, wy + wh);
        ectx.moveTo(wx, wy + wh * 0.36);
        ectx.lineTo(wx + ww, wy + wh * 0.36);
        ectx.stroke();

        // Slight snow sill
        ctx.fillStyle = '#dce4ec';
        ctx.fillRect(wx - 4, wy + wh + 2, ww + 8, 4);
      }
    }

    return {
      map: register(c, true, 1, 1),
      emissive: register(ec, true, 1, 1),
    };
  };

  const pBeige = makePanelFacade('#9b9587', '#6c685f', 4, 5, 1101, 0.36, false);
  const pGray = makePanelFacade('#879098', '#5e656d', 4, 5, 2202, 0.32, false);
  const pBrick = makePanelFacade('#8a5c4a', '#593a2f', 4, 3, 3303, 0.42, true);

  // 6. Corrugated garage doors (muted late-Soviet hues)
  const garageColors = [
    { base: '#4a6470', rust: '#5f3b2c' },
    { base: '#516351', rust: '#5c3c2a' },
    { base: '#6e5245', rust: '#4a2d21' },
    { base: '#5f6870', rust: '#5b3c2c' },
  ];
  const garageDoors = garageColors.map((gc, idx) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const rnd = mulberry32(4400 + idx * 91);
    ctx.fillStyle = gc.base;
    ctx.fillRect(0, 0, 256, 256);
    // Vertical ribs
    for (let x = 0; x < 256; x += 16) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x, 0, 4, 256);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x + 4, 0, 3, 256);
    }
    // Double door split line
    ctx.fillStyle = '#1f2328';
    ctx.fillRect(125, 0, 6, 256);
    // Rust patches near bottom & snow frost
    for (let i = 0; i < 20; i++) {
      ctx.fillStyle = gc.rust;
      ctx.globalAlpha = 0.28 + rnd() * 0.3;
      ctx.fillRect(rnd() * 256, 170 + rnd() * 80, 12 + rnd() * 34, 8 + rnd() * 26);
    }
    ctx.globalAlpha = 1;
    // Stenciled garage number
    ctx.fillStyle = 'rgba(235,230,218,0.75)';
    ctx.font = 'bold 34px Oswald, sans-serif';
    ctx.fillText(String(12 + idx * 17), 22, 54);
    // Lock handle
    ctx.fillStyle = '#202428';
    ctx.fillRect(114, 124, 28, 12);
    // Frame border
    ctx.strokeStyle = '#31373d';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 246, 246);
    return register(c, true, 1, 1, false);
  });

  // 7. Tunnel concrete stained tiles
  const tunnelCanvas = document.createElement('canvas');
  tunnelCanvas.width = 512;
  tunnelCanvas.height = 512;
  const tCtx = tunnelCanvas.getContext('2d')!;
  const randTun = mulberry32(5521);
  tCtx.fillStyle = '#737673';
  tCtx.fillRect(0, 0, 512, 512);
  // Concrete slab grid
  tCtx.strokeStyle = '#4f524f';
  tCtx.lineWidth = 3;
  for (let y = 0; y < 512; y += 64) {
    tCtx.beginPath();
    tCtx.moveTo(0, y);
    tCtx.lineTo(512, y);
    tCtx.stroke();
  }
  for (let x = 0; x < 512; x += 128) {
    tCtx.beginPath();
    tCtx.moveTo(x, 0);
    tCtx.lineTo(x, 512);
    tCtx.stroke();
  }
  // Vertical water drip streaks & dark base grime
  for (let i = 0; i < 45; i++) {
    const x = randTun() * 512;
    tCtx.fillStyle = 'rgba(38,40,36,0.28)';
    tCtx.fillRect(x, 0, 3 + randTun() * 8, 90 + randTun() * 340);
  }
  const baseGrime = tCtx.createLinearGradient(0, 512, 0, 320);
  baseGrime.addColorStop(0, 'rgba(26,28,26,0.72)');
  baseGrime.addColorStop(1, 'rgba(26,28,26,0)');
  tCtx.fillStyle = baseGrime;
  tCtx.fillRect(0, 320, 512, 192);
  // Yellow-black hazard strip near bottom
  for (let x = 0; x < 512; x += 32) {
    tCtx.fillStyle = (x / 32) % 2 === 0 ? 'rgba(195,160,55,0.48)' : 'rgba(28,30,32,0.52)';
    tCtx.fillRect(x, 420, 32, 20);
  }
  const tunnelWall = register(tunnelCanvas, true, 3, 1);

  // 8. Generic weathered concrete
  const concCanvas = document.createElement('canvas');
  concCanvas.width = 256;
  concCanvas.height = 256;
  const cCtx = concCanvas.getContext('2d')!;
  const randC = mulberry32(6610);
  cCtx.fillStyle = '#8b9094';
  cCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const v = 108 + Math.floor(randC() * 48);
    cCtx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    cCtx.fillRect(randC() * 256, randC() * 256, 3, 3);
  }
  cCtx.strokeStyle = 'rgba(55,60,65,0.28)';
  cCtx.lineWidth = 2;
  cCtx.strokeRect(2, 2, 252, 252);
  const concrete = register(concCanvas, true, 4, 4);

  // 9. Painted wooden rink fence
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 256;
  woodCanvas.height = 128;
  const wCtx = woodCanvas.getContext('2d')!;
  wCtx.fillStyle = '#d4dce2';
  wCtx.fillRect(0, 0, 256, 128);
  // Blue top rail & red lower stripe (classic Soviet hockey box)
  wCtx.fillStyle = '#2d5c8a';
  wCtx.fillRect(0, 0, 256, 20);
  wCtx.fillStyle = '#a83c36';
  wCtx.fillRect(0, 96, 256, 32);
  // Vertical plank joints
  wCtx.strokeStyle = 'rgba(40,50,60,0.25)';
  wCtx.lineWidth = 2;
  for (let x = 0; x < 256; x += 32) {
    wCtx.beginPath();
    wCtx.moveTo(x, 0);
    wCtx.lineTo(x, 128);
    wCtx.stroke();
  }
  const woodFence = register(woodCanvas, true, 4, 1);

  // 10. Player body textures (authentic 1989 winter streetwear)
  // Quilted dark olive/charcoal winter puffer jacket
  const jCanvas = document.createElement('canvas');
  jCanvas.width = 256;
  jCanvas.height = 256;
  const jCtx = jCanvas.getContext('2d')!;
  jCtx.fillStyle = '#2a363b';
  jCtx.fillRect(0, 0, 256, 256);
  // Quilted horizontal baffles
  for (let y = 0; y < 256; y += 32) {
    const g = jCtx.createLinearGradient(0, y, 0, y + 32);
    g.addColorStop(0, 'rgba(10,14,18,0.42)');
    g.addColorStop(0.5, 'rgba(92,114,122,0.16)');
    g.addColorStop(1, 'rgba(10,14,18,0.42)');
    jCtx.fillStyle = g;
    jCtx.fillRect(0, y, 256, 32);
  }
  const jacketFabric = register(jCanvas, true, 1, 1);

  // Dark navy athletic trousers with classic double white side stripe
  const pCanvas = document.createElement('canvas');
  pCanvas.width = 256;
  pCanvas.height = 256;
  const ptCtx = pCanvas.getContext('2d')!;
  ptCtx.fillStyle = '#1d2533';
  ptCtx.fillRect(0, 0, 256, 256);
  // Subtle fabric weave
  for (let y = 0; y < 256; y += 4) {
    ptCtx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.04)';
    ptCtx.fillRect(0, y, 256, 2);
  }
  // White side stripes (placed on outer seam)
  ptCtx.fillStyle = '#d8e0e8';
  ptCtx.fillRect(10, 0, 9, 256);
  ptCtx.fillRect(26, 0, 9, 256);
  const pantsFabric = register(pCanvas, true, 1, 1);

  // Knitted burgundy/grey striped wool scarf
  const scCanvas = document.createElement('canvas');
  scCanvas.width = 256;
  scCanvas.height = 256;
  const scCtx = scCanvas.getContext('2d')!;
  scCtx.fillStyle = '#7c2e2c';
  scCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 36) {
    scCtx.fillStyle = y % 72 === 0 ? '#c8c0b4' : '#3a2224';
    scCtx.fillRect(0, y, 256, 12);
  }
  // Rib knit lines
  for (let x = 0; x < 256; x += 6) {
    scCtx.fillStyle = 'rgba(0,0,0,0.16)';
    scCtx.fillRect(x, 0, 2, 256);
  }
  const scarfFabric = register(scCanvas, true, 1, 1);

  // Scuffed winter leather boot
  const bCanvas = document.createElement('canvas');
  bCanvas.width = 256;
  bCanvas.height = 256;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#2b2420';
  bCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 180; i++) {
    bCtx.fillStyle = 'rgba(180,175,170,0.08)';
    bCtx.fillRect(Math.random() * 256, Math.random() * 256, 6 + Math.random() * 14, 2);
  }
  const bootLeather = register(bCanvas, true, 1, 1);

  // Helper for crisp Cyrillic signage & graffiti tags
  const createSignTexture = (
    text: string,
    opts: {
      subtext?: string;
      bg?: string;
      fg?: string;
      border?: string;
      width?: number;
      height?: number;
      fontSize?: number;
      fontFamily?: string;
      grime?: boolean;
      graffiti?: boolean;
    } = {},
  ) => {
    const w = opts.width ?? 512;
    const h = opts.height ?? 160;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;

    if (opts.bg === 'transparent') {
      ctx.clearRect(0, 0, w, h);
    } else {
      ctx.fillStyle = opts.bg ?? '#a62e29';
      ctx.fillRect(0, 0, w, h);
    }

    if (opts.border) {
      ctx.strokeStyle = opts.border;
      ctx.lineWidth = 8;
      ctx.strokeRect(10, 10, w - 20, h - 20);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (opts.graffiti) {
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(-0.04);
      ctx.font = `700 ${opts.fontSize ?? 72}px ${opts.fontFamily ?? 'Oswald, sans-serif'}`;
      // Spray shadow
      ctx.fillStyle = 'rgba(15,15,15,0.65)';
      ctx.fillText(text, 4, 5);
      ctx.fillStyle = opts.fg ?? '#e8edf2';
      ctx.fillText(text, 0, 0);
      // Paint drips
      for (let i = 0; i < 14; i++) {
        const dx = (Math.random() - 0.5) * w * 0.7;
        const dy = (opts.fontSize ?? 72) * 0.34;
        ctx.fillStyle = opts.fg ?? '#e8edf2';
        ctx.fillRect(dx, dy, 3 + Math.random() * 2, 10 + Math.random() * 28);
      }
      ctx.restore();
    } else {
      ctx.fillStyle = opts.fg ?? '#f5f0e6';
      const fontSize = opts.fontSize ?? (opts.subtext ? 56 : 74);
      ctx.font = `700 ${fontSize}px ${opts.fontFamily ?? 'Oswald, sans-serif'}`;
      ctx.fillText(text, w / 2, opts.subtext ? h * 0.43 : h * 0.52);

      if (opts.subtext) {
        ctx.font = `600 ${Math.round(fontSize * 0.36)}px Manrope, sans-serif`;
        ctx.fillStyle = opts.fg ?? '#f5f0e6';
        ctx.globalAlpha = 0.88;
        ctx.fillText(opts.subtext, w / 2, h * 0.76);
        ctx.globalAlpha = 1;
      }
    }

    if (opts.grime) {
      for (let i = 0; i < 24; i++) {
        ctx.fillStyle = 'rgba(20,22,24,0.1)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 12 + Math.random() * 44, 6 + Math.random() * 24);
      }
    }

    return register(c, true, 1, 1, false);
  };

  return {
    snow,
    asphalt,
    iceRink,
    frozenRiver,
    panelBeige: pBeige.map,
    panelBeigeEmissive: pBeige.emissive,
    panelGray: pGray.map,
    panelGrayEmissive: pGray.emissive,
    brickSchool: pBrick.map,
    brickSchoolEmissive: pBrick.emissive,
    garageDoors,
    tunnelWall,
    concrete,
    woodFence,
    jacketFabric,
    pantsFabric,
    scarfFabric,
    bootLeather,
    createSignTexture,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}

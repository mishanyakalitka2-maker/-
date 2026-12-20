import * as THREE from 'three';
import {
  ColliderBox,
  ICE_RINK_BOUNDS,
  RIVER_START_Z,
  ROADS,
  TERRAIN_SIZE,
  TUNNEL_BOUNDS,
  groundHeightAt,
} from './worldData';
import { TextureLibrary } from './textures';

export interface BuiltWorld {
  root: THREE.Group;
  colliders: ColliderBox[];
  windowMaterials: THREE.MeshStandardMaterial[];
  lampBulbMaterials: THREE.MeshStandardMaterial[];
  warmPointLights: { light: THREE.PointLight; baseIntensity: number }[];
  fireMeshes: THREE.Mesh[];
  fireLight: THREE.PointLight | null;
  snowPoints: THREE.Points;
  boomboxLed: THREE.MeshBasicMaterial;
  updateDynamic: (
    elapsed: number,
    dt: number,
    playerX: number,
    playerZ: number,
    blizzardFactor?: number,
  ) => void;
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

export function buildKazanWorld(textures: TextureLibrary, isSoftwareGl: boolean): BuiltWorld {
  const root = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const windowMaterials: THREE.MeshStandardMaterial[] = [];
  const lampBulbMaterials: THREE.MeshStandardMaterial[] = [];
  const warmPointLights: { light: THREE.PointLight; baseIntensity: number }[] = [];
  const fireMeshes: THREE.Mesh[] = [];
  const disposables: { dispose: () => void }[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const addCollider = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    minY: number,
    maxY: number,
    label?: string,
  ) => {
    colliders.push({
      minX: cx - w * 0.5,
      maxX: cx + w * 0.5,
      minZ: cz - d * 0.5,
      maxZ: cz + d * 0.5,
      minY,
      maxY,
      label,
    });
  };

  const rnd = mulberry32(198904);

  // =========================================================================
  // SHARED PBR MATERIALS
  // =========================================================================
  const snowMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.snow,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.concrete,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );
  const darkConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.concrete,
      color: 0x676d73,
      roughness: 0.9,
      metalness: 0.04,
    }),
  );
  const metalDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2c3238,
      roughness: 0.44,
      metalness: 0.78,
    }),
  );
  const metalRustMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c3e32,
      roughness: 0.78,
      metalness: 0.35,
    }),
  );
  const woodBenchMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6b4f3a,
      roughness: 0.85,
      metalness: 0.02,
    }),
  );
  const roofSnowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdce4ec,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );
  const warmGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4c87c,
      emissive: 0xe69f45,
      emissiveIntensity: 0.85,
      roughness: 0.18,
      metalness: 0.25,
    }),
  );
  windowMaterials.push(warmGlassMat);

  const lampBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffe4aa,
      emissive: 0xffb347,
      emissiveIntensity: 1.6,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );
  lampBulbMaterials.push(lampBulbMat);

  const makeBuildingMat = (
    map: THREE.CanvasTexture,
    emissiveMap: THREE.CanvasTexture,
    tint: number,
  ) => {
    const m = trackMat(
      new THREE.MeshStandardMaterial({
        map,
        color: tint,
        emissive: 0xffcb80,
        emissiveMap,
        emissiveIntensity: 0.65,
        roughness: 0.86,
        metalness: 0.02,
      }),
    );
    windowMaterials.push(m);
    return m;
  };

  const panelMats = [
    makeBuildingMat(textures.panelBeige, textures.panelBeigeEmissive, 0xffffff),
    makeBuildingMat(textures.panelGray, textures.panelGrayEmissive, 0xffffff),
    makeBuildingMat(textures.panelBeige, textures.panelBeigeEmissive, 0xd8d2c6),
    makeBuildingMat(textures.panelGray, textures.panelGrayEmissive, 0xc3d0cc),
  ];
  const brickMat = makeBuildingMat(textures.brickSchool, textures.brickSchoolEmissive, 0xffffff);

  // =========================================================================
  // 1. CONTINUOUS TERRAIN & FROZEN KAZANKA RIVER
  // =========================================================================
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, 96, 96));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    posAttr.setY(i, groundHeightAt(vx, vz));
  }
  terrainGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(terrainGeo, snowMat);
  terrain.receiveShadow = true;
  root.add(terrain);

  // Frozen Kazanka River sheet
  const riverMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.frozenRiver,
      color: 0xd0e2ef,
      roughness: 0.24,
      metalness: 0.08,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
    }),
  );
  const riverPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(TERRAIN_SIZE, 420)), riverMat);
  riverPlane.rotation.x = -Math.PI / 2;
  riverPlane.position.set(0, -1.25, RIVER_START_Z - 210);
  riverPlane.receiveShadow = true;
  root.add(riverPlane);

  // Distant north riverbank snow ridge & Kazan Kremlin / TV Tower silhouettes
  const bankRidge = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(TERRAIN_SIZE, 9, 46)),
    roofSnowMat,
  );
  bankRidge.position.set(0, 2.5, -430);
  root.add(bankRidge);

  const kremlinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xced5dc, roughness: 0.9, metalness: 0.02 }),
  );
  const towerRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x864c43, roughness: 0.85, metalness: 0.06 }),
  );
  const kremlinWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(190, 14, 8)), kremlinMat);
  kremlinWall.position.set(-15, 11, -412);
  root.add(kremlinWall);
  // Stylized distant Spasskaya/wall towers
  [-95, -55, -15, 25, 65].forEach((tx, idx) => {
    const tBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11, 22 + (idx % 2) * 5, 11)), kremlinMat);
    tBase.position.set(tx, 16, -410);
    root.add(tBase);
    const spire = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(7.5, 18, 4)), towerRedMat);
    spire.rotation.y = Math.PI / 4;
    spire.position.set(tx, 34 + (idx % 2) * 5, -410);
    root.add(spire);
  });
  // Iconic tiered red-brick Syuyumbike tower silhouette
  const syuyumGroup = new THREE.Group();
  syuyumGroup.position.set(-38, 12, -415);
  const tiers = [
    { w: 12, h: 18, y: 9 },
    { w: 9.5, h: 14, y: 25 },
    { w: 7, h: 12, y: 38 },
    { w: 4.5, h: 11, y: 49.5 },
  ];
  tiers.forEach((tr) => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(tr.w, tr.h, tr.w)), towerRedMat);
    m.position.y = tr.y;
    syuyumGroup.add(m);
  });
  const sySpire = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.8, 14, 8)), metalDarkMat);
  sySpire.position.y = 62;
  syuyumGroup.add(sySpire);
  root.add(syuyumGroup);

  // Distant Kazan TV Tower on east horizon
  const tvTower = new THREE.Group();
  tvTower.position.set(175, 4, -405);
  const tvBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(2.2, 9.5, 105, 6)),
    metalDarkMat,
  );
  tvBase.position.y = 52.5;
  tvTower.add(tvBase);
  const tvTip = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(2.2, 8, 8)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xe6654a })),
  );
  tvTip.position.y = 107;
  tvTower.add(tvTip);
  root.add(tvTower);

  // Embankment concrete wall & railing
  const embWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(380, 1.3, 1.2)), concreteMat);
  embWall.position.set(0, 0.55, -176);
  embWall.castShadow = true;
  embWall.receiveShadow = true;
  root.add(embWall);
  // Leave a central viewing opening toward river
  addCollider(-105, -176, 170, 1.4, 0, 1.6);
  addCollider(105, -176, 170, 1.4, 0, 1.6);

  // =========================================================================
  // 2. ROAD NETWORK (offset Y=+0.05 with polygonOffset to avoid Z-fighting)
  // =========================================================================
  const roadMatEW = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.asphalt,
      roughness: 0.72,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const roadTexNS = textures.asphalt.clone();
  roadTexNS.needsUpdate = true;
  roadTexNS.rotation = 0;
  roadTexNS.repeat.set(1, 14);
  disposables.push(roadTexNS);
  const roadMatNS = trackMat(
    new THREE.MeshStandardMaterial({
      map: roadTexNS,
      roughness: 0.72,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );

  const roadTexEW = textures.asphalt.clone();
  roadTexEW.needsUpdate = true;
  roadTexEW.rotation = Math.PI / 2;
  roadTexEW.center.set(0.5, 0.5);
  roadTexEW.repeat.set(1, 16);
  disposables.push(roadTexEW);
  roadMatEW.map = roadTexEW;

  ROADS.forEach((r, idx) => {
    const isEW = r.w > r.d;
    const mesh = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(r.w, r.d)),
      isEW ? roadMatEW : roadMatNS,
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(r.x, 0.045 + idx * 0.002, r.z);
    mesh.receiveShadow = true;
    root.add(mesh);
  });

  // Helper: Soviet apartment panel building (5-story Khrushchevka or 9-story Brezhnevka)
  const addApartmentBuilding = (
    x: number,
    z: number,
    w: number,
    d: number,
    floors: number,
    rotY = 0,
    styleIdx = 0,
    hasBalconies = true,
  ) => {
    const h = floors * 3.15;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;

    const baseMat = styleIdx === 4 ? brickMat : panelMats[styleIdx % panelMats.length];
    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), baseMat);
    body.position.y = h * 0.5;
    body.castShadow = !isSoftwareGl;
    body.receiveShadow = true;
    g.add(body);

    // Concrete foundation plinth
    const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.35, 1.4, d + 0.35)), darkConcreteMat);
    plinth.position.y = 0.7;
    g.add(plinth);

    // Roof parapet + snow slab
    const roofRim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.6, 0.75, d + 0.6)), darkConcreteMat);
    roofRim.position.y = h + 0.35;
    g.add(roofRim);

    const snowCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w - 0.1, 0.35, d - 0.1)), roofSnowMat);
    snowCap.position.y = h + 0.68;
    g.add(snowCap);

    // Elevator shaft / roof vent blocks
    const shaftCount = Math.max(1, Math.floor(w / 18));
    for (let i = 0; i < shaftCount; i++) {
      const sx = -w * 0.32 + (shaftCount > 1 ? (i / (shaftCount - 1)) * w * 0.64 : 0);
      const shaft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 2.2, 3.0)), concreteMat);
      shaft.position.set(sx, h + 1.5, 0);
      g.add(shaft);
    }

    // Entrance canopies (подъезды) facing local +Z
    const entranceCount = Math.max(1, Math.floor(w / 14));
    for (let i = 0; i < entranceCount; i++) {
      const ex = -w * 0.35 + (entranceCount > 1 ? (i / (entranceCount - 1)) * w * 0.7 : 0);
      const door = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.7, 2.35, 0.25)), metalDarkMat);
      door.position.set(ex, 1.18, d * 0.5 + 0.12);
      g.add(door);

      const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 0.24, 1.8)), darkConcreteMat);
      canopy.position.set(ex, 2.65, d * 0.5 + 0.85);
      g.add(canopy);

      const bulb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 0.14, 0.24)), lampBulbMat);
      bulb.position.set(ex, 2.48, d * 0.5 + 0.85);
      g.add(bulb);
    }

    // Balconies on long facade (+Z)
    if (hasBalconies && w >= 16) {
      const cols = Math.floor(w / 7.5);
      for (let f = 1; f < floors; f++) {
        for (let c = 0; c < cols; c++) {
          if ((f + c) % 3 === 0) continue; // slight real-world variation
          const bx = -w * 0.36 + (cols > 1 ? (c / (cols - 1)) * w * 0.72 : 0);
          const bal = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.1, 1.05, 1.1)), concreteMat);
          bal.position.set(bx, f * 3.15 + 0.65, d * 0.5 + 0.55);
          g.add(bal);
        }
      }
    }

    root.add(g);

    // Axis-aligned collider matching rotation (0 / PI or PI/2 / -PI/2)
    const rotated = Math.abs(Math.sin(rotY)) > 0.5;
    addCollider(x, z, rotated ? d : w, rotated ? w : d, 0, h + 1, 'building');
  };

  // Helper: Sign board mesh
  const makeSignBoard = (
    text: string,
    w: number,
    h: number,
    opts?: Parameters<TextureLibrary['createSignTexture']>[1],
  ) => {
    const tex = textures.createSignTexture(text, opts);
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: opts?.graffiti ? 0.92 : 0.42,
        metalness: opts?.graffiti ? 0.0 : 0.18,
        emissive: opts?.graffiti ? 0x000000 : 0xffffff,
        emissiveMap: opts?.graffiti ? undefined : tex,
        emissiveIntensity: opts?.graffiti ? 0 : 0.38,
        transparent: opts?.bg === 'transparent',
      }),
    );
    if (!opts?.graffiti) {
      windowMaterials.push(mat);
    }
    return new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, h)), mat);
  };

  // Helper: Composite Soviet car (ВАЗ-2106 / Жигули)
  const addLadaCar = (x: number, z: number, rotY: number, paintHex: number) => {
    const car = new THREE.Group();
    car.position.set(x, 0, z);
    car.rotation.y = rotY;

    const paintMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: paintHex,
        roughness: 0.36,
        metalness: 0.38,
        clearcoat: 0.65,
        clearcoatRoughness: 0.25,
      }),
    );
    const glassMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x202d38,
        roughness: 0.14,
        metalness: 0.85,
      }),
    );
    const tireMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1a1c1f, roughness: 0.94, metalness: 0.0 }),
    );
    const chromeMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xc8d0d6, roughness: 0.2, metalness: 0.92 }),
    );
    const headMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff0c8,
        emissive: 0xffd27d,
        emissiveIntensity: 0.45,
        roughness: 0.2,
      }),
    );
    const tailMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xb8322a,
        emissive: 0x992018,
        emissiveIntensity: 0.35,
        roughness: 0.25,
      }),
    );

    // Lower hull
    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.72, 0.62, 4.15)), paintMat);
    body.position.y = 0.6;
    body.castShadow = !isSoftwareGl;
    car.add(body);

    // Cabin greenhouse
    const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.52, 0.56, 2.05)), paintMat);
    cabin.position.set(0, 1.15, 0.1);
    car.add(cabin);

    // Roof snow dusting
    const snowRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.44, 0.08, 1.92)), roofSnowMat);
    snowRoof.position.set(0, 1.46, 0.1);
    car.add(snowRoof);

    // Windows strip
    const windshield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.44, 0.42, 0.08)), glassMat);
    windshield.position.set(0, 1.16, -0.92);
    windshield.rotation.x = 0.25;
    car.add(windshield);
    const rearGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.44, 0.42, 0.08)), glassMat);
    rearGlass.position.set(0, 1.16, 1.12);
    rearGlass.rotation.x = -0.22;
    car.add(rearGlass);
    const sideGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.56, 0.38, 1.68)), glassMat);
    sideGlass.position.set(0, 1.16, 0.1);
    car.add(sideGlass);

    // Chrome bumpers
    const fBumper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.82, 0.14, 0.18)), chromeMat);
    fBumper.position.set(0, 0.4, -2.1);
    car.add(fBumper);
    const rBumper = fBumper.clone();
    rBumper.position.z = 2.1;
    car.add(rBumper);

    // Twin round headlights & taillights
    [-0.58, -0.36, 0.36, 0.58].forEach((hx) => {
      const hl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 10)), headMat);
      hl.rotation.x = Math.PI / 2;
      hl.position.set(hx, 0.68, -2.08);
      car.add(hl);
    });
    [-0.58, 0.58].forEach((tx) => {
      const tl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.14, 0.06)), tailMat);
      tl.position.set(tx, 0.66, 2.08);
      car.add(tl);
    });

    // Wheels
    const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12));
    const hubGeo = trackGeo(new THREE.CylinderGeometry(0.15, 0.15, 0.24, 10));
    [
      [-0.84, 0.32, -1.32],
      [0.84, 0.32, -1.32],
      [-0.84, 0.32, 1.3],
      [0.84, 0.32, 1.3],
    ].forEach(([wx, wy, wz]) => {
      const wMesh = new THREE.Mesh(wheelGeo, tireMat);
      wMesh.rotation.z = Math.PI / 2;
      wMesh.position.set(wx, wy, wz);
      car.add(wMesh);
      const hub = new THREE.Mesh(hubGeo, chromeMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(wx, wy, wz);
      car.add(hub);
    });

    root.add(car);
    const rotated = Math.abs(Math.sin(rotY)) > 0.5;
    addCollider(x, z, rotated ? 4.3 : 1.9, rotated ? 1.9 : 4.3, 0, 1.6, 'car');
  };

  // Helper: Soviet wooden courtyard bench
  const addBench = (x: number, z: number, rotY = 0) => {
    const b = new THREE.Group();
    b.position.set(x, 0, z);
    b.rotation.y = rotY;
    const seat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 0.09, 0.48)), woodBenchMat);
    seat.position.y = 0.46;
    b.add(seat);
    const back = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 0.42, 0.08)), woodBenchMat);
    back.position.set(0, 0.78, -0.22);
    back.rotation.x = -0.14;
    b.add(back);
    [-0.85, 0.85].forEach((lx) => {
      const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.46, 0.42)), metalDarkMat);
      leg.position.set(lx, 0.23, 0);
      b.add(leg);
    });
    root.add(b);
  };

  // Helper: Soviet glass/concrete bus stop pavilion («ОСТАНОВКА»)
  const addBusStop = (x: number, z: number, rotY = 0) => {
    const bs = new THREE.Group();
    bs.position.set(x, 0, z);
    bs.rotation.y = rotY;
    const backWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.4, 2.7, 0.24)), concreteMat);
    backWall.position.set(0, 1.35, -1.2);
    bs.add(backWall);
    const sideL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 2.7, 2.6)), concreteMat);
    sideL.position.set(-3.1, 1.35, 0);
    bs.add(sideL);
    const sideR = sideL.clone();
    sideR.position.x = 3.1;
    bs.add(sideR);
    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.0, 0.28, 3.3)), darkConcreteMat);
    roof.position.set(0, 2.8, 0.1);
    bs.add(roof);
    const roofSnow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.8, 0.18, 3.1)), roofSnowMat);
    roofSnow.position.set(0, 3.02, 0.1);
    bs.add(roofSnow);
    const sign = makeSignBoard('ОСТАНОВКА', 3.4, 0.62, {
      bg: '#2b4f78',
      fg: '#f2f4f7',
      border: '#dce4ec',
      fontSize: 42,
    });
    sign.position.set(0, 3.18, 1.76);
    bs.add(sign);
    const bench = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, 0.09, 0.48)), woodBenchMat);
    bench.position.set(0, 0.48, -0.78);
    bs.add(bench);
    root.add(bs);
    addCollider(x, z, Math.abs(Math.sin(rotY)) > 0.5 ? 2.8 : 6.6, Math.abs(Math.sin(rotY)) > 0.5 ? 6.6 : 2.8, 0, 3.1);
  };

  // =========================================================================
  // 3. DISTRICT 1: ДВОР И КАТОК «УНИВЕРСАМ» (CENTER: 0, 0)
  // =========================================================================
  // Ice surface
  const rinkW = ICE_RINK_BOUNDS.maxX - ICE_RINK_BOUNDS.minX;
  const rinkD = ICE_RINK_BOUNDS.maxZ - ICE_RINK_BOUNDS.minZ;
  const iceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.iceRink,
      color: 0xe6f2fa,
      roughness: 0.14,
      metalness: 0.06,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  const iceMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(rinkW, rinkD)), iceMat);
  iceMesh.rotation.x = -Math.PI / 2;
  iceMesh.position.set(0, 0.06, 0);
  iceMesh.receiveShadow = true;
  root.add(iceMesh);

  // Hockey wooden painted boards with open entry gates on north & south centers
  const boardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.woodFence,
      roughness: 0.78,
      metalness: 0.04,
    }),
  );
  const addBoard = (bx: number, bz: number, bw: number, bd: number) => {
    const b = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw, 1.22, bd)), boardMat);
    b.position.set(bx, 0.61, bz);
    b.castShadow = !isSoftwareGl;
    b.receiveShadow = true;
    root.add(b);
    const snowRim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw + 0.05, 0.12, bd + 0.05)), roofSnowMat);
    snowRim.position.set(bx, 1.26, bz);
    root.add(snowRim);
    addCollider(bx, bz, bw, bd, 0, 1.3);
  };
  // West & East boards
  addBoard(-17.15, 0, 0.3, 22.4);
  addBoard(17.15, 0, 0.3, 22.4);
  // North & South boards leaving 4.4m walkable entry gates in the middle
  addBoard(-9.7, 11.15, 14.8, 0.3);
  addBoard(9.7, 11.15, 14.8, 0.3);
  addBoard(-9.7, -11.15, 14.8, 0.3);
  addBoard(9.7, -11.15, 14.8, 0.3);

  // Hockey goal frames with wire netting on East & West ends
  const redPostMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xba332c, roughness: 0.42, metalness: 0.55 }),
  );
  const netMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xdce4ec,
      wireframe: true,
      transparent: true,
      opacity: 0.45,
    }),
  );
  [-14.5, 14.5].forEach((gx) => {
    const dir = gx < 0 ? -1 : 1;
    const gGroup = new THREE.Group();
    gGroup.position.set(gx, 0.06, 0);
    const postL = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 1.22, 8)), redPostMat);
    postL.position.set(0, 0.61, -0.95);
    gGroup.add(postL);
    const postR = postL.clone();
    postR.position.z = 0.95;
    gGroup.add(postR);
    const crossbar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 1.98, 8)), redPostMat);
    crossbar.rotation.x = Math.PI / 2;
    crossbar.position.set(0, 1.22, 0);
    gGroup.add(crossbar);
    const net = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, 1.18, 1.88)), netMat);
    net.position.set(dir * 0.45, 0.59, 0);
    gGroup.add(net);
    root.add(gGroup);
  });

  // 4 Floodlight masts lighting the ice rink
  [
    [-19, -13],
    [19, -13],
    [-19, 13],
    [19, 13],
  ].forEach(([mx, mz]) => {
    const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.22, 9.5, 8)), metalDarkMat);
    mast.position.set(mx, 4.75, mz);
    root.add(mast);
    const fixture = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.45, 0.55)), lampBulbMat);
    fixture.position.set(mx, 9.5, mz);
    fixture.lookAt(0, 0, 0);
    root.add(fixture);
  });
  // Single warm overhead pool light over the ice rink
  const rinkLight = new THREE.PointLight(0xffdca0, 48, 46, 1.4);
  rinkLight.position.set(0, 11.5, 0);
  root.add(rinkLight);
  warmPointLights.push({ light: rinkLight, baseIntensity: 48 });

  // Snow banks piled along corners of rink
  [
    [-18.8, 7.5, 3.2, 1.1, 4.8],
    [18.8, -6.5, 3.1, 1.25, 5.2],
    [-12, 13.4, 5.4, 0.95, 2.5],
    [12, -13.4, 5.0, 0.9, 2.3],
  ].forEach(([sx, sz, sw, sh, sd]) => {
    const bank = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1, 10, 8)), roofSnowMat);
    bank.scale.set(sw * 0.5, sh * 0.65, sd * 0.5);
    bank.position.set(sx, sh * 0.25, sz);
    root.add(bank);
  });

  // Benches outside rink
  addBench(-7.5, 13.6, 0);
  addBench(7.5, 13.6, 0);
  addBench(-7.5, -13.6, Math.PI);
  addBench(7.5, -13.6, Math.PI);

  // Store building «УНИВЕРСАМ» right north of the rink
  const uniGroup = new THREE.Group();
  uniGroup.position.set(0, 0, -29);
  const uniBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(36, 7.2, 15)), concreteMat);
  uniBody.position.y = 3.6;
  uniBody.castShadow = !isSoftwareGl;
  uniBody.receiveShadow = true;
  uniGroup.add(uniBody);
  const uniRoofSnow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(36.2, 0.45, 15.2)), roofSnowMat);
  uniRoofSnow.position.y = 7.42;
  uniGroup.add(uniRoofSnow);
  // Warm glowing storefront windows
  const storeWin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(28, 3.4, 0.25)), warmGlassMat);
  storeWin.position.set(0, 2.2, 7.52);
  uniGroup.add(storeWin);
  // Entry canopy
  const uniCanopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12, 0.45, 3.8)), darkConcreteMat);
  uniCanopy.position.set(0, 4.1, 9.2);
  uniGroup.add(uniCanopy);
  // Giant rooftop «УНИВЕРСАМ» red Soviet sign
  const uniSign = makeSignBoard('УНИВЕРСАМ', 18, 3.1, {
    subtext: 'ПРОДОВОЛЬСТВЕННЫЙ · КАЗАНЬ',
    bg: '#9e2a25',
    fg: '#f8f2e4',
    border: '#f0dfbe',
    fontSize: 82,
    width: 768,
    height: 160,
  });
  uniSign.position.set(0, 9.1, 7.3);
  uniGroup.add(uniSign);
  // Concrete porch pad
  const uniPorch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(44, 0.14, 14)), concreteMat);
  uniPorch.position.set(0, 0.05, 8);
  uniPorch.receiveShadow = true;
  uniGroup.add(uniPorch);
  root.add(uniGroup);
  addCollider(0, -29, 36.2, 15.4, 0, 8, 'universam');

  // Enclosing Soviet Khrushchevka panel courtyard around Универсам
  addApartmentBuilding(-34, -8, 12, 46, 5, Math.PI / 2, 0, false); // west wing
  addApartmentBuilding(-34, 24, 12, 22, 5, Math.PI / 2, 2, false);
  addApartmentBuilding(36, -6, 12, 48, 5, -Math.PI / 2, 1, false); // east wing
  addApartmentBuilding(36, 26, 12, 20, 5, -Math.PI / 2, 3, false);

  // Basement «ШТАБ» stairwell entrance tucked beside the east courtyard building
  const shtab = new THREE.Group();
  shtab.position.set(28.5, 0, -18);
  const sRailL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.25, 1.0, 5.2)), concreteMat);
  sRailL.position.set(-1.3, 0.5, 0);
  shtab.add(sRailL);
  const sRailR = sRailL.clone();
  sRailR.position.x = 1.3;
  shtab.add(sRailR);
  const sDoorGlow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 2.2, 0.3)), warmGlassMat);
  sDoorGlow.position.set(0, 1.1, -2.5);
  shtab.add(sDoorGlow);
  const sRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 0.3, 5.4)), darkConcreteMat);
  sRoof.position.set(0, 2.35, -0.3);
  shtab.add(sRoof);
  const sSign = makeSignBoard('ШТАБ', 2.4, 0.72, {
    bg: '#2b2420',
    fg: '#e8b664',
    border: '#b88242',
    fontSize: 56,
    width: 256,
    height: 96,
  });
  sSign.position.set(0, 2.85, 2.3);
  shtab.add(sSign);
  root.add(shtab);

  // =========================================================================
  // 4. DISTRICT 2: ТОННЕЛЬ «ХАДИ ТАКТАШ» (SE: 110, 110)
  // =========================================================================
  const embGroup = new THREE.Group();
  const embHeight = 7.6;
  // Raised embankment left & right of tunnel opening (pulled back from inner walls to prevent Z-fighting!)
  const embLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(86, embHeight, 43.4)), snowMat);
  embLeft.position.set(53, embHeight * 0.5, 110);
  embLeft.castShadow = !isSoftwareGl;
  embLeft.receiveShadow = true;
  embGroup.add(embLeft);
  addCollider(54, 110, 88, 44, 0, embHeight + 1);

  const embRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(90, embHeight, 43.4)), snowMat);
  embRight.position.set(169, embHeight * 0.5, 110);
  embRight.castShadow = !isSoftwareGl;
  embRight.receiveShadow = true;
  embGroup.add(embRight);
  addCollider(168, 110, 92, 44, 0, embHeight + 1);

  // Concrete bridge deck spanning cleanly above the tunnel ceiling & walls
  const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(28.2, 1.44, 44.6)), darkConcreteMat);
  deck.position.set(110, embHeight - 0.72, 110);
  deck.castShadow = !isSoftwareGl;
  deck.receiveShadow = true;
  embGroup.add(deck);

  // Tunnel tiled inner walls (left & right — sit proudly inside X: 96..98 and 122..124, zero overlap with snow!)
  const tunnelMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.tunnelWall,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );
  const tWallL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.0, 6.14, 44.2)), tunnelMat);
  tWallL.position.set(TUNNEL_BOUNDS.minX - 1.0, 3.07, 110);
  embGroup.add(tWallL);
  const tWallR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.0, 6.14, 44.2)), tunnelMat);
  tWallR.position.set(TUNNEL_BOUNDS.maxX + 1.0, 3.07, 110);
  embGroup.add(tWallR);
  // Concrete ceiling inside tunnel (sits cleanly below bridge deck with zero Z-fighting)
  const tCeiling = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(24.0, 0.24, 44.2)), darkConcreteMat);
  tCeiling.position.set(110, 6.02, 110);
  embGroup.add(tCeiling);

  // Concrete pedestrian sidewalks + steel guardrails inside tunnel
  [TUNNEL_BOUNDS.minX + 1.5, TUNNEL_BOUNDS.maxX - 1.5].forEach((sx) => {
    const sw = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 0.25, 44.6)), concreteMat);
    sw.position.set(sx, 0.12, 110);
    embGroup.add(sw);
    const railX = sx < 110 ? sx + 1.25 : sx - 1.25;
    const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 1.0, 44.2)), metalRustMat);
    rail.position.set(railX, 0.85, 110);
    embGroup.add(rail);
  });

  // Hanging warm sodium tunnel lamps + moody point lights
  [95, 110, 125].forEach((lz) => {
    const fixture = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.8, 0.26, 0.48)), lampBulbMat);
    fixture.position.set(110, 5.75, lz);
    embGroup.add(fixture);
  });
  const tunnelLightA = new THREE.PointLight(0xffa94d, 42, 34, 1.5);
  tunnelLightA.position.set(110, 5.3, 102);
  embGroup.add(tunnelLightA);
  warmPointLights.push({ light: tunnelLightA, baseIntensity: 42 });
  const tunnelLightB = new THREE.PointLight(0xffa94d, 42, 34, 1.5);
  tunnelLightB.position.set(110, 5.3, 122);
  embGroup.add(tunnelLightB);
  warmPointLights.push({ light: tunnelLightB, baseIntensity: 42 });

  // Portal headers & iconic spray-painted «ХАДИ ТАКТАШ» signs on north and south portals
  const portalNorth = makeSignBoard('ХАДИ ТАКТАШ', 16, 2.5, {
    subtext: 'ТОННЕЛЬ · ПРОЕЗД',
    bg: '#34393d',
    fg: '#f2e8d4',
    border: '#a6a094',
    fontSize: 72,
    width: 768,
    height: 160,
    grime: true,
  });
  portalNorth.position.set(110, 7.1, 87.55);
  portalNorth.rotation.y = Math.PI; // visible when looking south from spawn
  embGroup.add(portalNorth);

  const portalSouth = makeSignBoard('ХАДИ ТАКТАШ', 16, 2.5, {
    subtext: 'ТОННЕЛЬ · ПРОЕЗД',
    bg: '#34393d',
    fg: '#f2e8d4',
    border: '#a6a094',
    fontSize: 72,
    width: 768,
    height: 160,
    grime: true,
  });
  portalSouth.position.set(110, 7.1, 132.45);
  embGroup.add(portalSouth);

  // Inner tunnel graffiti murals
  const grafL = makeSignBoard('ХАДИ ТАКТАШ', 14, 3.0, {
    bg: 'transparent',
    fg: '#e8e4dc',
    graffiti: true,
    fontSize: 82,
    width: 768,
    height: 200,
  });
  grafL.position.set(TUNNEL_BOUNDS.minX + 0.08, 2.8, 108);
  grafL.rotation.y = Math.PI / 2;
  embGroup.add(grafL);

  const grafR = makeSignBoard('1989 КАЗАНЬ', 12, 2.8, {
    bg: 'transparent',
    fg: '#d96b43',
    graffiti: true,
    fontSize: 78,
    width: 640,
    height: 180,
  });
  grafR.position.set(TUNNEL_BOUNDS.maxX - 0.08, 2.6, 114);
  grafR.rotation.y = -Math.PI / 2;
  embGroup.add(grafR);

  // Railway tracks + vintage freight car up on the embankment above tunnel
  [-4.5, 4.5].forEach((rz) => {
    const rail1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(195, 0.2, 0.22)), metalRustMat);
    rail1.position.set(112, embHeight + 0.14, 110 + rz - 0.7);
    embGroup.add(rail1);
    const rail2 = rail1.clone();
    rail2.position.z = 110 + rz + 0.7;
    embGroup.add(rail2);
  });
  // Freight boxcar silhouette above tunnel
  const railCar = new THREE.Group();
  railCar.position.set(106, embHeight + 0.2, 105.5);
  const rcBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(15.5, 3.4, 3.1)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x5c382e, roughness: 0.88, metalness: 0.15 })),
  );
  rcBody.position.y = 2.4;
  railCar.add(rcBody);
  const rcRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(15.8, 0.35, 3.3)), roofSnowMat);
  rcRoof.position.y = 4.2;
  railCar.add(rcRoof);
  [-5.2, 5.2].forEach((bx) => {
    const bogie = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 0.9, 2.3)), metalDarkMat);
    bogie.position.set(bx, 0.55, 0);
    railCar.add(bogie);
  });
  embGroup.add(railCar);

  // Framing 5-story Khrushchevka courtyards on BOTH sides of the «Хади Такташ» tunnel portals
  // (so the tunnel leads directly from the khrushchevkas!)
  addApartmentBuilding(76, 72, 28, 12, 5, Math.PI / 2, 0, true);
  addApartmentBuilding(144, 72, 28, 12, 5, Math.PI / 2, 2, true);
  addApartmentBuilding(76, 144, 22, 12, 5, Math.PI / 2, 1, true);
  addApartmentBuilding(144, 144, 22, 12, 5, Math.PI / 2, 3, true);

  // Inner Khrushchevka wing closing the side courtyard right beside the north approach
  addApartmentBuilding(90, 62, 16, 10, 5, 0, 1, false);
  addApartmentBuilding(130, 62, 16, 10, 5, 0, 3, false);

  // Courtyard concrete apron leading straight from the khrushchevkas into the tunnel portal
  const ktApronN = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(28, 0.14, 26)), concreteMat);
  ktApronN.position.set(110, 0.04, 74);
  ktApronN.receiveShadow = true;
  embGroup.add(ktApronN);
  const ktApronS = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(28, 0.14, 22)), concreteMat);
  ktApronS.position.set(110, 0.04, 144);
  ktApronS.receiveShadow = true;
  embGroup.add(ktApronS);

  root.add(embGroup);

  // =========================================================================
  // 5. DISTRICT 3: ГАРАЖИ «РАЗЪЕЗД» (NW: -112, -102)
  // =========================================================================
  const garageRowConfigs = [
    { x: -130, zStart: -124, count: 6, rotY: Math.PI / 2 }, // facing east
    { x: -94, zStart: -124, count: 6, rotY: -Math.PI / 2 }, // facing west
    { x: -162, zStart: -124, count: 6, rotY: Math.PI / 2 }, // back row facing east
    { x: -118, zStart: -78, count: 4, rotY: Math.PI }, // south edge facing north
  ];

  const garageWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7c8286, roughness: 0.9, metalness: 0.08 }),
  );
  const garageRoofMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd8e0e8, roughness: 0.95, metalness: 0.0 }),
  );

  let doorCounter = 0;
  garageRowConfigs.forEach((cfg) => {
    const isRowAlongZ = Math.abs(Math.sin(cfg.rotY)) > 0.5;
    for (let i = 0; i < cfg.count; i++) {
      const gx = isRowAlongZ ? cfg.x : cfg.x + i * 5.6;
      const gz = isRowAlongZ ? cfg.zStart + i * 5.6 : cfg.zStart;
      const g = new THREE.Group();
      g.position.set(gx, 0, gz);
      g.rotation.y = cfg.rotY;

      const box = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.2, 3.1, 6.4)), garageWallMat);
      box.position.y = 1.55;
      box.castShadow = !isSoftwareGl;
      box.receiveShadow = true;
      g.add(box);

      const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.45, 0.25, 6.8)), garageRoofMat);
      roof.position.y = 3.22;
      roof.rotation.x = 0.06;
      g.add(roof);

      const dTex = textures.garageDoors[doorCounter % textures.garageDoors.length];
      doorCounter++;
      const door = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(3.8, 2.55)),
        trackMat(new THREE.MeshStandardMaterial({ map: dTex, roughness: 0.62, metalness: 0.45 })),
      );
      door.position.set(0, 1.3, 3.22);
      g.add(door);

      root.add(g);
      addCollider(
        gx,
        gz,
        isRowAlongZ ? 6.5 : 5.3,
        isRowAlongZ ? 5.3 : 6.5,
        0,
        3.4,
        'garage',
      );
    }
  });

  // Entrance arch gate sign «ГСК «РАЗЪЕЗД»»
  const archGroup = new THREE.Group();
  archGroup.position.set(-105, 0, -68);
  const archL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 4.8, 0.45)), metalRustMat);
  archL.position.set(-5.2, 2.4, 0);
  archGroup.add(archL);
  const archR = archL.clone();
  archR.position.x = 5.2;
  archGroup.add(archR);
  const archSign = makeSignBoard('ГСК «РАЗЪЕЗД»', 11.4, 1.65, {
    subtext: 'ГАРАЖНЫЙ КООПЕРАТИВ',
    bg: '#3f535f',
    fg: '#ebe5d8',
    border: '#b8b0a0',
    fontSize: 64,
    width: 640,
    height: 140,
  });
  archSign.position.set(0, 4.8, 0.15);
  archGroup.add(archSign);
  const archSignBack = archSign.clone();
  archSignBack.rotation.y = Math.PI;
  archSignBack.position.z = -0.15;
  archGroup.add(archSignBack);
  root.add(archGroup);

  // Oil-barrel bonfire warming the гаражи yard
  const fireGroup = new THREE.Group();
  fireGroup.position.set(-108, 0, -88);
  const barrel = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.42, 0.4, 1.05, 14)),
    metalRustMat,
  );
  barrel.position.y = 0.52;
  fireGroup.add(barrel);
  const emberMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xff7a22 }),
  );
  const emberCore = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.35, 0.35, 0.1, 12)), emberMat);
  emberCore.position.y = 1.03;
  fireGroup.add(emberCore);
  for (let i = 0; i < 4; i++) {
    const flame = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.24 - i * 0.03, 0.72 + (i % 2) * 0.25, 6)),
      trackMat(
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xff9a2e : 0xffdf6e,
          transparent: true,
          opacity: 0.85,
        }),
      ),
    );
    flame.position.set((rnd() - 0.5) * 0.2, 1.32, (rnd() - 0.5) * 0.2);
    fireGroup.add(flame);
    fireMeshes.push(flame);
  }
  const fireLight = new THREE.PointLight(0xff8c38, 34, 24, 1.6);
  fireLight.position.set(0, 2.0, 0);
  fireGroup.add(fireLight);
  root.add(fireGroup);

  // Parked Soviet ВАЗ-2106 / Жигули cars around Разъезд & Универсам courtyard
  addLadaCar(-118, -96, 0.15, 0xa8382c); // cherry red Lada
  addLadaCar(-118, -108, -0.05, 0xd4cbb8); // beige Lada
  addLadaCar(-101, -114, Math.PI, 0x3f6478); // slate blue Lada
  addLadaCar(24, 34, Math.PI / 2, 0x5c7258); // muted green Lada near Универсам
  addLadaCar(-24, -40, Math.PI / 2 - 0.1, 0x8f8a7f); // grey Lada by store

  // =========================================================================
  // 6. DISTRICT 4: ДК И ПЛОЩАДЬ (NE: 108, -106)
  // =========================================================================
  const dkGroup = new THREE.Group();
  dkGroup.position.set(108, 0, -106);

  // Paved plaza apron
  const plaza = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(58, 42)), concreteMat);
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0.04, 20);
  plaza.receiveShadow = true;
  dkGroup.add(plaza);

  // Main brutalist-classicist House of Culture body
  const dkMain = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(38, 12.5, 22)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xb9b2a4, roughness: 0.88, metalness: 0.02 })),
  );
  dkMain.position.set(0, 6.25, 0);
  dkMain.castShadow = !isSoftwareGl;
  dkMain.receiveShadow = true;
  dkGroup.add(dkMain);
  const dkSnow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(38.4, 0.45, 22.4)), roofSnowMat);
  dkSnow.position.set(0, 12.72, 0);
  dkGroup.add(dkSnow);
  // Warm glass lobby entrance
  const dkGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(22, 6.4, 0.3)), warmGlassMat);
  dkGlass.position.set(0, 4.2, 11.1);
  dkGroup.add(dkGlass);
  // Wide steps
  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(28 - s * 1.2, 0.32, 3.8 - s * 0.9)),
      darkConcreteMat,
    );
    step.position.set(0, 0.16 + s * 0.32, 13.5 - s * 0.45);
    dkGroup.add(step);
  }
  // 6 grand portico columns
  const colGeo = trackGeo(new THREE.CylinderGeometry(0.62, 0.7, 9.6, 12));
  [-12, -7.2, -2.4, 2.4, 7.2, 12].forEach((cx) => {
    const col = new THREE.Mesh(colGeo, concreteMat);
    col.position.set(cx, 5.4, 13.2);
    dkGroup.add(col);
  });
  const porticoRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(30, 1.5, 5.6)), concreteMat);
  porticoRoof.position.set(0, 10.6, 12.8);
  dkGroup.add(porticoRoof);

  const dkSign = makeSignBoard('ДК ИМ. ЛЕНИНА', 19, 2.7, {
    subtext: 'ДОМ КУЛЬТУРЫ · ДИСКОТЕКА',
    bg: '#8a2b28',
    fg: '#f5efe2',
    border: '#e5d0a8',
    fontSize: 66,
    width: 768,
    height: 150,
  });
  dkSign.position.set(0, 13.8, 12.8);
  dkGroup.add(dkSign);

  // Monument stele on the square
  const stele = new THREE.Group();
  stele.position.set(0, 0, 26);
  const stBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 1.2, 5.6)), darkConcreteMat);
  stBase.position.y = 0.6;
  stele.add(stBase);
  const stObelisk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 8.2, 1.4)), concreteMat);
  stObelisk.position.y = 5.3;
  stele.add(stObelisk);
  const stStar = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(0.85, 0)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xb82e28, emissive: 0x5c1410, emissiveIntensity: 0.4, roughness: 0.4 })),
  );
  stStar.position.y = 10.1;
  stele.add(stStar);
  dkGroup.add(stele);
  addCollider(108, -80, 5.8, 5.8, 0, 10);

  const dkLight = new THREE.PointLight(0xffd088, 38, 42, 1.5);
  dkLight.position.set(0, 7.5, 16);
  dkGroup.add(dkLight);
  warmPointLights.push({ light: dkLight, baseIntensity: 38 });

  root.add(dkGroup);
  addCollider(108, -106, 38.4, 23, 0, 13, 'dk');

  // Bus stops
  addBusStop(84, -66, 0);
  addBusStop(-74, 34, -Math.PI / 2);

  // =========================================================================
  // 7. DISTRICT 5: КИНОТЕАТР «ПОБЕДА» (W: -124, 36)
  // =========================================================================
  const cinGroup = new THREE.Group();
  cinGroup.position.set(-124, 0, 36);
  cinGroup.rotation.y = Math.PI / 2; // facing east toward prospect

  const cinHall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(28, 9.6, 18)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x99a0a4, roughness: 0.86 })),
  );
  cinHall.position.y = 4.8;
  cinHall.castShadow = !isSoftwareGl;
  cinGroup.add(cinHall);
  const cinSnow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(28.3, 0.4, 18.3)), roofSnowMat);
  cinSnow.position.y = 9.8;
  cinGroup.add(cinSnow);
  const cinMarquee = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(22, 0.9, 4.4)), darkConcreteMat);
  cinMarquee.position.set(0, 4.5, 10.6);
  cinGroup.add(cinMarquee);
  const cinGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16, 3.6, 0.3)), warmGlassMat);
  cinGlass.position.set(0, 2.0, 9.05);
  cinGroup.add(cinGlass);
  const cinSign = makeSignBoard('ПОБЕДА', 14, 2.6, {
    subtext: 'КИНОТЕАТР · СЕАНСЫ 14:00 18:00',
    bg: '#2c4c63',
    fg: '#f6ebd4',
    border: '#d6a856',
    fontSize: 80,
    width: 640,
    height: 150,
  });
  cinSign.position.set(0, 6.9, 9.3);
  cinGroup.add(cinSign);
  root.add(cinGroup);
  addCollider(-124, 36, 18.5, 28.5, 0, 10, 'cinema');

  // «СОЮЗПЕЧАТЬ» kiosk + red телефон-автомат booth
  const kiosk = new THREE.Group();
  kiosk.position.set(-100, 0, 22);
  const kBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.6, 2.6, 2.6)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xb8523d, roughness: 0.72 })),
  );
  kBody.position.y = 1.3;
  kiosk.add(kBody);
  const kWin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 1.0, 0.1)), warmGlassMat);
  kWin.position.set(0, 1.45, 1.32);
  kiosk.add(kWin);
  const kSign = makeSignBoard('СОЮЗПЕЧАТЬ', 3.5, 0.56, {
    bg: '#8a2b28',
    fg: '#f5f0e2',
    fontSize: 44,
    width: 384,
    height: 80,
  });
  kSign.position.set(0, 2.8, 1.34);
  kiosk.add(kSign);
  root.add(kiosk);
  addCollider(-100, 22, 3.8, 2.8, 0, 3);

  // Red phone booth
  const phoneBooth = new THREE.Group();
  phoneBooth.position.set(-100, 0, 49);
  const pbFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.15, 2.35, 1.15)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xa6332c, roughness: 0.45, metalness: 0.35 })),
  );
  pbFrame.position.y = 1.18;
  phoneBooth.add(pbFrame);
  const pbGlow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.88, 1.5, 1.18)), warmGlassMat);
  pbGlow.position.y = 1.35;
  phoneBooth.add(pbGlow);
  root.add(phoneBooth);

  // Soviet vintage bus parked on west prospect
  const bus = new THREE.Group();
  bus.position.set(-68, 0, 22);
  const busBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.6, 2.6, 10.6)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xc9a33d, roughness: 0.45, metalness: 0.25 })),
  );
  busBody.position.y = 1.65;
  busBody.castShadow = !isSoftwareGl;
  bus.add(busBody);
  const busWin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.66, 0.95, 9.4)), warmGlassMat);
  busWin.position.y = 2.0;
  bus.add(busWin);
  const busRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.5, 0.16, 10.2)), roofSnowMat);
  busRoof.position.y = 3.02;
  bus.add(busRoof);
  root.add(bus);
  addCollider(-68, 22, 2.8, 10.8, 0, 3.1);

  // =========================================================================
  // 8. DISTRICT 6: ШКОЛА №42 И ТЕПЛОТРАССА (SW: -96, 112)
  // =========================================================================
  const schoolGroup = new THREE.Group();
  schoolGroup.position.set(-96, 0, 112);
  const schBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(34, 10.2, 16)), brickMat);
  schBody.position.y = 5.1;
  schBody.castShadow = !isSoftwareGl;
  schoolGroup.add(schBody);
  const schSnow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(34.3, 0.45, 16.3)), roofSnowMat);
  schSnow.position.y = 10.4;
  schoolGroup.add(schSnow);
  const schSign = makeSignBoard('ШКОЛА №42', 12, 2.1, {
    bg: '#3f5266',
    fg: '#f2f0ea',
    border: '#d8d2c6',
    fontSize: 70,
    width: 512,
    height: 120,
  });
  schSign.position.set(0, 8.6, -8.1);
  schSign.rotation.y = Math.PI;
  schoolGroup.add(schSign);
  root.add(schoolGroup);
  addCollider(-96, 112, 34.4, 16.4, 0, 11, 'school');

  // Pull-up bars (турники) in school courtyard
  const barGroup = new THREE.Group();
  barGroup.position.set(-96, 0, 88);
  [-2.5, 0, 2.5].forEach((px) => {
    const p = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 8)), metalRustMat);
    p.position.set(px, 1.25, 0);
    barGroup.add(p);
  });
  const barTop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 5.2, 8)), metalDarkMat);
  barTop.rotation.z = Math.PI / 2;
  barTop.position.set(0, 2.25, 0);
  barGroup.add(barTop);
  root.add(barGroup);

  // Raised concrete heating pipes (теплотрасса) along SW wasteland
  const pipeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa2a6a8, roughness: 0.65, metalness: 0.25 }),
  );
  for (let px = -148; px <= -44; px += 12) {
    const pier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.65, 3.0, 1.8)), concreteMat);
    pier.position.set(px, 1.5, 138);
    root.add(pier);
  }
  [-0.45, 0.45].forEach((pz) => {
    const pipe = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 112, 10)), pipeMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(-96, 3.3, 138 + pz);
    root.add(pipe);
  });

  // =========================================================================
  // 9. SURROUNDING KAZAN PANEL APARTMENT BLOCKS (huge city feel!)
  // =========================================================================
  const cityBlocks: [number, number, number, number, number, number, number][] = [
    // North of central avenue
    [-26, -86, 36, 12, 5, 0, 0],
    [32, -88, 34, 12, 9, 0, 1],
    [32, -124, 38, 12, 9, 0, 2],
    [-28, -126, 36, 12, 5, 0, 3],
    // East district flanking ДК & Хади Такташ
    [152, -88, 36, 12, 9, Math.PI / 2, 1],
    [156, -24, 42, 12, 9, Math.PI / 2, 0],
    [156, 28, 36, 12, 5, Math.PI / 2, 3],
    [76, -18, 34, 12, 5, 0, 2],
    [76, 22, 34, 12, 5, 0, 1],
    // South district behind Универсам & avenue
    [-26, 78, 36, 12, 5, 0, 0],
    [28, 78, 38, 12, 9, 0, 1],
    [-26, 122, 34, 12, 9, 0, 3],
    [28, 122, 36, 12, 5, 0, 2],
    [-16, 186, 44, 12, 9, 0, 0],
    [48, 186, 40, 12, 5, 0, 1],
    [156, 180, 42, 12, 9, 0, 2],
    // West district flanking avenue & cinema
    [-166, -22, 38, 12, 9, Math.PI / 2, 1],
    [-166, 38, 38, 12, 5, Math.PI / 2, 0],
    [-166, 98, 36, 12, 9, Math.PI / 2, 3],
    [-142, 184, 40, 12, 5, 0, 2],
    // Far skyline silhouette blocks (outside playable perimeter for natural horizon depth)
    [-210, -60, 42, 14, 12, Math.PI / 2, 1],
    [-210, 60, 42, 14, 9, Math.PI / 2, 0],
    [212, -55, 42, 14, 12, Math.PI / 2, 2],
    [212, 48, 42, 14, 9, Math.PI / 2, 1],
    [-90, 214, 44, 14, 12, 0, 3],
    [12, 218, 46, 14, 9, 0, 0],
    [118, 214, 44, 14, 12, 0, 1],
  ];
  cityBlocks.forEach(([bx, bz, bw, bd, floors, rotY, st]) => {
    addApartmentBuilding(bx, bz, bw, bd, floors, rotY, st, floors >= 5);
  });

  // =========================================================================
  // 10. INSTANCED SNOW-LADEN TREES (Spruce & Birch mix)
  // =========================================================================
  const treePositions: { x: number; z: number; scale: number; rot: number }[] = [];
  const isBlockedForTree = (tx: number, tz: number) => {
    if (tz < -178) return true;
    // Keep away from ice rink & main Universam courtyard center
    if (Math.abs(tx) < 26 && Math.abs(tz) < 38) return true;
    // Keep clear of tunnel approach, embankment & flanking khrushchevkas
    if (tx > 20 && tz > 74 && tz < 142) return true;
    if (tx > 64 && tx < 156 && tz > 52 && tz < 160) return true;
    // Keep clear of garages
    if (tx > -172 && tx < -84 && tz > -134 && tz < -64) return true;
    // Keep clear of DK plaza
    if (tx > 76 && tx < 138 && tz > -126 && tz < -62) return true;
    // Keep clear of cinema & school footprint
    if (tx > -145 && tx < -92 && tz > 12 && tz < 60) return true;
    if (tx > -122 && tx < -70 && tz > 84 && tz < 130) return true;
    // Keep off roads
    for (const r of ROADS) {
      if (Math.abs(tx - r.x) < r.w * 0.5 + 3.6 && Math.abs(tz - r.z) < r.d * 0.5 + 3.6) {
        return true;
      }
    }
    return false;
  };

  for (let i = 0; i < 650 && treePositions.length < 240; i++) {
    const tx = (rnd() - 0.5) * 440;
    const tz = (rnd() - 0.5) * 390;
    if (!isBlockedForTree(tx, tz)) {
      treePositions.push({
        x: tx,
        z: tz,
        scale: 0.8 + rnd() * 0.55,
        rot: rnd() * Math.PI * 2,
      });
    }
  }

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.28, 3.2, 6));
  const trunkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4b423c, roughness: 0.94, metalness: 0.0 }),
  );
  const foliageGeo = trackGeo(new THREE.ConeGeometry(2.15, 5.2, 7));
  const foliageMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b5248, roughness: 0.9, metalness: 0.0 }),
  );
  const snowCapGeo = trackGeo(new THREE.ConeGeometry(1.75, 2.2, 7));

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  const crownLowInst = new THREE.InstancedMesh(foliageGeo, foliageMat, treePositions.length);
  const crownSnowInst = new THREE.InstancedMesh(snowCapGeo, roofSnowMat, treePositions.length);

  const dummy = new THREE.Object3D();
  const tintColor = new THREE.Color();
  treePositions.forEach((tp, i) => {
    const gy = groundHeightAt(tp.x, tp.z);
    dummy.position.set(tp.x, gy + 1.6 * tp.scale, tp.z);
    dummy.rotation.set(0, tp.rot, 0);
    dummy.scale.setScalar(tp.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tp.x, gy + 4.4 * tp.scale, tp.z);
    dummy.updateMatrix();
    crownLowInst.setMatrixAt(i, dummy.matrix);
    tintColor.setHSL(0.41 + (rnd() - 0.5) * 0.04, 0.16, 0.26 + rnd() * 0.08);
    crownLowInst.setColorAt(i, tintColor);

    dummy.position.set(tp.x, gy + 6.4 * tp.scale, tp.z);
    dummy.updateMatrix();
    crownSnowInst.setMatrixAt(i, dummy.matrix);
  });
  trunkInst.computeBoundingSphere();
  crownLowInst.computeBoundingSphere();
  crownSnowInst.computeBoundingSphere();
  if (crownLowInst.instanceColor) crownLowInst.instanceColor.needsUpdate = true;
  root.add(trunkInst, crownLowInst, crownSnowInst);

  // =========================================================================
  // 11. INSTANCED SOVIET STREETLAMPS ALONG AVENUES
  // =========================================================================
  const lampCoords: { x: number; z: number; rotY: number }[] = [];
  // Central EW avenue (z=48)
  for (let lx = -165; lx <= 165; lx += 30) {
    lampCoords.push({ x: lx, z: 39.5, rotY: 0 });
  }
  // North EW avenue (z=-56)
  for (let lx = -160; lx <= 160; lx += 32) {
    lampCoords.push({ x: lx, z: -47.5, rotY: 0 });
  }
  // West prospect (x=-62)
  for (let lz = -140; lz <= 145; lz += 34) {
    lampCoords.push({ x: -53.5, z: lz, rotY: Math.PI / 2 });
  }
  // East prospect (x=110)
  for (let lz = -140; lz <= 68; lz += 34) {
    lampCoords.push({ x: 100.5, z: lz, rotY: Math.PI / 2 });
  }
  // Embankment
  for (let lx = -130; lx <= 130; lx += 32) {
    lampCoords.push({ x: lx, z: -170, rotY: Math.PI });
  }

  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.16, 7.6, 7));
  const armGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.14, 2.2));
  const headGeo = trackGeo(new THREE.BoxGeometry(0.45, 0.22, 0.72));

  const poleInst = new THREE.InstancedMesh(poleGeo, metalDarkMat, lampCoords.length);
  const armInst = new THREE.InstancedMesh(armGeo, metalDarkMat, lampCoords.length);
  const headInst = new THREE.InstancedMesh(headGeo, lampBulbMat, lampCoords.length);

  lampCoords.forEach((lc, i) => {
    dummy.position.set(lc.x, 3.8, lc.z);
    dummy.rotation.set(0, lc.rotY, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);

    const dx = Math.sin(lc.rotY) * 1.05;
    const dz = Math.cos(lc.rotY) * 1.05;
    dummy.position.set(lc.x + dx, 7.45, lc.z + dz);
    dummy.updateMatrix();
    armInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lc.x + dx * 1.9, 7.35, lc.z + dz * 1.9);
    dummy.updateMatrix();
    headInst.setMatrixAt(i, dummy.matrix);
  });
  poleInst.computeBoundingSphere();
  armInst.computeBoundingSphere();
  headInst.computeBoundingSphere();
  root.add(poleInst, armInst, headInst);

  // Subtle streetlamp pool lights at key intersections
  [
    [-62, 48],
    [110, 48],
    [0, 48],
    [-62, -56],
    [110, -56],
    [0, -162],
  ].forEach(([lx, lz]) => {
    const pLight = new THREE.PointLight(0xffb866, 22, 34, 1.6);
    pLight.position.set(lx, 7.1, lz);
    root.add(pLight);
    warmPointLights.push({ light: pLight, baseIntensity: 22 });
  });

  // =========================================================================
  // 11B. YARD ACTIVITIES, SHOPS & INTERACTIVE PROPS
  // =========================================================================
  // 1) Ларёк «Универсам» at (20, 14)
  const kioskGroup = new THREE.Group();
  kioskGroup.position.set(20, 0, 14);
  const kioskBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.8, 2.7, 2.5)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x3f5e6e, roughness: 0.72, metalness: 0.25 })),
  );
  kioskBody.position.y = 1.35;
  kioskBody.castShadow = !isSoftwareGl;
  kioskBody.receiveShadow = true;
  kioskGroup.add(kioskBody);
  const kioskRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.3, 0.28, 3.1)), roofSnowMat);
  kioskRoof.position.y = 2.82;
  kioskGroup.add(kioskRoof);
  const kioskWin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.3, 1.15, 0.14)), warmGlassMat);
  kioskWin.position.set(0, 1.65, 1.24);
  kioskGroup.add(kioskWin);
  const kioskSign = makeSignBoard('ЛАРЁК', 3.4, 0.68, {
    subtext: 'СЕМЕЧКИ · БИНТЫ',
    bg: '#b03025',
    fg: '#f9e79f',
    border: '#f0dfbe',
    fontSize: 52,
    width: 384,
    height: 112,
  });
  kioskSign.position.set(0, 3.22, 1.28);
  kioskGroup.add(kioskSign);
  root.add(kioskGroup);
  addCollider(20, 14, 3.9, 2.6, 0, 3.0, 'kiosk');

  // 2) Комиссионка booth at (-50, 38)
  const komGroup = new THREE.Group();
  komGroup.position.set(-50, 0, 38);
  const komBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.4, 2.9, 2.9)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x5c4b3c, roughness: 0.85, metalness: 0.08 })),
  );
  komBody.position.y = 1.45;
  komBody.castShadow = !isSoftwareGl;
  komBody.receiveShadow = true;
  komGroup.add(komBody);
  const komRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.8, 0.3, 3.4)), roofSnowMat);
  komRoof.position.y = 3.02;
  komGroup.add(komRoof);
  const komWin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.7, 1.25, 0.14)), warmGlassMat);
  komWin.position.set(0, 1.6, 1.44);
  komGroup.add(komWin);
  const komSign = makeSignBoard('КОМИССИОНКА', 4.1, 0.72, {
    subtext: 'ОЛИМПИЙКИ · КОЖАНКИ',
    bg: '#264653',
    fg: '#e9c46a',
    border: '#f4a261',
    fontSize: 44,
    width: 448,
    height: 112,
  });
  komSign.position.set(0, 3.42, 1.48);
  komGroup.add(komSign);
  root.add(komGroup);
  addCollider(-50, 38, 4.5, 3.0, 0, 3.2, 'komissionka');

  // 3) Кассетный магнитофон у подъезда «ШТАБ» (23, -16)
  const bbGroup = new THREE.Group();
  bbGroup.position.set(23, 0, -16);
  const bbCrate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.56, 0.65)), concreteMat);
  bbCrate.position.y = 0.28;
  bbGroup.add(bbCrate);
  const bbBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.76, 0.34, 0.26)), metalDarkMat);
  bbBody.position.y = 0.73;
  bbGroup.add(bbBody);
  const spkGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 12));
  [-0.23, 0.23].forEach((sx) => {
    const spk = new THREE.Mesh(spkGeo, concreteMat);
    spk.rotation.x = Math.PI / 2;
    spk.position.set(sx, 0.73, 0.13);
    bbGroup.add(spk);
  });
  const boomboxLed = trackMat(new THREE.MeshBasicMaterial({ color: 0x3b82f6 }));
  const ledBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.05, 0.03)), boomboxLed);
  ledBar.position.set(0, 0.84, 0.135);
  bbGroup.add(ledBar);
  root.add(bbGroup);

  // 4) Советский игровой автомат «МОРСКОЙ БОЙ-89» у кинотеатра «Победа» (-104, 34)
  const arcGroup = new THREE.Group();
  arcGroup.position.set(-104, 0, 34);
  const arcCab = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.15, 1.95, 0.92)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x264234, roughness: 0.55, metalness: 0.25 })),
  );
  arcCab.position.y = 0.975;
  arcGroup.add(arcCab);
  const arcScreen = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.72, 0.52)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0x52b788 })),
  );
  arcScreen.position.set(0, 1.38, 0.47);
  arcGroup.add(arcScreen);
  const arcSign = makeSignBoard('АВТОМАТ', 1.25, 0.38, {
    bg: '#1b4332',
    fg: '#b7e4c7',
    border: '#74c69d',
    fontSize: 44,
    width: 256,
    height: 80,
  });
  arcSign.position.set(0, 2.22, 0.35);
  arcGroup.add(arcSign);
  root.add(arcGroup);
  addCollider(-104, 34, 1.2, 0.95, 0, 2.1, 'arcade');

  // =========================================================================
  // 12. FALLING WINTER SNOW PARTICLE SYSTEM (local box follows player!)
  // =========================================================================
  const snowCount = isSoftwareGl ? 600 : 1600;
  const snowPositions = new Float32Array(snowCount * 3);
  const snowSpeeds = new Float32Array(snowCount);
  for (let i = 0; i < snowCount; i++) {
    snowPositions[i * 3] = (rnd() - 0.5) * 90;
    snowPositions[i * 3 + 1] = rnd() * 28;
    snowPositions[i * 3 + 2] = (rnd() - 0.5) * 90;
    snowSpeeds[i] = 1.2 + rnd() * 1.4;
  }
  const snowGeo = trackGeo(new THREE.BufferGeometry());
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
  const snowPMat = trackMat(
    new THREE.PointsMaterial({
      color: 0xeef5fc,
      size: 0.22,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );
  const snowPoints = new THREE.Points(snowGeo, snowPMat);
  snowPoints.frustumCulled = false;
  root.add(snowPoints);

  // Per-frame dynamic updates (bonfire flicker + drifting snowfall around player)
  const updateDynamic = (
    elapsed: number,
    dt: number,
    playerX: number,
    playerZ: number,
    blizzardFactor = 0.5,
  ) => {
    // Flicker garage barrel bonfire
    fireMeshes.forEach((fm, idx) => {
      fm.scale.y = 0.85 + Math.sin(elapsed * 11 + idx * 1.9) * 0.25;
      fm.rotation.y = elapsed * (1.2 + idx * 0.4);
    });
    if (fireLight) {
      fireLight.intensity = 32 + Math.sin(elapsed * 13) * 6 + Math.cos(elapsed * 7.3) * 4;
    }

    // Weather-reactive snow density & wind drift
    snowPMat.opacity = THREE.MathUtils.lerp(0.12, 0.92, blizzardFactor);
    snowPMat.size = THREE.MathUtils.lerp(0.16, 0.34, blizzardFactor);
    const windX = THREE.MathUtils.lerp(0.35, 9.5, blizzardFactor * blizzardFactor);
    const windZ = THREE.MathUtils.lerp(0.25, 4.2, blizzardFactor * blizzardFactor);
    const fallMult = THREE.MathUtils.lerp(0.55, 2.25, blizzardFactor);

    // Drift snow particles inside a volume following the player
    const attr = snowGeo.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < snowCount; i++) {
      const ix = i * 3;
      arr[ix + 1] -= snowSpeeds[i] * fallMult * dt;
      arr[ix] += (Math.sin(elapsed * 0.6 + i) * 0.55 + windX) * dt;
      arr[ix + 2] += (Math.cos(elapsed * 0.45 + i * 0.5) * 0.4 + windZ) * dt;

      if (arr[ix + 1] < 0) {
        arr[ix + 1] = 28;
      }
      // Wrap X/Z smoothly around player
      const dx = arr[ix] - playerX;
      if (dx > 45) arr[ix] -= 90;
      else if (dx < -45) arr[ix] += 90;

      const dz = arr[ix + 2] - playerZ;
      if (dz > 45) arr[ix + 2] -= 90;
      else if (dz < -45) arr[ix + 2] += 90;
    }
    attr.needsUpdate = true;
  };

  return {
    root,
    colliders,
    windowMaterials,
    lampBulbMaterials,
    warmPointLights,
    fireMeshes,
    fireLight,
    snowPoints,
    boomboxLed,
    updateDynamic,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

import * as THREE from 'three';
import { TextureLibrary } from './textures';
import type { OutfitId, WeaponId } from './gameTypes';

export interface PlayerBodyState {
  speed: number; // horizontal speed in m/s
  maxSpeed: number;
  sprinting: boolean;
  crouching: boolean;
  grounded: boolean;
  onIce: boolean;
  pitch: number; // camera pitch in radians (negative = looking down)
  moveForward: number; // -1..1
  moveRight: number; // -1..1
  fistsEquipped: boolean;
  activeWeapon: WeaponId;
  blocking: boolean;
  attackKind: 'none' | 'jabL' | 'jabR' | 'heavy' | 'kick' | 'stomp';
  attackTimer: number; // 0..1 progress
  checkingWatch?: boolean;
  smokingActive?: boolean;
  drinkingActive?: boolean;
}

export interface PlayerBodyRig {
  root: THREE.Group;
  update: (dt: number, state: PlayerBodyState) => void;
  setVisible: (v: boolean) => void;
  setOutfit: (outfit: OutfitId) => void;
  dispose: () => void;
}

/**
 * True full-body articulated first-person character — zero fake detached
 * camera arms or phantom kick legs. Every punch, block, kick, and stomp is
 * driven directly on the real jacket arms, gloved fists, and legs attached
 * to the player's torso and pelvis.
 */
export function createPlayerBody(textures: TextureLibrary): PlayerBodyRig {
  const root = new THREE.Group();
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

  // Materials calibrated with distinct roughness values for tactile read
  const jacketMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.jacketFabric,
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.05,
    }),
  );
  const jacketTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b2327,
      roughness: 0.85,
      metalness: 0.08,
    }),
  );
  const zipperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xbac4ce,
      roughness: 0.28,
      metalness: 0.88,
    }),
  );
  const scarfMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.scarfFabric,
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  const gloveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x26292e,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const gloveDetailMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a1c20,
      roughness: 0.78,
      metalness: 0.06,
    }),
  );
  const pantsMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.pantsFabric,
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0.02,
    }),
  );
  const bootMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.bootLeather,
      color: 0xffffff,
      roughness: 0.48,
      metalness: 0.12,
    }),
  );
  const soleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x151517,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );
  const stripeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9e1e8,
      roughness: 0.75,
      metalness: 0.0,
    }),
  );

  // Local coordinate convention: player faces -Z!
  const bodyShift = new THREE.Group();
  root.add(bodyShift);

  // Pelvis / Hips pivot (height ~0.92m standing)
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.92, 0.02);
  bodyShift.add(pelvis);

  const hipMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.16, 0.21)), pantsMat);
  hipMesh.castShadow = true;
  pelvis.add(hipMesh);

  // Torso group pivoted at waist so it can lean slightly with stride & crouch
  const torso = new THREE.Group();
  torso.position.set(0, 0.06, 0);
  pelvis.add(torso);

  // Main puffer jacket chest/abdomen
  const chest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.48, 0.25)), jacketMat);
  chest.position.set(0, 0.24, 0);
  chest.castShadow = true;
  torso.add(chest);

  // Jacket lower elastic hem / waist band
  const hem = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.39, 0.06, 0.26)), jacketTrimMat);
  hem.position.set(0, 0.02, 0);
  torso.add(hem);

  // Front metal zipper strip (facing -Z toward forward look!)
  const zipper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.018, 0.46, 0.015)), zipperMat);
  zipper.position.set(0, 0.25, -0.128);
  torso.add(zipper);

  // Angled chest pocket flaps
  [-0.1, 0.1].forEach((sideX) => {
    const pocket = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.09, 0.025, 0.018)), jacketTrimMat);
    pocket.position.set(sideX, 0.31, -0.128);
    torso.add(pocket);
  });

  // High quilted jacket collar (open front, visible when looking down)
  const collarL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.09, 0.09, 0.16)), jacketTrimMat);
  collarL.position.set(-0.1, 0.5, 0.02);
  torso.add(collarL);
  const collarR = collarL.clone();
  collarR.position.x = 0.1;
  torso.add(collarR);
  const collarBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.1, 0.06)), jacketTrimMat);
  collarBack.position.set(0, 0.5, 0.09);
  torso.add(collarBack);

  // Knitted wool scarf draped around neck & hanging slightly on chest
  const scarfRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.115, 0.036, 10, 20)),
    scarfMat,
  );
  scarfRing.rotation.x = Math.PI / 2;
  scarfRing.position.set(0, 0.5, -0.02);
  torso.add(scarfRing);

  const scarfTailL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.065, 0.24, 0.022)), scarfMat);
  scarfTailL.position.set(-0.055, 0.36, -0.138);
  scarfTailL.rotation.z = 0.08;
  torso.add(scarfTailL);

  const scarfTailR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.065, 0.19, 0.022)), scarfMat);
  scarfTailR.position.set(0.05, 0.38, -0.134);
  scarfTailR.rotation.z = -0.1;
  torso.add(scarfTailR);

  // Build Articulated Arms with clean anatomical fist orientation:
  // Along local -Y (wrist -> knuckles):
  //   - Back of hand faces OUTWARD (+side * X)
  //   - Curled fingers / palm face INWARD (-side * X)
  //   - Index/thumb edge faces FORWARD/UP (-Z when arm is raised in boxing guard!)
  //   - Pinky edge faces BACK/DOWN (+Z)
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.rotation.order = 'YXZ';
    shoulder.position.set(side * 0.235, 0.44, -0.01);
    torso.add(shoulder);

    const shoulderCap = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.072, 10, 8)),
      jacketMat,
    );
    shoulder.add(shoulderCap);

    const upperArm = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.062, 0.056, 0.28, 10)),
      jacketMat,
    );
    upperArm.position.set(0, -0.14, 0);
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.rotation.order = 'YXZ';
    elbow.position.set(0, -0.275, 0);
    shoulder.add(elbow);

    const elbowCap = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.055, 10, 8)),
      jacketMat,
    );
    elbow.add(elbowCap);

    const forearm = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.054, 0.044, 0.26, 10)),
      jacketMat,
    );
    forearm.position.set(0, -0.13, 0);
    forearm.castShadow = true;
    elbow.add(forearm);

    const cuff = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.046, 0.042, 0.045, 10)),
      jacketTrimMat,
    );
    cuff.position.set(0, -0.255, 0);
    elbow.add(cuff);

    // Dedicated wrist joint so fists can pronate cleanly during jabs & hooks!
    const wrist = new THREE.Group();
    wrist.position.set(0, -0.285, 0);
    elbow.add(wrist);

    // Main closed palm/knuckle block (width=thickness along X, height=finger row along Z)
    const fistBody = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.066, 0.088, 0.086)),
      gloveMat,
    );
    fistBody.position.set(0, -0.044, 0);
    fistBody.castShadow = true;
    wrist.add(fistBody);

    // Knuckle ridge at the front tip (-Y)
    const knuckles = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.052, 0.026, 0.088)),
      gloveDetailMat,
    );
    knuckles.position.set(side * 0.012, -0.084, 0);
    wrist.add(knuckles);

    // Folded fingers bar tucked on the inner palm side (-side * X)
    const fingers = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.022, 0.058, 0.078)),
      gloveDetailMat,
    );
    fingers.position.set(-side * 0.032, -0.048, 0.002);
    wrist.add(fingers);

    // Thumb folded cleanly across the front-inner edge (-Z, -side * X)
    const thumb = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.032, 0.048, 0.028)),
      gloveMat,
    );
    thumb.position.set(-side * 0.022, -0.034, -0.038);
    thumb.rotation.x = 0.25;
    wrist.add(thumb);

    return { shoulder, elbow, wrist };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Soviet wrist watch («Командирские / Слава») on player's left wrist for [K] watch check
  const watchGroup = new THREE.Group();
  watchGroup.position.set(0, -0.012, 0);
  const watchStrap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.047, 0.047, 0.028, 12)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x1e1814, roughness: 0.8 })),
  );
  watchGroup.add(watchStrap);
  const watchCase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.012, 12)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xd4b26a, roughness: 0.3, metalness: 0.85 })),
  );
  watchCase.rotation.z = Math.PI / 2;
  watchCase.position.set(-0.045, 0, -0.004);
  watchGroup.add(watchCase);
  const watchDial = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.019, 0.019, 0.014, 12)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf4f1e6, roughness: 0.45, emissive: 0x26261e, emissiveIntensity: 0.25 })),
  );
  watchDial.rotation.z = Math.PI / 2;
  watchDial.position.set(-0.046, 0, -0.004);
  watchGroup.add(watchDial);
  leftArm.wrist.add(watchGroup);

  // Held weapon meshes attached directly to right wrist bone!
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0, -0.06, -0.04);
  weaponGroup.rotation.set(-Math.PI * 0.42, 0, 0);
  rightArm.wrist.add(weaponGroup);

  const rebarMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.72, 8)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x5c4338, roughness: 0.52, metalness: 0.8 })),
  );
  rebarMesh.position.set(0, 0.24, 0);
  rebarMesh.visible = false;
  weaponGroup.add(rebarMesh);

  const boardMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.085, 0.74, 0.028)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x8f6b42, roughness: 0.9, metalness: 0.02 })),
  );
  boardMesh.position.set(0, 0.25, 0);
  boardMesh.visible = false;
  weaponGroup.add(boardMesh);

  const cigaretteGroup = new THREE.Group();
  const cigBody = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0035, 0.0035, 0.07, 8)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.9 })),
  );
  const cigFilter = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0036, 0.0036, 0.022, 8)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xc86428, roughness: 0.85 })),
  );
  cigFilter.position.y = -0.024;
  const cigEmber = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.004, 8, 8)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xff2200, emissive: 0xff3300, emissiveIntensity: 2.0, roughness: 0.2 })),
  );
  cigEmber.position.y = 0.036;
  cigaretteGroup.add(cigBody, cigFilter, cigEmber);
  cigaretteGroup.visible = false;
  rightArm.wrist.add(cigaretteGroup);

  const bottleGroup = new THREE.Group();
  const bottleBody = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.038, 0.038, 0.21, 12)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x1f4f2b, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.92 })),
  );
  bottleBody.position.y = 0.08;
  const bottleNeck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.015, 0.026, 0.13, 10)),
    bottleBody.material,
  );
  bottleNeck.position.y = 0.22;
  const bottleLabel = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.039, 0.039, 0.09, 12)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf5eedc, roughness: 0.85 })),
  );
  bottleLabel.position.y = 0.06;
  const bottleCap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.025, 8)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xd4b26a, roughness: 0.3, metalness: 0.85 })),
  );
  bottleCap.position.y = 0.29;
  bottleGroup.add(bottleBody, bottleNeck, bottleLabel, bottleCap);
  bottleGroup.visible = false;
  weaponGroup.add(bottleGroup);

  const snowballMesh = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.068, 10, 8)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.95, metalness: 0.0 })),
  );
  snowballMesh.position.set(0, 0.03, 0);
  snowballMesh.visible = false;
  weaponGroup.add(snowballMesh);

  // Build Articulated Legs (thigh + knee + calf + detailed winter boot)
  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.105, -0.04, 0);
    pelvis.add(hip);

    const thigh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.082, 0.068, 0.42, 12)),
      pantsMat,
    );
    thigh.position.set(0, -0.21, 0);
    thigh.castShadow = true;
    hip.add(thigh);

    // Extra crisp athletic white double stripes along outer thigh
    const thighStripe1 = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.014, 0.4, 0.016)),
      stripeMat,
    );
    thighStripe1.position.set(side * 0.072, -0.21, -0.018);
    hip.add(thighStripe1);
    const thighStripe2 = thighStripe1.clone();
    thighStripe2.position.z = 0.016;
    hip.add(thighStripe2);

    const knee = new THREE.Group();
    knee.position.set(0, -0.42, 0);
    hip.add(knee);

    const kneeCap = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.064, 10, 8)),
      pantsMat,
    );
    knee.add(kneeCap);

    const calf = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.066, 0.052, 0.39, 12)),
      pantsMat,
    );
    calf.position.set(0, -0.195, 0);
    calf.castShadow = true;
    knee.add(calf);

    // Calf stripes
    const calfStripe1 = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.012, 0.36, 0.014)),
      stripeMat,
    );
    calfStripe1.position.set(side * 0.058, -0.195, -0.015);
    knee.add(calfStripe1);
    const calfStripe2 = calfStripe1.clone();
    calfStripe2.position.z = 0.014;
    knee.add(calfStripe2);

    // Detailed composite winter boot
    const foot = new THREE.Group();
    foot.position.set(0, -0.4, 0);
    knee.add(foot);

    const ankleShaft = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.054, 0.054, 0.09, 10)),
      bootMat,
    );
    ankleShaft.position.set(0, 0.01, 0);
    foot.add(ankleShaft);

    const bootBody = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.108, 0.082, 0.25)),
      bootMat,
    );
    bootBody.position.set(0, -0.025, -0.075);
    bootBody.castShadow = true;
    foot.add(bootBody);

    const toeCap = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.054, 10, 8)),
      bootMat,
    );
    toeCap.scale.set(1.0, 0.72, 1.15);
    toeCap.position.set(0, -0.032, -0.195);
    foot.add(toeCap);

    // Thick grooved rubber sole
    const sole = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.116, 0.026, 0.285)),
      soleMat,
    );
    sole.position.set(0, -0.068, -0.082);
    foot.add(sole);

    // Light lace strip visible from above when looking down!
    const laces = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.048, 0.016, 0.11)),
      stripeMat,
    );
    laces.position.set(0, 0.02, -0.095);
    laces.rotation.x = 0.22;
    foot.add(laces);

    return { hip, knee, foot };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Subtle contact shadow disk directly under player feet
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const shCtx = shadowCanvas.getContext('2d')!;
  const grad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 58);
  grad.addColorStop(0, 'rgba(10,16,24,0.48)');
  grad.addColorStop(1, 'rgba(10,16,24,0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const contactShadow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.95, 0.95)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    ),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.03;
  root.add(contactShadow);

  // Animation state
  let phase = 0;
  let smoothSpeedRatio = 0;
  let smoothCrouch = 0;
  let smoothBodyShiftZ = 0.16;

  // Smoothed arm target angles so transitioning in/out of boxing stance feels weighty
  let lShX = 0.1, lShY = 0, lShZ = -0.14;
  let lElX = 0.24, lElY = 0, lElZ = 0, lWrY = 0;
  let rShX = 0.1, rShY = 0, rShZ = 0.14;
  let rElX = 0.24, rElY = 0, rElZ = 0, rWrY = 0;

  // Smoothed legs so planting the standing leg during kick/stomp has zero snap
  let lHipX = 0, lKneeX = 0, lFootX = 0;
  let rHipX = 0, rKneeX = 0, rFootX = 0;

  const update = (dt: number, state: PlayerBodyState) => {
    const speedRatio = THREE.MathUtils.clamp(state.speed / Math.max(0.1, state.maxSpeed), 0, 1.35);
    smoothSpeedRatio = THREE.MathUtils.damp(smoothSpeedRatio, speedRatio, 9, dt);
    smoothCrouch = THREE.MathUtils.damp(smoothCrouch, state.crouching ? 1 : 0, 10, dt);

    // Classic first-person body offset: keep shoulders just behind camera axis when looking down
    // so you see jacket, scarf, legs & boots cleanly, and slightly forward when fists are up
    const downAmount = THREE.MathUtils.clamp((-state.pitch - 0.18) / 1.15, 0, 1);
    const isKicking =
      (state.attackKind === 'kick' || state.attackKind === 'stomp') && state.attackTimer > 0;
    const baseShift = state.fistsEquipped ? 0.12 : 0.16;
    const targetShiftZ =
      THREE.MathUtils.lerp(baseShift, 0.28, downAmount) + (isKicking ? 0.04 : 0);
    smoothBodyShiftZ = THREE.MathUtils.damp(smoothBodyShiftZ, targetShiftZ, 12, dt);
    bodyShift.position.z = smoothBodyShiftZ;

    // Advance stride phase when moving on ground
    const cycleRate = state.sprinting ? 10.2 : state.crouching ? 5.2 : 7.4;
    if (state.grounded && smoothSpeedRatio > 0.05) {
      phase += dt * cycleRate * (0.45 + 0.55 * Math.min(1, smoothSpeedRatio));
    } else {
      phase += dt * 1.4;
    }

    const stride = state.grounded ? Math.min(1, smoothSpeedRatio) * (state.onIce ? 0.52 : 1.0) : 0.35;
    const sinP = Math.sin(phase);
    const cosP = Math.cos(phase);
    const breathe = Math.sin(phase * 0.9) * 0.014;

    // Crouch lowers pelvis & tilts torso slightly forward
    const pelvisBob = state.grounded ? Math.abs(cosP) * 0.04 * stride : 0.05;
    pelvis.position.y = 0.92 - smoothCrouch * 0.34 + pelvisBob + breathe * 0.3;
    pelvis.position.z = 0.02 + smoothCrouch * 0.06;

    // Slight torso lean forward in boxing guard, slight twist on heavy punch
    let torsoTwistY = 0;
    let torsoLeanX = -0.04 - smoothCrouch * 0.22 - stride * 0.07 * (state.sprinting ? 1.4 : 1);
    const t = state.attackTimer;
    const arc = Math.sin(t * Math.PI);

    if (state.fistsEquipped) {
      torsoLeanX -= 0.06;
      torsoTwistY = 0.12; // subtle orthodox fighting stance angle
    }
    if (state.attackKind === 'jabL' && t > 0) {
      torsoTwistY -= 0.18 * arc;
    } else if (state.attackKind === 'jabR' && t > 0) {
      torsoTwistY += 0.22 * arc;
    } else if (state.attackKind === 'heavy' && t > 0) {
      if (t < 0.32) {
        torsoTwistY -= 0.28 * (t / 0.32);
      } else {
        const s = (t - 0.32) / 0.68;
        torsoTwistY += 0.42 * Math.sin(s * Math.PI);
      }
    }

    torso.rotation.x = THREE.MathUtils.damp(torso.rotation.x, torsoLeanX, 12, dt);
    torso.rotation.y = THREE.MathUtils.damp(torso.rotation.y, torsoTwistY, 14, dt);
    torso.rotation.z = THREE.MathUtils.damp(torso.rotation.z, -state.moveRight * 0.045, 10, dt);

    // Legs: normal stride OR SINGLE-LEG kick/stomp (leftLeg strictly planted!)
    const dirSign = state.moveForward < -0.1 ? -1 : 1;
    const swingAmp = (state.sprinting ? 0.62 : 0.46) * stride * dirSign;

    let targetLHip = sinP * swingAmp + smoothCrouch * 0.72 + (!state.grounded ? 0.25 : 0);
    let targetRHip = -sinP * swingAmp + smoothCrouch * 0.72 + (!state.grounded ? -0.12 : 0);
    const lLift = Math.max(0, -sinP * dirSign) * 0.65 * stride;
    const rLift = Math.max(0, sinP * dirSign) * 0.65 * stride;
    let targetLKnee = -lLift - smoothCrouch * 1.15 - (!state.grounded ? 0.45 : 0);
    let targetRKnee = -rLift - smoothCrouch * 1.15 - (!state.grounded ? 0.25 : 0);
    let targetLFoot = -(targetLHip + targetLKnee) * 0.45;
    let targetRFoot = -(targetRHip + targetRKnee) * 0.45;

    if (state.attackKind === 'kick' && t > 0) {
      // Plant LEFT leg completely still; kick ONLY with RIGHT leg!
      targetLHip = smoothCrouch * 0.55;
      targetLKnee = -smoothCrouch * 0.9;
      targetLFoot = 0;

      const k = Math.sin(t * Math.PI);
      const snap = Math.pow(k, 0.78);
      targetRHip = 1.32 * snap;
      targetRKnee = -0.22 * (1 - Math.abs(t - 0.5) * 2) * 0.35;
      targetRFoot = -0.35 * snap;
    } else if (state.attackKind === 'stomp' && t > 0) {
      // Plant LEFT leg completely still; stomp down ONLY with RIGHT leg!
      targetLHip = smoothCrouch * 0.55;
      targetLKnee = -smoothCrouch * 0.9;
      targetLFoot = 0;

      if (t < 0.42) {
        const up = t / 0.42;
        targetRHip = 1.08 * up;
        targetRKnee = -1.25 * up;
        targetRFoot = 0.2 * up;
      } else {
        const d = (t - 0.42) / 0.58;
        const slam = Math.sin(d * Math.PI);
        targetRHip = THREE.MathUtils.lerp(1.08, 0.38, Math.min(1, d * 1.8));
        targetRKnee = THREE.MathUtils.lerp(-1.25, -0.18, Math.min(1, d * 1.8));
        targetRFoot = -0.45 * slam;
      }
    }

    const legDamp = isKicking ? 24 : 14;
    lHipX = THREE.MathUtils.damp(lHipX, targetLHip, legDamp, dt);
    lKneeX = THREE.MathUtils.damp(lKneeX, targetLKnee, legDamp, dt);
    lFootX = THREE.MathUtils.damp(lFootX, targetLFoot, legDamp, dt);
    rHipX = THREE.MathUtils.damp(rHipX, targetRHip, legDamp, dt);
    rKneeX = THREE.MathUtils.damp(rKneeX, targetRKnee, legDamp, dt);
    rFootX = THREE.MathUtils.damp(rFootX, targetRFoot, legDamp, dt);

    leftLeg.hip.rotation.x = lHipX;
    leftLeg.knee.rotation.x = lKneeX;
    leftLeg.foot.rotation.x = lFootX;
    leftLeg.hip.rotation.z = -0.04;

    rightLeg.hip.rotation.x = rHipX;
    rightLeg.knee.rotation.x = rKneeX;
    rightLeg.foot.rotation.x = rFootX;
    rightLeg.hip.rotation.z = 0.04;

    // REAL ARMS: relaxed hanging walk swing OR full orthodox boxing guard!
    let tLShX: number, tLShY: number, tLShZ: number;
    let tLElX: number, tLElY: number, tLElZ: number, tLWrY: number;
    let tRShX: number, tRShY: number, tRShZ: number;
    let tRElX: number, tRElY: number, tRElZ: number, tRWrY: number;

    if (!state.fistsEquipped) {
      const armSwing = (state.sprinting ? 0.58 : 0.38) * stride;
      tLShX = -sinP * armSwing + 0.1 + (state.sprinting ? 0.22 : 0);
      tRShX = sinP * armSwing + 0.1 + (state.sprinting ? 0.22 : 0);
      tLShY = 0;
      tRShY = 0;
      tLShZ = -0.14 - breathe * 0.5;
      tRShZ = 0.14 + breathe * 0.5;
      tLElX = 0.22 + Math.max(0, -sinP) * 0.32 * stride + (state.sprinting ? 0.52 : 0);
      tRElX = 0.22 + Math.max(0, sinP) * 0.32 * stride + (state.sprinting ? 0.52 : 0);
      tLElY = 0;
      tRElY = 0;
      tLElZ = 0;
      tRElZ = 0;
      tLWrY = 0;
      tRWrY = 0;
    } else {
      // Raised boxing guard connected cleanly to real shoulders!
      // Follow gentle clamped fraction of look pitch only slightly so fists stay grounded on torso
      const guardBob = Math.abs(cosP) * 0.03 * stride + breathe * 0.8;

      if (state.blocking) {
        // Tight high guard covering face/nose with vertical forearms
        tLShX = 1.48;
        tRShX = 1.48;
        tLShY = -0.32;
        tRShY = 0.32;
        tLShZ = -0.18;
        tRShZ = 0.18;
        tLElX = 1.38;
        tRElX = 1.38;
        tLElY = -0.22;
        tRElY = 0.22;
        tLElZ = 0;
        tRElZ = 0;
        tLWrY = 0.25;
        tRWrY = -0.25;
      } else {
        // Classic orthodox stance: left jab hand forward/slightly lower, right cross near cheek
        tLShX = 1.24 + guardBob;
        tLShY = -0.08;
        tLShZ = -0.16;
        tLElX = 1.12;
        tLElY = -0.24;
        tLElZ = 0;
        tLWrY = 0.0;

        tRShX = 1.16 + guardBob;
        tRShY = 0.1;
        tRShZ = 0.16;
        tRElX = 1.22;
        tRElY = 0.26;
        tRElZ = 0;
        tRWrY = 0.0;
      }

      // Snap real arm forward on jabs / heavy right hook (turning fist palm-down on impact!)
      if (state.attackKind === 'jabL' && t > 0) {
        tLShX = THREE.MathUtils.lerp(tLShX, 1.82, arc);
        tLShY = THREE.MathUtils.lerp(tLShY, -0.22, arc);
        tLShZ = THREE.MathUtils.lerp(tLShZ, -0.04, arc);
        tLElX = THREE.MathUtils.lerp(tLElX, 0.08, arc);
        tLElY = THREE.MathUtils.lerp(tLElY, 0.0, arc);
        tLWrY = THREE.MathUtils.lerp(0, -1.45, arc); // pronate palm-down!
      } else if (state.attackKind === 'jabR' && t > 0) {
        tRShX = THREE.MathUtils.lerp(tRShX, 1.82, arc);
        tRShY = THREE.MathUtils.lerp(tRShY, 0.24, arc);
        tRShZ = THREE.MathUtils.lerp(tRShZ, 0.04, arc);
        tRElX = THREE.MathUtils.lerp(tRElX, 0.08, arc);
        tRElY = THREE.MathUtils.lerp(tRElY, 0.0, arc);
        tRWrY = THREE.MathUtils.lerp(0, 1.45, arc); // pronate palm-down!
      } else if (state.attackKind === 'heavy' && t > 0) {
        if (t < 0.32) {
          // Big cocked right wind-up pulling elbow wide back
          const w = t / 0.32;
          tRShX = THREE.MathUtils.lerp(tRShX, 1.05, w);
          tRShY = THREE.MathUtils.lerp(tRShY, -0.52, w);
          tRShZ = THREE.MathUtils.lerp(tRShZ, 0.55, w);
          tRElX = THREE.MathUtils.lerp(tRElX, 1.38, w);
        } else {
          // Crushing sweeping hook across center!
          const s = (t - 0.32) / 0.68;
          const punch = Math.sin(s * Math.PI);
          tRShX = THREE.MathUtils.lerp(1.18, 1.72, punch);
          tRShY = THREE.MathUtils.lerp(-0.45, 0.58, punch);
          tRShZ = THREE.MathUtils.lerp(0.42, -0.05, punch);
          tRElX = THREE.MathUtils.lerp(1.28, 0.42, punch);
          tRElY = THREE.MathUtils.lerp(0.28, 0.45, punch);
          tRWrY = THREE.MathUtils.lerp(0, 1.5, punch);
        }
      }
    }

    if (state.checkingWatch && state.attackKind === 'none') {
      // Raise left forearm in front of face to inspect wristwatch!
      tLShX = 1.38;
      tLShY = -0.36;
      tLShZ = -0.04;
      tLElX = 1.46;
      tLElY = -0.44;
      tLElZ = 0;
      tLWrY = 0.72;
    }

    if (state.smokingActive && state.attackKind === 'none') {
      tRShX = 1.35;
      tRShY = -0.22;
      tRShZ = 0.08;
      tRElX = 1.62;
      tRElY = -0.32;
      tRElZ = 0;
      tRWrY = 0.65;
    } else if (state.drinkingActive && state.attackKind === 'none') {
      tRShX = 1.25;
      tRShY = 0.12;
      tRShZ = 0.15;
      tRElX = 1.48;
      tRElY = 0.25;
      tRElZ = 0;
      tRWrY = -0.55;
    }

    const armDamp = state.attackKind !== 'none' && state.attackKind !== 'kick' && state.attackKind !== 'stomp' ? 28 : 13;
    lShX = THREE.MathUtils.damp(lShX, tLShX, armDamp, dt);
    lShY = THREE.MathUtils.damp(lShY, tLShY, armDamp, dt);
    lShZ = THREE.MathUtils.damp(lShZ, tLShZ, armDamp, dt);
    lElX = THREE.MathUtils.damp(lElX, tLElX, armDamp, dt);
    lElY = THREE.MathUtils.damp(lElY, tLElY, armDamp, dt);
    lElZ = THREE.MathUtils.damp(lElZ, tLElZ, armDamp, dt);
    lWrY = THREE.MathUtils.damp(lWrY, tLWrY, armDamp, dt);

    rShX = THREE.MathUtils.damp(rShX, tRShX, armDamp, dt);
    rShY = THREE.MathUtils.damp(rShY, tRShY, armDamp, dt);
    rShZ = THREE.MathUtils.damp(rShZ, tRShZ, armDamp, dt);
    rElX = THREE.MathUtils.damp(rElX, tRElX, armDamp, dt);
    rElY = THREE.MathUtils.damp(rElY, tRElY, armDamp, dt);
    rElZ = THREE.MathUtils.damp(rElZ, tRElZ, armDamp, dt);
    rWrY = THREE.MathUtils.damp(rWrY, tRWrY, armDamp, dt);

    leftArm.shoulder.rotation.set(lShX, lShY, lShZ);
    leftArm.elbow.rotation.set(lElX, lElY, lElZ);
    leftArm.wrist.rotation.set(0, lWrY, 0);

    rightArm.shoulder.rotation.set(rShX, rShY, rShZ);
    rightArm.elbow.rotation.set(rElX, rElY, rElZ);
    rightArm.wrist.rotation.set(0, rWrY, 0);

    // Show active held weapon attached to right fist when stance is raised
    const showWeap = state.fistsEquipped && state.activeWeapon !== 'fists';
    rebarMesh.visible = showWeap && state.activeWeapon === 'rebar';
    boardMesh.visible = showWeap && state.activeWeapon === 'board';
    bottleGroup.visible = (showWeap && state.activeWeapon === 'bottle') || Boolean(state.drinkingActive);
    cigaretteGroup.visible = Boolean(state.smokingActive);
    snowballMesh.visible = showWeap && state.activeWeapon === 'snowball';

    // Scarf tails flutter lightly when running
    scarfTailL.rotation.x = 0.12 + stride * (0.28 + Math.abs(sinP) * 0.12);
    scarfTailR.rotation.x = 0.1 + stride * (0.22 + Math.abs(cosP) * 0.1);
  };

  const setOutfit = (outfit: OutfitId) => {
    if (outfit === 'olimpika') {
      jacketMat.color.setHex(0x2a5496);
      jacketMat.roughness = 0.56;
      scarfMat.color.setHex(0xf1f5f9);
    } else if (outfit === 'leather') {
      jacketMat.color.setHex(0x1f1b18);
      jacketMat.roughness = 0.34;
      scarfMat.color.setHex(0x8c2f2a);
    } else if (outfit === 'fufaika') {
      jacketMat.color.setHex(0x4f5a44);
      jacketMat.roughness = 0.92;
      scarfMat.color.setHex(0xb8ab94);
    } else {
      jacketMat.color.setHex(0xffffff);
      jacketMat.roughness = 0.72;
      scarfMat.color.setHex(0xffffff);
    }
  };

  return {
    root,
    update,
    setVisible: (v: boolean) => {
      root.visible = v;
    },
    setOutfit,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      shadowTex.dispose();
    },
  };
}

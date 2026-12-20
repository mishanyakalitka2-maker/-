import * as THREE from 'three';
import { GANG_ACCENT_NUM, type OutfitId, type WeaponId } from './gameTypes';
import type { RemotePlayerState } from './multiplayerTypes';
import { groundHeightAt } from './worldData';

const OUTFIT_COLORS: Record<OutfitId, number> = {
  default: 0x2b3b4c,
  olimpika: 0x1b3f72,
  leather: 0x1c1c20,
  fufaika: 0x3f4338,
};

export interface RemoteAvatar {
  state: RemotePlayerState;
  root: THREE.Group;
  hitFlash: number;
  applyServerState: (next: RemotePlayerState) => void;
  setHp: (hp: number, knockedOut: boolean) => void;
  triggerHitFlash: () => void;
  update: (dt: number, camX: number, camZ: number) => void;
  dispose: () => void;
}

export class RemotePlayerManager {
  public group = new THREE.Group();
  private avatars = new Map<string, RemoteAvatar>();

  public clear() {
    for (const a of this.avatars.values()) {
      this.group.remove(a.root);
      a.dispose();
    }
    this.avatars.clear();
  }

  public getAll(): RemoteAvatar[] {
    return Array.from(this.avatars.values());
  }

  public getById(id: string): RemoteAvatar | undefined {
    return this.avatars.get(id);
  }

  public syncList(players: RemotePlayerState[], selfId: string | null) {
    const keep = new Set<string>();
    for (const p of players) {
      if (p.id === selfId) continue;
      keep.add(p.id);
      this.upsertPlayer(p);
    }
    for (const id of Array.from(this.avatars.keys())) {
      if (!keep.has(id)) {
        this.removePlayer(id);
      }
    }
  }

  public upsertPlayer(state: RemotePlayerState) {
    const existing = this.avatars.get(state.id);
    if (existing) {
      existing.applyServerState(state);
      return;
    }
    const avatar = buildRemoteAvatar(state);
    this.avatars.set(state.id, avatar);
    this.group.add(avatar.root);
  }

  public removePlayer(id: string) {
    const existing = this.avatars.get(id);
    if (!existing) return;
    this.group.remove(existing.root);
    existing.dispose();
    this.avatars.delete(id);
  }

  public update(dt: number, camX: number, camZ: number) {
    for (const avatar of this.avatars.values()) {
      avatar.update(dt, camX, camZ);
    }
  }
}

function buildRemoteAvatar(initial: RemotePlayerState): RemoteAvatar {
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  let curState: RemotePlayerState = { ...initial };
  const targetPos = new THREE.Vector3(initial.x, initial.y, initial.z);
  let targetYaw = initial.yaw;
  let walkPhase = 0;

  const jacketMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: OUTFIT_COLORS[initial.outfitId] ?? OUTFIT_COLORS.default,
      roughness: 0.72,
      metalness: 0.05,
    }),
  );
  const pantsMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1a202a, roughness: 0.85, metalness: 0.02 }),
  );
  const bootMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d1a18, roughness: 0.55, metalness: 0.1 }),
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe6c1a2, roughness: 0.72, metalness: 0 }),
  );
  const hatMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x262422, roughness: 0.92, metalness: 0 }),
  );
  const gloveMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x202328, roughness: 0.85, metalness: 0.05 }),
  );
  const armbandMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initial.gangId ? GANG_ACCENT_NUM[initial.gangId] : 0x64748b,
      roughness: 0.65,
      metalness: 0.05,
    }),
  );

  // Body pivot faces -Z to align directly with camera yaw!
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.92, 0);
  bodyPivot.add(pelvis);

  const hip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.16, 0.21)), pantsMat);
  hip.castShadow = true;
  pelvis.add(hip);

  const torso = new THREE.Group();
  torso.position.set(0, 0.06, 0);
  pelvis.add(torso);

  const chest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.48, 0.25)), jacketMat);
  chest.position.set(0, 0.24, 0);
  chest.castShadow = true;
  torso.add(chest);

  const stripeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.75 }));
  const stripeL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.025, 0.44, 0.26)), stripeMat);
  stripeL.position.set(-0.15, 0.24, 0);
  stripeL.visible = initial.outfitId === 'olimpika';
  torso.add(stripeL);
  const stripeR = stripeL.clone();
  stripeR.position.x = 0.15;
  stripeR.visible = initial.outfitId === 'olimpika';
  torso.add(stripeR);

  // Head + Ushanka
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.56, 0);
  torso.add(headGroup);

  const head = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.24, 0.22)), skinMat);
  head.position.set(0, 0.12, 0);
  head.castShadow = true;
  headGroup.add(head);

  const hatTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.25, 0.11, 0.25)), hatMat);
  hatTop.position.set(0, 0.24, 0);
  headGroup.add(hatTop);
  const hatVisor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.08, 0.05)), hatMat);
  hatVisor.position.set(0, 0.21, -0.12);
  headGroup.add(hatVisor);

  // Subtle dark eyes facing -Z
  const eyeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x16181c }));
  const eyeL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.022, 0.02)), eyeMat);
  eyeL.position.set(-0.045, 0.14, -0.112);
  headGroup.add(eyeL);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.045;
  headGroup.add(eyeR);

  // Arms
  const makeArm = (side: -1 | 1) => {
    const sh = new THREE.Group();
    sh.position.set(side * 0.24, 0.44, 0);
    torso.add(sh);

    const upper = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.06, 0.054, 0.27, 8)),
      jacketMat,
    );
    upper.position.set(0, -0.135, 0);
    upper.castShadow = true;
    sh.add(upper);

    if (side === -1) {
      const band = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.064, 0.062, 0.075, 10)),
        armbandMat,
      );
      band.position.set(0, -0.13, 0);
      band.visible = initial.gangId !== null;
      sh.add(band);
      sh.userData.armband = band;
    }

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.27, 0);
    sh.add(elbow);

    const fore = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.052, 0.046, 0.24, 8)),
      jacketMat,
    );
    fore.position.set(0, -0.12, 0);
    fore.castShadow = true;
    elbow.add(fore);

    const fist = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.075, 0.08, 0.085)), gloveMat);
    fist.position.set(0, -0.25, 0);
    elbow.add(fist);

    return { sh, elbow, fist };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Attach melee weapon meshes onto right fist
  const rebarMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.62, 8)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x625a54, roughness: 0.45, metalness: 0.8 })),
  );
  rebarMesh.rotation.x = Math.PI / 2;
  rebarMesh.position.set(0, -0.26, -0.24);
  rebarMesh.visible = false;
  rightArm.elbow.add(rebarMesh);

  const boardMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.075, 0.025, 0.68)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xa57a4a, roughness: 0.85 })),
  );
  boardMesh.position.set(0, -0.26, -0.26);
  boardMesh.visible = false;
  rightArm.elbow.add(boardMesh);

  const bottleMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.026, 0.032, 0.22, 8)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x2a7a3e, roughness: 0.2, metalness: 0.1 })),
  );
  bottleMesh.rotation.x = Math.PI / 2;
  bottleMesh.position.set(0, -0.26, -0.1);
  bottleMesh.visible = false;
  rightArm.elbow.add(bottleMesh);

  // Legs
  const makeLeg = (side: -1 | 1) => {
    const hipJ = new THREE.Group();
    hipJ.position.set(side * 0.095, -0.04, 0);
    pelvis.add(hipJ);

    const thigh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.075, 0.065, 0.42, 8)),
      pantsMat,
    );
    thigh.position.set(0, -0.21, 0);
    thigh.castShadow = true;
    hipJ.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.42, 0);
    hipJ.add(knee);

    const shin = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.062, 0.052, 0.36, 8)),
      pantsMat,
    );
    shin.position.set(0, -0.18, 0);
    shin.castShadow = true;
    knee.add(shin);

    const boot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.11, 0.21)), bootMat);
    boot.position.set(0, -0.4, -0.035);
    boot.castShadow = true;
    knee.add(boot);

    return { hipJ, knee };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Floating Overhead Name + Gang + HP Sprite
  const badgeCanvas = document.createElement('canvas');
  badgeCanvas.width = 256;
  badgeCanvas.height = 74;
  const badgeTex = new THREE.CanvasTexture(badgeCanvas);
  const badgeMat = new THREE.SpriteMaterial({
    map: badgeTex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const badgeSprite = new THREE.Sprite(badgeMat);
  badgeSprite.position.set(0, 2.08, 0);
  badgeSprite.scale.set(1.55, 0.45, 1);
  root.add(badgeSprite);

  const redrawBadge = () => {
    const ctx = badgeCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 256, 74);

    ctx.fillStyle = curState.isLeader ? 'rgba(24, 17, 9, 0.86)' : 'rgba(10, 15, 22, 0.78)';
    ctx.beginPath();
    ctx.roundRect(14, 6, 228, 60, 8);
    ctx.fill();
    ctx.strokeStyle = curState.isLeader
      ? '#facc15'
      : curState.gangId
        ? '#e0aa64'
        : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = curState.isLeader ? 2.6 : 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillStyle = curState.isLeader ? '#fef08a' : '#f8fafc';
    ctx.fillText(curState.name.slice(0, 18), 128, 28);

    ctx.font = '13px sans-serif';
    ctx.fillStyle = curState.isLeader ? '#fde047' : curState.gangName ? '#f3c677' : '#94a3b8';
    const subLabel = curState.gangName
      ? curState.isLeader
        ? `${curState.rankLabel ?? 'Старший'} · «${curState.gangName}»`
        : `«${curState.gangName}»`
      : 'Уличный';
    ctx.fillText(subLabel.slice(0, 28), 128, 46);

    const hpPct = Math.max(0, Math.min(1, curState.hp / Math.max(1, curState.maxHp)));
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(36, 53, 184, 7);
    ctx.fillStyle = hpPct > 0.5 ? '#22c55e' : hpPct > 0.25 ? '#f59e0b' : '#ef4444';
    ctx.fillRect(36, 53, Math.round(184 * hpPct), 7);

    badgeTex.needsUpdate = true;
  };

  redrawBadge();
  root.position.set(initial.x, initial.y, initial.z);
  root.rotation.y = initial.yaw;

  const syncVisualAppearance = () => {
    jacketMat.color.setHex(OUTFIT_COLORS[curState.outfitId] ?? OUTFIT_COLORS.default);
    stripeL.visible = curState.outfitId === 'olimpika';
    stripeR.visible = curState.outfitId === 'olimpika';
    const band = leftArm.sh.userData.armband as THREE.Mesh | undefined;
    if (band) {
      band.visible = curState.gangId !== null;
    }
    if (curState.gangId) {
      armbandMat.color.setHex(GANG_ACCENT_NUM[curState.gangId] ?? 0xe0aa64);
    }
  };

  const avatar: RemoteAvatar = {
    state: curState,
    root,
    hitFlash: 0,
    applyServerState(next) {
      const appearanceChanged =
        next.outfitId !== curState.outfitId ||
        next.gangId !== curState.gangId ||
        next.gangName !== curState.gangName ||
        next.rankLabel !== curState.rankLabel ||
        next.isLeader !== curState.isLeader ||
        next.name !== curState.name ||
        next.hp !== curState.hp ||
        next.maxHp !== curState.maxHp;
      curState = { ...next };
      avatar.state = curState;
      targetPos.set(next.x, next.y, next.z);
      targetYaw = next.yaw;
      if (appearanceChanged) {
        syncVisualAppearance();
        redrawBadge();
      }
    },
    setHp(hp, knockedOut) {
      curState.hp = hp;
      curState.knockedOut = knockedOut;
      avatar.state = curState;
      redrawBadge();
    },
    triggerHitFlash() {
      avatar.hitFlash = 0.22;
    },
    update(dt, camX, camZ) {
      const prevX = root.position.x;
      const prevZ = root.position.z;

      root.position.x = THREE.MathUtils.damp(root.position.x, targetPos.x, 15, dt);
      root.position.z = THREE.MathUtils.damp(root.position.z, targetPos.z, 15, dt);
      const groundY = groundHeightAt(root.position.x, root.position.z);
      root.position.y = THREE.MathUtils.damp(root.position.y, Math.max(groundY, targetPos.y), 16, dt);

      let dyaw = targetYaw - root.rotation.y;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      root.rotation.y += dyaw * Math.min(1, dt * 16);

      if (avatar.hitFlash > 0) {
        avatar.hitFlash = Math.max(0, avatar.hitFlash - dt);
        jacketMat.emissive.setHex(0x7f1d1d);
        jacketMat.emissiveIntensity = avatar.hitFlash * 2.5;
      } else if (jacketMat.emissiveIntensity > 0) {
        jacketMat.emissiveIntensity = 0;
      }

      const distCam = Math.hypot(camX - root.position.x, camZ - root.position.z);
      badgeSprite.visible = !curState.knockedOut && distCam < 52;
      if (badgeSprite.visible) {
        badgeMat.opacity = distCam < 28 ? 1 : Math.max(0, 1 - (distCam - 28) / 24);
      }

      if (curState.knockedOut) {
        bodyPivot.rotation.x = THREE.MathUtils.damp(bodyPivot.rotation.x, Math.PI / 2 - 0.08, 10, dt);
        bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, 0.16, 10, dt);
        rebarMesh.visible = false;
        boardMesh.visible = false;
        bottleMesh.visible = false;
        return;
      }

      bodyPivot.rotation.x = THREE.MathUtils.damp(bodyPivot.rotation.x, 0, 12, dt);
      bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, 0, 12, dt);
      pelvis.position.y = THREE.MathUtils.damp(pelvis.position.y, curState.crouching ? 0.64 : 0.92, 12, dt);

      const moveDist = Math.hypot(root.position.x - prevX, root.position.z - prevZ);
      const speed = dt > 0.001 ? moveDist / dt : 0;

      if (speed > 0.35) {
        walkPhase += dt * Math.min(15, speed * 2.7);
        const s = Math.sin(walkPhase);
        leftLeg.hipJ.rotation.x = s * 0.5;
        rightLeg.hipJ.rotation.x = -s * 0.5;
        leftLeg.knee.rotation.x = Math.max(0, -s) * 0.6;
        rightLeg.knee.rotation.x = Math.max(0, s) * 0.6;
      } else {
        leftLeg.hipJ.rotation.x = THREE.MathUtils.damp(leftLeg.hipJ.rotation.x, 0, 10, dt);
        rightLeg.hipJ.rotation.x = THREE.MathUtils.damp(rightLeg.hipJ.rotation.x, 0, 10, dt);
        leftLeg.knee.rotation.x = THREE.MathUtils.damp(leftLeg.knee.rotation.x, 0, 10, dt);
        rightLeg.knee.rotation.x = THREE.MathUtils.damp(rightLeg.knee.rotation.x, 0, 10, dt);
      }

      const armed = curState.fistsEquipped;
      rebarMesh.visible = armed && curState.activeWeapon === 'rebar';
      boardMesh.visible = armed && curState.activeWeapon === 'board';
      bottleMesh.visible = armed && curState.activeWeapon === 'bottle';

      let lShX = -0.08;
      let lElX = -0.22;
      let rShX = -0.08;
      let rElX = -0.22;

      if (armed) {
        if (curState.blocking) {
          lShX = -1.45;
          lElX = -1.45;
          rShX = -1.45;
          rElX = -1.45;
        } else {
          lShX = -1.18;
          lElX = -1.15;
          rShX = -1.14;
          rElX = -1.22;
        }

        if (curState.attackKind !== 'none' && curState.attackTimer > 0) {
          const arc = Math.sin(Math.min(1, curState.attackTimer) * Math.PI);
          if (curState.attackKind === 'jabL') {
            lShX = THREE.MathUtils.lerp(lShX, -1.78, arc);
            lElX = THREE.MathUtils.lerp(lElX, -0.08, arc);
          } else if (curState.attackKind === 'jabR' || curState.attackKind === 'heavy') {
            rShX = THREE.MathUtils.lerp(rShX, -1.85, arc);
            rElX = THREE.MathUtils.lerp(rElX, -0.08, arc);
          } else if (curState.attackKind === 'kick' || curState.attackKind === 'stomp') {
            rightLeg.hipJ.rotation.x = THREE.MathUtils.lerp(0, -1.18, arc);
            rightLeg.knee.rotation.x = THREE.MathUtils.lerp(0, 0.35, arc);
          }
        }
      } else if (speed > 0.35) {
        const s = Math.sin(walkPhase);
        lShX = -s * 0.36;
        rShX = s * 0.36;
      }

      leftArm.sh.rotation.x = THREE.MathUtils.damp(leftArm.sh.rotation.x, lShX, 16, dt);
      leftArm.elbow.rotation.x = THREE.MathUtils.damp(leftArm.elbow.rotation.x, lElX, 16, dt);
      rightArm.sh.rotation.x = THREE.MathUtils.damp(rightArm.sh.rotation.x, rShX, 16, dt);
      rightArm.elbow.rotation.x = THREE.MathUtils.damp(rightArm.elbow.rotation.x, rElX, 16, dt);
    },
    dispose() {
      badgeTex.dispose();
      badgeMat.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };

  return avatar;
}

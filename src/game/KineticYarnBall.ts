import {
  Color3,
  Color4,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { ARENA_CONFIG } from '../config/arena';
import type { AudioManager } from './AudioManager';
import type { Effects } from './Effects';
import type { Player } from './Player';

interface YarnSegment {
  mesh: Mesh;
  mat: StandardMaterial;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  age: number;
  maxAge: number;
}

function drawBraidedYarnTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('kinetic_yarn_tex', { width: 512, height: 512 }, scene, false);
  const c = tex.getContext() as CanvasRenderingContext2D;

  // Deep velvety plum base
  c.fillStyle = '#381026';
  c.fillRect(0, 0, 512, 512);

  const palette = ['#ff4d88', '#ffcf4d', '#4de0b2', '#b26bff', '#ff85b3', '#ffe69a'];
  // Dense layered crisscrossing yarn strands for rich 3D parallax texture
  for (let layer = 0; layer < 4; layer++) {
    const angle = (layer * Math.PI) / 4 + 0.18;
    c.save();
    c.translate(256, 256);
    c.rotate(angle);
    c.translate(-380, -380);
    for (let y = 0; y < 760; y += 16) {
      const col = palette[(Math.floor(y / 16) + layer * 2) % palette.length];
      c.strokeStyle = '#1b0714';
      c.lineWidth = 11;
      c.beginPath();
      c.moveTo(0, y);
      for (let x = 0; x <= 760; x += 38) {
        c.lineTo(x, y + Math.sin(x * 0.04 + layer) * 5);
      }
      c.stroke();

      c.strokeStyle = col;
      c.lineWidth = 7.5;
      c.stroke();

      // Specular yarn fiber highlight
      c.strokeStyle = 'rgba(255,255,255,0.34)';
      c.lineWidth = 2;
      c.stroke();
    }
    c.restore();
  }

  tex.update(true);
  return tex;
}

/**
 * Disproportionately huge, paradoxically high-budget 3D parallax yarn ball
 * for Dasha Phase 2 ("Кинетическая пряжа"):
 * - Multi-layered 3D braided core + 3 parallax counter-rotating yarn rings + skewered needle
 * - Rolls physically across the arena, unwinding glowing 3D kinetic yarn threads
 * - Player must dodge threads or fight back (sword/gun hits knock the ball away & snap nearby threads!)
 */
export class KineticYarnBall {
  private readonly scene: Scene;
  private readonly effects: Effects;
  private readonly audio: AudioManager;

  private readonly root: TransformNode;
  private readonly spinNode: TransformNode;
  private readonly coreMesh: Mesh;
  private readonly coreMat: StandardMaterial;
  private readonly yarnTex: DynamicTexture;
  private readonly parallaxRings: Mesh[] = [];
  private readonly ringMats: StandardMaterial[] = [];
  private readonly needleMesh: Mesh;
  private readonly pommelMesh: Mesh;
  private readonly shadowDisc: Mesh;

  private readonly segments: YarnSegment[] = [];
  private readonly radius = 2.45;
  private active = false;
  private x = 0;
  private z = 0;
  private vx = 7.5;
  private vz = 4.5;
  private lastAnchorX = 0;
  private lastAnchorZ = 0;
  private contactCooldown = 0;
  private hitCooldown = 0;
  private squashTimer = 0;
  private time = 0;

  constructor(scene: Scene, effects: Effects, audio: AudioManager) {
    this.scene = scene;
    this.effects = effects;
    this.audio = audio;

    this.root = new TransformNode('kineticYarnRoot', scene);
    this.spinNode = new TransformNode('kineticYarnSpin', scene);
    this.spinNode.parent = this.root;
    this.spinNode.position.y = this.radius;

    this.yarnTex = drawBraidedYarnTexture(scene);
    this.coreMat = new StandardMaterial('kineticYarnCoreMat', scene);
    this.coreMat.diffuseTexture = this.yarnTex;
    this.coreMat.emissiveTexture = this.yarnTex;
    this.coreMat.emissiveColor = new Color3(0.75, 0.62, 0.72);
    this.coreMat.specularColor = new Color3(0.45, 0.35, 0.42);
    this.coreMat.specularPower = 24;

    this.coreMesh = MeshBuilder.CreateSphere(
      'kineticYarnCore',
      { diameter: this.radius * 1.92, segments: 20 },
      scene,
    );
    this.coreMesh.material = this.coreMat;
    this.coreMesh.parent = this.spinNode;
    this.coreMesh.isPickable = false;

    // 3 nested tilted 3D parallax torus shells for dramatic braided depth
    const ringColors = [
      new Color3(1.0, 0.34, 0.62),
      new Color3(1.0, 0.82, 0.3),
      new Color3(0.3, 0.9, 0.72),
    ];
    const ringTilts: Array<[number, number, number]> = [
      [0.45, 0.2, 0.9],
      [-0.75, 1.1, 0.35],
      [1.25, -0.5, 0.6],
    ];
    for (let i = 0; i < 3; i++) {
      const mat = new StandardMaterial(`yarnRingMat_${i}`, scene);
      mat.emissiveColor = ringColors[i];
      mat.diffuseColor = ringColors[i].scale(0.5);
      mat.specularColor = new Color3(0.5, 0.5, 0.5);
      this.ringMats.push(mat);

      const ring = MeshBuilder.CreateTorus(
        `yarnParallaxRing_${i}`,
        { diameter: this.radius * (2.02 + i * 0.1), thickness: 0.34 - i * 0.04, tessellation: 28 },
        scene,
      );
      ring.rotation.set(ringTilts[i][0], ringTilts[i][1], ringTilts[i][2]);
      ring.material = mat;
      ring.parent = this.spinNode;
      ring.isPickable = false;
      this.parallaxRings.push(ring);
    }

    // Giant knitting needle impaled diagonally through the yarn ball
    const needleMat = new StandardMaterial('yarnNeedleMat', scene);
    needleMat.emissiveColor = new Color3(0.75, 0.82, 0.92);
    needleMat.diffuseColor = new Color3(0.85, 0.9, 0.96);
    this.ringMats.push(needleMat);

    this.needleMesh = MeshBuilder.CreateCylinder(
      'yarnSkewerNeedle',
      { diameterTop: 0.06, diameterBottom: 0.24, height: this.radius * 3.1, tessellation: 10 },
      scene,
    );
    this.needleMesh.rotation.set(0.4, 0.2, 0.95);
    this.needleMesh.material = needleMat;
    this.needleMesh.parent = this.spinNode;
    this.needleMesh.isPickable = false;

    const pommelMat = new StandardMaterial('yarnPommelMat', scene);
    pommelMat.emissiveColor = new Color3(1.0, 0.28, 0.58);
    this.ringMats.push(pommelMat);
    this.pommelMesh = MeshBuilder.CreateSphere('yarnNeedlePommel', { diameter: 0.62, segments: 10 }, scene);
    this.pommelMesh.position.y = -this.radius * 1.52;
    this.pommelMesh.material = pommelMat;
    this.pommelMesh.parent = this.needleMesh;
    this.pommelMesh.isPickable = false;

    // Ground shadow
    const shadowMat = new StandardMaterial('yarnShadowMat', scene);
    shadowMat.diffuseColor = Color3.Black();
    shadowMat.emissiveColor = Color3.Black();
    shadowMat.disableLighting = true;
    shadowMat.alpha = 0.48;
    shadowMat.backFaceCulling = false;
    this.ringMats.push(shadowMat);

    this.shadowDisc = MeshBuilder.CreateDisc(
      'yarnShadow',
      { radius: this.radius * 1.12, tessellation: 24 },
      scene,
    );
    this.shadowDisc.rotation.x = Math.PI / 2;
    this.shadowDisc.position.y = 0.04;
    this.shadowDisc.material = shadowMat;
    this.shadowDisc.parent = this.root;
    this.shadowDisc.isPickable = false;

    this.root.setEnabled(false);
  }

  isActive(): boolean {
    return this.active;
  }

  getPosition(): { x: number; z: number; radius: number } {
    return { x: this.x, z: this.z, radius: this.radius };
  }

  activate(originX: number, originZ: number, targetX: number, targetZ: number): void {
    this.clearThreads();
    this.active = true;
    this.x = originX;
    this.z = originZ;
    this.lastAnchorX = originX;
    this.lastAnchorZ = originZ;
    const dx = targetX - originX;
    const dz = targetZ - originZ;
    const d = Math.hypot(dx, dz) || 1;
    this.vx = (dx / d) * 8.6;
    this.vz = (dz / d) * 8.6;
    this.contactCooldown = 0.6;
    this.hitCooldown = 0;
    this.squashTimer = 0.3;
    this.root.position.set(this.x, 0, this.z);
    this.root.setEnabled(true);
    this.effects.spawnBurst(
      new Vector3(this.x, this.radius, this.z),
      new Color4(1, 0.36, 0.66, 1),
      new Color4(1, 0.85, 0.35, 0.9),
      30,
      9.0,
      0.55,
      0.5,
    );
  }

  reset(): void {
    this.active = false;
    this.clearThreads();
    this.root.setEnabled(false);
  }

  private clearThreads(): void {
    for (const seg of this.segments) {
      seg.mesh.dispose();
      seg.mat.dispose();
    }
    this.segments.length = 0;
  }

  private spawnThreadSegment(x1: number, z1: number, x2: number, z2: number): void {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) return;

    if (this.segments.length >= 22) {
      const oldest = this.segments.shift();
      if (oldest) {
        oldest.mesh.dispose();
        oldest.mat.dispose();
      }
    }

    const col =
      this.segments.length % 2 === 0
        ? new Color3(1.0, 0.34, 0.64)
        : new Color3(0.32, 0.96, 0.8);
    const mat = this.effects.createEmissiveMaterial('yarnThreadMat', col, 0.9);
    const mesh = MeshBuilder.CreateBox(
      'yarnThreadSeg',
      { width: 0.24, height: 0.22, depth: len + 0.16 },
      this.scene,
    );
    mesh.position.set((x1 + x2) * 0.5, 0.28, (z1 + z2) * 0.5);
    mesh.rotation.y = Math.atan2(dx, dz);
    mesh.material = mat;
    mesh.isPickable = false;

    this.segments.push({ mesh, mat, x1, z1, x2, z2, age: 0, maxAge: 4.6 });
  }

  /**
   * Player fights back against the kinetic yarn ball (sword or machine gun):
   * knocks the giant ball backward and snaps nearby yarn threads!
   */
  deflect(fromX: number, fromZ: number, force: number, snapThreads: boolean, addShake: (v: number) => void): boolean {
    if (!this.active || this.hitCooldown > 0) return false;
    this.hitCooldown = snapThreads ? 0.22 : 0.08;
    const dx = this.x - fromX;
    const dz = this.z - fromZ;
    const d = Math.hypot(dx, dz) || 1;
    this.vx = (dx / d) * force;
    this.vz = (dz / d) * force;
    this.squashTimer = 0.26;

    this.effects.spawnBurst(
      new Vector3(this.x, this.radius * 0.8, this.z),
      new Color4(1, 0.86, 0.35, 1),
      new Color4(1, 0.32, 0.65, 0.9),
      snapThreads ? 22 : 10,
      8.2,
      0.46,
      0.38,
    );
    this.audio.play(snapThreads ? 'heavyHit' : 'lightHit');
    addShake(snapThreads ? 0.28 : 0.1);

    if (snapThreads) {
      for (let i = this.segments.length - 1; i >= 0; i--) {
        const s = this.segments[i];
        const mx = (s.x1 + s.x2) * 0.5;
        const mz = (s.z1 + s.z2) * 0.5;
        if (Math.hypot(mx - fromX, mz - fromZ) < 5.0) {
          s.mesh.dispose();
          s.mat.dispose();
          this.segments.splice(i, 1);
        }
      }
    }
    return true;
  }

  private distPointToSegment(px: number, pz: number, x1: number, z1: number, x2: number, z2: number): number {
    const vx = x2 - x1;
    const vz = z2 - z1;
    const l2 = vx * vx + vz * vz;
    if (l2 < 0.0001) return Math.hypot(px - x1, pz - z1);
    const t = Math.max(0, Math.min(1, ((px - x1) * vx + (pz - z1) * vz) / l2));
    return Math.hypot(px - (x1 + t * vx), pz - (z1 + t * vz));
  }

  update(dt: number, player: Player, addShake: (v: number) => void): void {
    this.time += dt;
    this.contactCooldown = Math.max(0, this.contactCooldown - dt);
    this.hitCooldown = Math.max(0, this.hitCooldown - dt);

    // Update & collide yarn thread segments
    for (let i = this.segments.length - 1; i >= 0; i--) {
      const seg = this.segments[i];
      seg.age += dt;
      if (seg.age >= seg.maxAge) {
        seg.mesh.dispose();
        seg.mat.dispose();
        this.segments.splice(i, 1);
        continue;
      }
      const lifeLeft = 1 - seg.age / seg.maxAge;
      seg.mat.alpha = Math.min(0.92, lifeLeft * 1.8) * (0.82 + Math.sin(this.time * 14 + i) * 0.16);
      seg.mesh.position.y = 0.24 + Math.sin(this.time * 8 + i * 0.7) * 0.06;

      if (seg.age > 0.28) {
        const dist = this.distPointToSegment(player.pos.x, player.pos.z, seg.x1, seg.z1, seg.x2, seg.z2);
        if (dist < 0.62) {
          player.applySlow(0.56, 0.35);
          if (this.contactCooldown <= 0) {
            const res = player.takeDamage(11, (seg.x1 + seg.x2) * 0.5, (seg.z1 + seg.z2) * 0.5, addShake);
            if (res !== 'ignored') this.contactCooldown = 0.7;
          }
        }
      }
    }

    if (!this.active) return;

    // Gentle homing curve toward player while preserving kinetic momentum
    const toPX = player.pos.x - this.x;
    const toPZ = player.pos.z - this.z;
    const distP = Math.hypot(toPX, toPZ) || 1;
    this.vx += (toPX / distP) * 4.4 * dt;
    this.vz += (toPZ / distP) * 4.4 * dt;

    // Maintain brisk kinetic speed
    const spd = Math.hypot(this.vx, this.vz) || 1;
    const targetSpd = Math.max(7.8, Math.min(13.5, spd));
    this.vx = (this.vx / spd) * targetSpd;
    this.vz = (this.vz / spd) * targetSpd;

    const prevX = this.x;
    const prevZ = this.z;
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    // Bounce off arena walls with rumble & squash
    const maxR = ARENA_CONFIG.radius - this.radius - 0.35;
    const dCenter = Math.hypot(this.x, this.z);
    if (dCenter > maxR) {
      const nx = this.x / dCenter;
      const nz = this.z / dCenter;
      this.x = nx * maxR;
      this.z = nz * maxR;
      const dot = this.vx * nx + this.vz * nz;
      if (dot > 0) {
        this.vx -= 2 * dot * nx;
        this.vz -= 2 * dot * nz;
      }
      this.squashTimer = 0.24;
      this.audio.playGiantSlam();
      addShake(0.24);
      this.effects.spawnBurst(
        new Vector3(this.x, 1.0, this.z),
        new Color4(1, 0.45, 0.72, 1),
        new Color4(1, 0.85, 0.35, 0.8),
        16,
        7.0,
        0.42,
        0.35,
      );
    }

    // Lay down kinetic yarn thread every ~1.2 units rolled
    if (Math.hypot(this.x - this.lastAnchorX, this.z - this.lastAnchorZ) >= 1.2) {
      this.spawnThreadSegment(this.lastAnchorX, this.lastAnchorZ, this.x, this.z);
      this.lastAnchorX = this.x;
      this.lastAnchorZ = this.z;
    }

    // True 3D rolling rotation + multi-layer parallax spin
    const stepX = this.x - prevX;
    const stepZ = this.z - prevZ;
    this.spinNode.rotation.x += stepZ / this.radius;
    this.spinNode.rotation.z -= stepX / this.radius;
    this.parallaxRings[0].rotation.y += dt * 3.2;
    this.parallaxRings[1].rotation.x -= dt * 4.1;
    this.parallaxRings[2].rotation.z += dt * 5.0;

    // Juicy squash-and-stretch bounce
    let sx = 1;
    let sy = 1;
    if (this.squashTimer > 0) {
      this.squashTimer = Math.max(0, this.squashTimer - dt);
      const t = this.squashTimer / 0.26;
      sx = 1 + 0.24 * t;
      sy = 1 - 0.2 * t;
    }
    const rumble = Math.abs(Math.sin(this.time * 9)) * 0.16;
    this.spinNode.scaling.set(sx, sy, sx);
    this.spinNode.position.y = this.radius * sy + rumble;
    this.root.position.set(this.x, 0, this.z);

    // Direct ball collision with player
    if (this.contactCooldown <= 0 && Math.hypot(player.pos.x - this.x, player.pos.z - this.z) < this.radius + 0.45) {
      const res = player.takeDamage(18, this.x, this.z, addShake);
      if (res !== 'ignored') {
        this.contactCooldown = 0.85;
        this.squashTimer = 0.2;
      }
    }
  }

  dispose(): void {
    this.clearThreads();
    this.yarnTex.dispose();
    this.coreMat.dispose();
    this.coreMesh.dispose();
    for (const r of this.parallaxRings) r.dispose();
    for (const m of this.ringMats) m.dispose();
    this.pommelMesh.dispose();
    this.needleMesh.dispose();
    this.shadowDisc.dispose();
    this.spinNode.dispose();
    this.root.dispose();
  }
}

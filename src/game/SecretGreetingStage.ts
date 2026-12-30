import { Color3, Material, Mesh, MeshBuilder, Scene, StandardMaterial, Texture } from '@babylonjs/core';
import { ASSETS, PROPS, assetPath } from '../config/assets';
import { BillboardSprite } from './BillboardSprite';

interface FloatingTangerine {
  mesh: Mesh;
  baseAngle: number;
  radius: number;
  baseY: number;
  speed: number;
  phase: number;
  spinSpeed: number;
}

/**
 * Festive tangerine-filled desert stage surrounding Troakar during secret-boss
 * New Year voice greetings.
 */
export class SecretGreetingStage {
  private readonly props: BillboardSprite[] = [];
  private readonly tangerines: FloatingTangerine[] = [];
  private readonly materials: StandardMaterial[] = [];
  private readonly meshes: Mesh[] = [];
  private time = 0;

  constructor(scene: Scene) {
    // Ground altars, tables, bowls and tangerine hands framing Troakar (who stands at 0, 0, 1.5)
    const groundItems: Array<{ path: string; x: number; z: number; size: number; y?: number; tilt?: number }> = [
      { path: PROPS.tangerine_altar.path, x: -3.2, z: 2.3, size: 2.9 },
      { path: PROPS.tangerine_altar.path, x: 3.2, z: 2.3, size: 2.9 },
      { path: PROPS.tangerine_table.path, x: -2.4, z: 0.2, size: 2.3 },
      { path: PROPS.tangerine_table.path, x: 2.4, z: 0.2, size: 2.3 },
      { path: PROPS.tangerine_hand.path, x: -4.4, z: 3.6, size: 3.0, tilt: -0.14 },
      { path: PROPS.tangerine_hand.path, x: 4.4, z: 3.6, size: 3.0, tilt: 0.14 },
      { path: assetPath('assets/arena/fruit.png'), x: -1.6, z: 3.2, size: 2.1 },
      { path: assetPath('assets/arena/fruit.png'), x: 1.6, z: 3.2, size: 2.1 },
      { path: assetPath('assets/arena/fruit.png'), x: -3.8, z: -0.4, size: 1.75 },
      { path: assetPath('assets/arena/fruit.png'), x: 3.8, z: -0.4, size: 1.75 },
    ];

    for (let i = 0; i < groundItems.length; i++) {
      const item = groundItems[i];
      const sp = new BillboardSprite(scene, {
        name: `greeting_prop_${i}`,
        asset: { path: item.path, width: item.size, height: item.size, yOffset: item.size * 0.5 },
        unlit: true,
        withShadow: true,
        shadowRadius: item.size * 0.28,
        preserveAspect: true,
        emissiveTint: new Color3(1.0, 0.94, 0.84),
      });
      sp.setPosition(item.x, item.z, item.y ?? 0);
      if (item.tilt) sp.setManualTilt(item.tilt);
      sp.updateAnimation(0, 0, 0);
      this.props.push(sp);
    }

    // Shared texture & material for floating + scattered tangerines
    const tangTex = new Texture(ASSETS.tangerine.path, scene);
    tangTex.hasAlpha = true;
    const tangMat = new StandardMaterial('greeting_tangerine_mat', scene);
    tangMat.diffuseTexture = tangTex;
    tangMat.emissiveTexture = tangTex;
    tangMat.diffuseColor = Color3.Black();
    tangMat.emissiveColor = new Color3(1.0, 0.96, 0.88);
    tangMat.disableLighting = true;
    tangMat.backFaceCulling = false;
    tangMat.useAlphaFromDiffuseTexture = true;
    tangMat.transparencyMode = Material.MATERIAL_ALPHATESTANDBLEND;
    this.materials.push(tangMat);

    // Scatter a pile of resting tangerines on the desert floor
    const pileSpots: Array<[number, number, number]> = [
      [-1.3, 0.4, 0.72], [-0.9, -0.2, 0.65], [1.1, 0.35, 0.7], [1.45, -0.15, 0.62],
      [-2.1, 1.5, 0.8], [2.15, 1.45, 0.78], [-0.55, 0.1, 0.58], [0.6, 0.15, 0.6],
      [-2.9, 3.0, 0.85], [2.95, 2.9, 0.82],
    ];
    for (let i = 0; i < pileSpots.length; i++) {
      const [px, pz, s] = pileSpots[i];
      const m = MeshBuilder.CreatePlane(`greeting_pile_tang_${i}`, { width: s, height: s }, scene);
      m.material = tangMat;
      m.billboardMode = Mesh.BILLBOARDMODE_ALL;
      m.position.set(px, s * 0.46, pz);
      m.isPickable = false;
      this.meshes.push(m);
    }

    // 14 floating/orbiting tangerines bobbing around Troakar in the golden desert air
    for (let i = 0; i < 14; i++) {
      const size = 0.68 + (i % 4) * 0.16;
      const m = MeshBuilder.CreatePlane(`greeting_orbit_tang_${i}`, { width: size, height: size }, scene);
      m.material = tangMat;
      m.billboardMode = Mesh.BILLBOARDMODE_ALL;
      m.isPickable = false;
      this.meshes.push(m);
      this.tangerines.push({
        mesh: m,
        baseAngle: (i / 14) * Math.PI * 2,
        radius: 2.3 + (i % 3) * 1.15,
        baseY: 1.55 + (i % 4) * 0.78,
        speed: 0.42 + (i % 3) * 0.14,
        phase: i * 0.9,
        spinSpeed: (i % 2 === 0 ? 1 : -1) * (1.2 + (i % 3) * 0.5),
      });
    }
    this.update(0, false);
  }

  update(dt: number, talking: boolean): void {
    this.time += dt * (talking ? 0.42 : 0.25);
    for (const sp of this.props) {
      sp.updateAnimation(dt, 0, 0);
    }
    for (const t of this.tangerines) {
      const a = t.baseAngle + this.time * t.speed;
      const x = Math.cos(a) * t.radius;
      const z = 1.5 + Math.sin(a) * t.radius * 0.72;
      const y = t.baseY + Math.sin(this.time * 2.4 + t.phase) * (talking ? 0.14 : 0.09);
      t.mesh.position.set(x, y, z);
      t.mesh.rotation.z += dt * t.spinSpeed * (talking ? 0.45 : 0.22);
    }
  }

  dispose(): void {
    for (const sp of this.props) sp.dispose();
    for (const m of this.meshes) m.dispose();
    for (const mat of this.materials) mat.dispose(false, true);
  }
}

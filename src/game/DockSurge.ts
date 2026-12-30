import {
  Mesh, MeshBuilder, ShaderMaterial, Vector2, Vector4, VertexBuffer, type Scene,
} from '@babylonjs/core';
import { ARENA_CONFIG } from '../config/arena';
import { seeded } from '../config/levels';
import type { AudioManager } from './AudioManager';
import type { Player } from './Player';

const START_X = 25.8;
const DOCK_EDGE = 16.9;
const SPEED = 14.8;
const HALF_WIDTH = 14.2;
const BEND = 0.015;
const LAUNCHES = [0.42, 1.94] as const;
const IMPACT_AGE = (START_X - DOCK_EDGE) / SPEED;
export const DOCK_SURGE_ATTACK_END = LAUNCHES[1] + (START_X + ARENA_CONFIG.radius + 1) / SPEED;
const DRAIN_END = DOCK_SURGE_ATTACK_END + 2.5;

const WATER_VERTEX = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection;
varying vec3 vPosition;
varying vec2 vUV;
void main() {
  vPosition = position;
  vUV = uv;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}`;

const WATER_NOISE = `
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
             mix(hash(i+vec2(0,1)), hash(i+1.0), f.x), f.y);
}`;

const CREST_FRAGMENT = `
precision highp float;
varying vec3 vPosition;
varying vec2 vUV;
uniform float time;
uniform float opacity;
${WATER_NOISE}
void main() {
  float across = vUV.x;
  float profile = vUV.y;
  vec2 flow = vec2(vPosition.z * 1.15, profile * 12.0 - time * 5.0);
  float rough = noise(flow) * .67 + noise(flow * 3.8) * .33;
  float ribs = noise(vec2(vPosition.z * 2.8 + rough, profile * 4.0 - time * 2.5));
  float lip = exp(-pow((profile - .73 + (rough - .5) * .24) * 6.2, 2.0));
  float foam = smoothstep(.42, .84, lip * .70 + rough * .53);
  foam = max(foam, smoothstep(.64, .89, ribs + lip * .15) * .62);
  vec3 water = mix(vec3(.035,.12,.19), vec3(.26,.55,.65), rough + lip * .1);
  vec3 color = mix(water, vec3(.82,.95,.98), foam);
  float ends = smoothstep(0.0, .13, min(across, 1.0-across));
  float skirt = smoothstep(0.0, .34, min(profile, 1.0-profile) * 2.0);
  gl_FragColor = vec4(color, opacity * ends * skirt * mix(.82, 1.0, foam));
}`;

const RUNOFF_FRAGMENT = `
precision highp float;
varying vec3 vPosition;
uniform float time;
uniform vec4 fronts;
uniform float drain;
${WATER_NOISE}
vec2 wash(vec2 p, float front, float center, float direction, float wobble) {
  float side = p.y - center;
  float depth = front - direction * p.x - ${BEND} * side * side - sin(side * .38 + time * 3.2 + wobble) * .48;
  float span = 1.0 - smoothstep(${HALF_WIDTH - 3}, ${HALF_WIDTH + 1.0}, abs(side));
  float cover = smoothstep(-.3, .65, depth) * span;
  float foam = exp(-max(0.0, depth) * .64) * cover;
  return vec2(cover * mix(.40, 1.0, exp(-max(0.0, depth) * .085)), foam);
}
void main() {
  vec2 p = vPosition.xz;
  vec2 left = wash(p, fronts.x, fronts.y, 1.0, 0.0);
  vec2 right = wash(p, fronts.z, fronts.w, -1.0, 1.3);
  float small = noise(p * 2.6 + vec2(time * .82, -time * .94));
  float large = noise(p * .41 + vec2(-time * .45, time * .24));
  float threads = 1.0 - smoothstep(.025,.135, abs(small * .52 + large - .72));
  float crossFoam = min(left.y, right.y) * .6;
  float foam = clamp((max(left.y, right.y) + crossFoam) * (.52 + threads * .64)
                    + threads * large * .39, 0.0, 1.0);
  float edges = 1.0 - smoothstep(15.05, 16.1, length(p));
  vec3 color = mix(vec3(.095,.28,.37), vec3(.72,.91,.94), foam);
  float coverage = clamp(left.x + right.x, 0.0, 1.0);
  float recession = smoothstep(.02, .38, drain - large * .42 + small * .12);
  gl_FragColor = vec4(color, edges * drain * recession * coverage * (.42 + foam * .49));
}`;

const SPRAY_VERTEX = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec4 color;
uniform mat4 worldViewProjection;
varying vec2 vUV;
varying vec4 vColor;
void main() {
  vUV = uv;
  vColor = color;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}`;

const SPRAY_FRAGMENT = `
precision highp float;
varying vec2 vUV;
varying vec4 vColor;
void main() {
  vec2 p = abs(vUV * 2.0 - 1.0);
  float drop = 1.0 - smoothstep(.24, .98, dot(p, p));
  gl_FragColor = vec4(vColor.rgb, vColor.a * drop);
}`;

interface Drop {
  launch: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
}

interface Breaker {
  direction: number;
  center: number;
  foamPhase: number;
  launch: number;
  mesh: Mesh;
  material: ShaderMaterial;
  vertices: Float32Array;
  drops: Drop[];
  contacted: boolean;
  crashed: boolean;
}

const CREST_ROWS = 10;
const CREST_COLUMNS = 64;
const DROPS_PER_WAVE = 210;

function stripIndices(columns: number, rows: number): number[] {
  const indices: number[] = [];
  for (let col = 0; col < columns; col++) {
    for (let row = 0; row < rows; row++) {
      const a = col * (rows + 1) + row;
      const b = a + rows + 1;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return indices;
}

function waterMaterial(scene: Scene, name: string, fragmentSource: string, uniforms: string[]) {
  const material = new ShaderMaterial(name, scene, { vertexSource: WATER_VERTEX, fragmentSource }, {
    attributes: ['position', 'uv'],
    uniforms: ['worldViewProjection', ...uniforms],
    needAlphaBlending: true,
  });
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  return material;
}

function frontAt(time: number, wave: Breaker, side = 0) {
  return -START_X + (time - wave.launch) * SPEED
    - side * side * BEND - Math.sin(side * .38 + time * 3.2 + wave.foamPhase) * .48;
}

function crestHeight(age: number) {
  if (age < IMPACT_AGE) {
    // The breaker rises out of the sea and pitches forward as it crosses the quay.
    return Math.max(.12, -.55 + 21.5 * age - 23 * age * age);
  }
  return 1.12 + 2.95 * Math.exp(-(age - IMPACT_AGE) * 1.85);
}

export class DockSurge {
  private readonly waves: Breaker[];
  private readonly runoff: Mesh;
  private readonly runoffMaterial: ShaderMaterial;
  private readonly runoffFronts = new Vector4();
  private readonly spray: Mesh;
  private readonly sprayMaterial: ShaderMaterial;
  private readonly dropPositions = new Float32Array(LAUNCHES.length * DROPS_PER_WAVE * 12);
  private readonly dropColors = new Float32Array(LAUNCHES.length * DROPS_PER_WAVE * 16);
  private time = 0;
  private previousPlayer: Vector2 | null = null;
  private active = false;

  constructor(scene: Scene, private readonly audio: AudioManager) {
    this.runoff = MeshBuilder.CreateGround('dockRunoff', { width: 32.3, height: 32.3 }, scene);
    // The shader uses the mesh's local XZ as arena coordinates.
    this.runoff.position.y = .035;
    this.runoffMaterial = waterMaterial(scene, 'dockRunoff', RUNOFF_FRAGMENT, ['time', 'fronts', 'drain']);
    this.runoff.material = this.runoffMaterial;
    this.runoff.alphaIndex = 0;

    this.waves = LAUNCHES.map((launch, i) => {
      const mesh = new Mesh('dockBreaker', scene);
      const material = waterMaterial(scene, `dockBreaker${i}`, CREST_FRAGMENT, ['time', 'opacity']);
      const vertices = new Float32Array((CREST_COLUMNS + 1) * (CREST_ROWS + 1) * 3);
      const uv = [];
      for (let col = 0; col <= CREST_COLUMNS; col++) {
        for (let row = 0; row <= CREST_ROWS; row++) uv.push(col / CREST_COLUMNS, row / CREST_ROWS);
      }
      mesh.setVerticesData(VertexBuffer.PositionKind, vertices, true);
      mesh.setVerticesData(VertexBuffer.UVKind, uv);
      mesh.setIndices(stripIndices(CREST_COLUMNS, CREST_ROWS));
      mesh.material = material;
      mesh.alwaysSelectAsActiveMesh = true;
      mesh.alphaIndex = 1;
      return {
        direction: i === 0 ? 1 : -1,
        center: i === 0 ? 3.8 : -2.6,
        foamPhase: i * 1.3,
        launch, mesh, material, vertices, drops: [], contacted: false, crashed: false,
      };
    });

    this.spray = new Mesh('dockSeaSpray', scene);
    this.sprayMaterial = new ShaderMaterial('dockSeaSpray', scene, { vertexSource: SPRAY_VERTEX, fragmentSource: SPRAY_FRAGMENT }, {
      attributes: ['position', 'uv', 'color'],
      uniforms: ['worldViewProjection'],
      needAlphaBlending: true,
    });
    this.sprayMaterial.backFaceCulling = false;
    this.sprayMaterial.disableDepthWrite = true;
    this.spray.material = this.sprayMaterial;
    this.spray.alwaysSelectAsActiveMesh = true;
    this.spray.alphaIndex = 2;
    const uv = [];
    const indices = [];
    for (let i = 0; i < LAUNCHES.length * DROPS_PER_WAVE; i++) {
      const a = i * 4;
      uv.push(0, 0, 1, 0, 0, 1, 1, 1);
      indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
    this.spray.setVerticesData(VertexBuffer.PositionKind, this.dropPositions, true);
    this.spray.setVerticesData(VertexBuffer.ColorKind, this.dropColors, true);
    this.spray.setVerticesData(VertexBuffer.UVKind, uv);
    this.spray.setIndices(indices);
    this.clear();
  }

  start(): void {
    this.time = 0;
    this.active = true;
    this.previousPlayer = null;
    for (const [i, wave] of this.waves.entries()) {
      wave.contacted = wave.crashed = false;
      const random = seeded(7419 + i * 337);
      wave.drops = Array.from({ length: DROPS_PER_WAVE }, (_, index) => {
        // Most droplets come from the impact, with a second layer shedding from the running crest.
        const impact = index < 125;
        const age = IMPACT_AGE + random() * (impact ? .35 : 2);
        const launch = wave.launch + age;
        const side = (random() * 2 - 1) * HALF_WIDTH * .96;
        return {
          launch,
          x: wave.direction * (frontAt(launch, wave, side) - .55),
          y: (impact ? .2 : .35) + random() * crestHeight(age) * .65,
          z: wave.center + side,
          vx: wave.direction * (3 + random() * 8),
          vy: 1.8 + random() * (impact ? 8.0 : 4.8),
          vz: (random() - .5) * 7.6,
          size: .05 + random() * (impact ? .19 : .12),
        };
      });
    }
  }

  update(dt: number, player: Player, addShake: (v: number) => void): void {
    if (!this.active) return;
    const previousTime = this.time;
    this.time += dt;
    if (this.time >= DRAIN_END) {
      this.clear();
      return;
    }

    for (const wave of this.waves) {
      const age = this.time - wave.launch;
      if (age < 0) continue;
      this.updateCrest(wave, age);
      if (age >= IMPACT_AGE && !wave.crashed) {
        wave.crashed = true;
        this.audio.playSeaBreak(wave.direction);
        addShake(.39);
      }
      if (!wave.contacted && age >= IMPACT_AGE) {
        const side = player.pos.z - wave.center;
        const beforeX = this.previousPlayer?.x ?? player.pos.x;
        const beforeZ = this.previousPlayer?.y ?? player.pos.z;
        const gapBefore = wave.direction * beforeX - frontAt(previousTime, wave, beforeZ - wave.center);
        const gap = wave.direction * player.pos.x - frontAt(this.time, wave, side);
        const hitWidth = .72;
        if (Math.abs(side) < HALF_WIDTH - 1.35 && Math.min(gap, gapBefore) <= hitWidth
          && Math.max(gap, gapBefore) >= -hitWidth) {
          wave.contacted = true;
          player.takeDamage(18, player.pos.x - wave.direction * 3, player.pos.z, addShake, false, 1.65);
        }
      }
    }
    this.previousPlayer ??= new Vector2();
    this.previousPlayer.set(player.pos.x, player.pos.z);

    const [left, right] = this.waves;
    const flowFront = (wave: Breaker) => this.time < wave.launch + IMPACT_AGE
      ? -60 : -START_X + (this.time - wave.launch) * SPEED;
    this.runoffFronts.set(flowFront(left), left.center, flowFront(right), right.center);
    this.runoffMaterial.setVector4('fronts', this.runoffFronts);
    this.runoffMaterial.setFloat('time', this.time);
    this.runoffMaterial.setFloat('drain', Math.min(1, (DRAIN_END - this.time) / 2.1));
    this.runoff.setEnabled(left.crashed);
    this.updateSpray();
  }

  private updateCrest(wave: Breaker, age: number): void {
    // Both breakers are retired a little past the far edge of the playable circle.
    const endFade = Math.max(0, Math.min(1, ((START_X + ARENA_CONFIG.radius + 4) / SPEED - age) / .36));
    wave.mesh.setEnabled(endFade > 0);
    if (endFade <= 0) return;
    const height = crestHeight(age);
    const bank = Math.min(1, Math.max(0, (age - IMPACT_AGE + .12) / .24));
    let index = 0;
    for (let col = 0; col <= CREST_COLUMNS; col++) {
      const u = col / CREST_COLUMNS;
      const side = (2 * u - 1) * HALF_WIDTH;
      const tip = Math.pow(Math.sin(u * Math.PI), .38);
      const chop = .86 + .10 * Math.sin(side * 1.48 - age * 10) + .09 * Math.cos(side * .75 + age * 5);
      const front = frontAt(this.time, wave, side);
      for (let row = 0; row <= CREST_ROWS; row++) {
        const profile = row / CREST_ROWS;
        const lift = profile <= .72
          ? Math.sin(profile / .72 * Math.PI / 2)
          : Math.cos((profile - .72) / .28 * Math.PI / 2);
        const reach = profile <= .72
          ? -5.2 * (1 - profile / .72) ** 2
          : -(profile - .72) * (2.1 + Math.sin(side * 2.7 + age * 10) * 1.4);
        wave.vertices[index++] = wave.direction * (front + reach);
        wave.vertices[index++] = -.53 + bank * .6 + height * tip * chop * lift;
        wave.vertices[index++] = wave.center + side;
      }
    }
    wave.mesh.updateVerticesData(VertexBuffer.PositionKind, wave.vertices);
    wave.material.setFloat('time', this.time);
    wave.material.setFloat('opacity', Math.min(1, age * 8) * endFade);
  }

  private updateSpray(): void {
    let index = 0;
    let visible = false;
    for (const wave of this.waves) {
      for (const drop of wave.drops) {
        const t = this.time - drop.launch;
        const y = drop.y + drop.vy * t - 10.5 * t * t;
        const alive = t >= 0 && y > .045;
        const alpha = alive ? Math.min(.95, t * 9, y * 1.5) : 0;
        const x = drop.x + drop.vx * t;
        const z = drop.z + drop.vz * t;
        visible ||= alive;
        for (let corner = 0; corner < 4; corner++, index++) {
          const dx = (corner % 2 ? 1 : -1) * drop.size;
          const dy = (corner >= 2 ? 1 : -1) * drop.size * 1.6;
          const pos = index * 3;
          this.dropPositions[pos] = x + dx + dy * wave.direction * .48;
          this.dropPositions[pos + 1] = y + dy;
          this.dropPositions[pos + 2] = z;
          const color = index * 4;
          this.dropColors[color] = .7;
          this.dropColors[color + 1] = .9;
          this.dropColors[color + 2] = .98;
          this.dropColors[color + 3] = alpha;
        }
      }
    }
    this.spray.setEnabled(visible);
    if (!visible) return;
    this.spray.updateVerticesData(VertexBuffer.PositionKind, this.dropPositions);
    this.spray.updateVerticesData(VertexBuffer.ColorKind, this.dropColors);
  }

  isActive(): boolean {
    return this.active;
  }

  clear(): void {
    this.active = false;
    this.runoff.setEnabled(false);
    this.spray.setEnabled(false);
    for (const wave of this.waves) wave.mesh.setEnabled(false);
  }

  dispose(): void {
    this.runoff.dispose();
    this.runoffMaterial.dispose();
    this.spray.dispose();
    this.sprayMaterial.dispose();
    for (const wave of this.waves) {
      wave.mesh.dispose();
      wave.material.dispose();
    }
  }
}

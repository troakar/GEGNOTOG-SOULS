import {
  Effect,
  Color3,
  Engine,
  FreeCamera,
  Material,
  MaterialPluginBase,
  PostProcess,
  StandardMaterial,
  Texture,
  UniformBuffer,
} from '@babylonjs/core';
import { RETRO_DEFAULTS, type RetroSettings } from '../config/retro';

const STORAGE_RETRO_KEY = 'gognitog_retro_settings_v2';

Effect.ShadersStore['ps1RetroFragmentShader'] = `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform vec2 uScreenSize;
uniform float uColorLevels;
uniform float uDitherStrength;
uniform float uChroma;
uniform vec3 grade;
uniform float quality;
vec3 bright(vec2 d) {
  vec3 c=texture2D(textureSampler,vUV+d/uScreenSize).rgb;
  return max(c-.68,0.);
}

float bayer4x4(vec2 pos) {
  int x = int(mod(pos.x, 4.0));
  int y = int(mod(pos.y, 4.0));
  int idx = y * 4 + x;
  if (idx == 0) return 0.0 / 16.0;
  if (idx == 1) return 8.0 / 16.0;
  if (idx == 2) return 2.0 / 16.0;
  if (idx == 3) return 10.0 / 16.0;
  if (idx == 4) return 12.0 / 16.0;
  if (idx == 5) return 4.0 / 16.0;
  if (idx == 6) return 14.0 / 16.0;
  if (idx == 7) return 6.0 / 16.0;
  if (idx == 8) return 3.0 / 16.0;
  if (idx == 9) return 11.0 / 16.0;
  if (idx == 10) return 1.0 / 16.0;
  if (idx == 11) return 9.0 / 16.0;
  if (idx == 12) return 15.0 / 16.0;
  if (idx == 13) return 7.0 / 16.0;
  if (idx == 14) return 13.0 / 16.0;
  return 5.0 / 16.0;
}

void main(void) {
  vec4 color = texture2D(textureSampler, vUV);
  if (uChroma > 0.0008) {
    vec2 p = vUV - 0.5;
    float d = length(p);
    vec2 dir = d > 0.0001 ? p / d : vec2(0.0);
    vec2 off = dir * uChroma * (0.42 + d * 1.35);
    color.r = texture2D(textureSampler, clamp(vUV + off, 0.001, 0.999)).r;
    color.b = texture2D(textureSampler, clamp(vUV - off, 0.001, 0.999)).b;
  }
  if(quality>0.){
    vec3 bloom=bright(vec2(2.,2.))+bright(vec2(-2.,2.))+bright(vec2(2.,-2.))+bright(vec2(-2.,-2.));
    vec3 hdr=color.rgb*grade*1.22+bloom*.125;
    vec2 p=vUV-.5;
    color.rgb=hdr/(1.+hdr*.22)*(1.-.36*dot(p,p));
  }
  if(uColorLevels<1.){gl_FragColor=color;return;}
  // Gentle highlight roll-off so bright skin tones & masks stay crisp and readable
  float luma = dot(color.rgb, vec3(0.299, 0.587, 0.114));
  float highlightSoft = 1.0 - smoothstep(0.62, 1.0, luma) * 0.12;
  vec3 balanced = color.rgb * highlightSoft;
  // Reduce dithering noise on bright faces while keeping retro dithering in dark areas
  float ditherMask = 1.0 - smoothstep(0.58, 0.92, luma) * 0.65;
  float threshold = bayer4x4(floor(vUV * uScreenSize)) - 0.5;
  vec3 dithered = clamp(balanced + threshold * uDitherStrength * ditherMask, 0.0, 1.0);
  vec3 quantized = floor(dithered * uColorLevels + 0.5) / uColorLevels;
  gl_FragColor = vec4(quantized, color.a);
}
`;

/**
 * Lightweight GPU-only PS1 vertex snapping plugin attached to arena geometry materials.
 */
class PS1VertexJitterPlugin extends MaterialPluginBase {
  enabled = true;

  constructor(material: Material) {
    super(material, 'PS1VertexJitter', 200, { PS1_JITTER: false });
    this._enable(true);
  }

  override getClassName(): string {
    return 'PS1VertexJitterPlugin';
  }

  override prepareDefines(defines: Record<string, boolean>): void {
    defines['PS1_JITTER'] = true;
  }

  override getUniforms(): {
    ubo: Array<{ name: string; size: number; type: string }>;
    vertex: string;
  } {
    return {
      ubo: [
        { name: 'uPs1JitterEnabled', size: 1, type: 'float' },
        { name: 'uPs1JitterGrid', size: 2, type: 'vec2' },
      ],
      vertex: `
        #ifdef PS1_JITTER
          uniform float uPs1JitterEnabled;
          uniform vec2 uPs1JitterGrid;
        #endif
      `,
    };
  }

  override bindForSubMesh(uniformBuffer: UniformBuffer): void {
    uniformBuffer.updateFloat('uPs1JitterEnabled', this.enabled ? 1.0 : 0.0);
    uniformBuffer.updateFloat2(
      'uPs1JitterGrid',
      RETRO_DEFAULTS.jitterGridX,
      RETRO_DEFAULTS.jitterGridY,
    );
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType === 'vertex') {
      return {
        CUSTOM_VERTEX_MAIN_END: `
          #ifdef PS1_JITTER
            if (uPs1JitterEnabled > 0.5 && gl_Position.w > 0.001) {
              vec2 snapped = floor(gl_Position.xy / gl_Position.w * uPs1JitterGrid + 0.5) / uPs1JitterGrid;
              gl_Position.xy = snapped * gl_Position.w;
            }
          #endif
        `,
      };
    }
    return null;
  }
}

function loadRetroSettings(): RetroSettings {
  try {
    const raw = localStorage.getItem(STORAGE_RETRO_KEY);
    if (!raw) {
      return {
        enabled: RETRO_DEFAULTS.enabled,
        vertexJitter: RETRO_DEFAULTS.vertexJitter,
        adaptiveResolution: RETRO_DEFAULTS.adaptiveResolution,
      };
    }
    const parsed = JSON.parse(raw) as Partial<RetroSettings>;
    return {
      enabled: parsed.enabled ?? RETRO_DEFAULTS.enabled,
      vertexJitter: parsed.vertexJitter ?? RETRO_DEFAULTS.vertexJitter,
      adaptiveResolution: parsed.adaptiveResolution ?? RETRO_DEFAULTS.adaptiveResolution,
    };
  } catch {
    return {
      enabled: RETRO_DEFAULTS.enabled,
      vertexJitter: RETRO_DEFAULTS.vertexJitter,
      adaptiveResolution: RETRO_DEFAULTS.adaptiveResolution,
    };
  }
}

/**
 * Lightweight PS1 retro rendering controller:
 * - Low-resolution rendering with nearest-neighbor CSS upscaling on the canvas
 *   (DOM HUD & mobile controls remain crisp at native resolution)
 * - Single-pass 4x4 Bayer dithering + RGB color quantization PostProcess
 * - Optional GPU vertex jitter plugin on arena geometry
 * - Adaptive resolution step-down when FPS drops on weak mobile devices
 */
export class PS1Renderer {
  private readonly engine: Engine;
  private readonly camera: FreeCamera;
  private readonly canvas: HTMLCanvasElement;
  private readonly jitterPlugins: PS1VertexJitterPlugin[] = [];
  private postProcess: PostProcess | null = null;

  private settings: RetroSettings;
  private grade = Color3.White();
  private quality = 1;
  private chroma = 0;
  onSlow?: () => void;

  /** Trigger radial chromatic aberration pulse on heavy attacks, beams, slams & parries! */
  addChroma(amount: number): void {
    this.chroma = Math.min(0.055, Math.max(this.chroma, amount));
  }

  setAtmosphere(grade: string, quality: number) {
    this.grade=Color3.FromHexString(grade);
    this.quality=quality;
    this.lowFpsCount=0;
    this.apply();
  }
  private effectiveHeight: number = RETRO_DEFAULTS.targetHeight;
  private adaptiveOffScaleBoost = 0;

  private sampleTimer = 0;
  private lowFpsCount = 0;
  private highFpsCount = 0;

  constructor(
    engine: Engine,
    camera: FreeCamera,
    canvas: HTMLCanvasElement,
    retroMaterials: StandardMaterial[],
  ) {
    this.engine = engine;
    this.camera = camera;
    this.canvas = canvas;
    this.settings = loadRetroSettings();

    for (const mat of retroMaterials) {
      this.jitterPlugins.push(new PS1VertexJitterPlugin(mat));
    }

    this.apply();
  }

  getSettings(): RetroSettings {
    return { ...this.settings };
  }

  setSettings(patch: Partial<RetroSettings>): void {
    this.settings = { ...this.settings, ...patch };
    try {
      localStorage.setItem(STORAGE_RETRO_KEY, JSON.stringify(this.settings));
    } catch {
      // ignore storage errors
    }
    this.effectiveHeight = RETRO_DEFAULTS.targetHeight;
    this.adaptiveOffScaleBoost = 0;
    this.lowFpsCount = 0;
    this.highFpsCount = 0;
    this.apply();
  }

  onResize(): void {
    this.applyScaling();
  }

  private apply(): void {
    this.canvas.classList.toggle('ps1-pixelated', this.settings.enabled);
    this.applyScaling();

    for (const p of this.jitterPlugins) {
      p.enabled = this.settings.enabled && this.settings.vertexJitter;
    }

    if (!this.postProcess) {
      this.postProcess = new PostProcess(
        'ps1Retro',
        'ps1Retro',
        ['grade', 'quality', 'uScreenSize', 'uColorLevels', 'uDitherStrength', 'uChroma'],
        null,
        1.0,
        this.camera,
        Texture.BILINEAR_SAMPLINGMODE,
        this.engine,
      );
      this.postProcess.onApply = (effect) => {
        effect.setFloat2(
          'uScreenSize',
          Math.max(1, this.engine.getRenderWidth()),
          Math.max(1, this.engine.getRenderHeight()),
        );
        effect.setColor3('grade', this.grade);
        effect.setFloat('quality', this.quality);
        effect.setFloat('uColorLevels', this.settings.enabled ? RETRO_DEFAULTS.colorLevels : 0);
        effect.setFloat('uDitherStrength', RETRO_DEFAULTS.ditherStrength);
        effect.setFloat('uChroma', this.chroma);
      };
    }
  }

  private applyScaling(): void {
    const viewH = Math.max(240, window.innerHeight || 720);
    if (this.settings.enabled) {
      const target = Math.max(RETRO_DEFAULTS.minHeight, this.effectiveHeight);
      const scale = Math.max(1.0, Math.min(4.5, viewH / target));
      this.engine.setHardwareScalingLevel(scale);
    } else {
      const baseScale = 1 / Math.min(window.devicePixelRatio || 1, 2);
      this.engine.setHardwareScalingLevel(baseScale + this.adaptiveOffScaleBoost);
    }
    this.engine.resize();
  }

  update(dt: number): void {
    if (this.chroma > 0.0005) {
      this.chroma *= Math.exp(-8.5 * dt);
      if (this.chroma < 0.0005) this.chroma = 0;
    }
    if (!this.settings.adaptiveResolution) return;
    this.sampleTimer += dt;
    if (this.sampleTimer < 1.5) return;
    this.sampleTimer = 0;

    const fps = this.engine.getFps();
    if (fps < 44) {
      this.lowFpsCount += 1;
      this.highFpsCount = 0;
      if (this.lowFpsCount >= 2) {
        this.lowFpsCount = 0;
        if(this.quality>0) this.onSlow?.();
        else if (this.settings.enabled && this.effectiveHeight > RETRO_DEFAULTS.minHeight) {
          this.effectiveHeight = Math.max(RETRO_DEFAULTS.minHeight, this.effectiveHeight - 40);
          this.applyScaling();
        } else if (!this.settings.enabled && this.adaptiveOffScaleBoost < 0.75) {
          this.adaptiveOffScaleBoost = Math.min(0.75, this.adaptiveOffScaleBoost + 0.25);
          this.applyScaling();
        }
      }
    } else if (fps >= 57) {
      this.highFpsCount += 1;
      this.lowFpsCount = 0;
      if (this.highFpsCount >= 3) {
        this.highFpsCount = 0;
        if (this.settings.enabled && this.effectiveHeight < RETRO_DEFAULTS.targetHeight) {
          this.effectiveHeight = Math.min(RETRO_DEFAULTS.targetHeight, this.effectiveHeight + 40);
          this.applyScaling();
        } else if (!this.settings.enabled && this.adaptiveOffScaleBoost > 0) {
          this.adaptiveOffScaleBoost = Math.max(0, this.adaptiveOffScaleBoost - 0.25);
          this.applyScaling();
        }
      }
    } else {
      this.lowFpsCount = 0;
      this.highFpsCount = 0;
    }
  }
}

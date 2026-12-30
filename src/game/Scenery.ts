import {
  Color3, Color4, DynamicTexture, Engine, Material, Mesh, MeshBuilder, ParticleSystem,
  Scene, ShaderMaterial, ShadowGenerator, StandardMaterial, Texture, Vector3,
  type DirectionalLight, type AbstractMesh,
} from '@babylonjs/core';
import { assetPath } from '../config/assets';
import { seeded, type LevelConfig } from '../config/levels';
import { BillboardSprite } from './BillboardSprite';
import { selectCell } from './FighterAtlas';
import { profileForProp } from './SpriteAnimator';

const hex = Color3.FromHexString;
type Paint = CanvasRenderingContext2D;

function paint(scene: Scene, size: number, draw: (c: Paint) => void) {
  const tex = new DynamicTexture('scenery',size,scene,false,Texture.BILINEAR_SAMPLINGMODE);
  draw(tex.getContext() as Paint);
  tex.hasAlpha = true;
  tex.update();
  return tex;
}

function surface(scene: Scene, level: LevelConfig, wall: boolean) {
  const rand = seeded(level.sides + Number(wall));
  const tex = paint(scene,128,c=>{
    c.fillStyle = '#aaa'; c.fillRect(0,0,128,128);
    const step = wall ? 32 : ({parquet:16, concrete:64, ice:64, sand:128, marble:32, stone:32, club:32, dock:64})[level.pattern];
    for(let y=0;y<128;y+=step) {
      const w = wall || step===16 ? 64 : step;
      for(let x=-(y/step%2)*w/2;x<128;x+=w) {
        const v=199+Math.floor(rand()*45);
        c.fillStyle='rgb('+[v,v,v]+')'; c.fillRect(x,y,w-1.6,step-1.6);
        c.fillStyle='#ffffff50'; c.fillRect(x,y,w-1,1);
      }
    }
    for(let i=0;i<1900;i++){
      c.fillStyle=rand()<.5?'#00000012':'#ffffff21';
      c.fillRect(rand()*128,rand()*128,level.pattern==='parquet'||level.pattern==='sand'?7:2,1);
    }
    if(wall){
      const g=c.createLinearGradient(0,0,0,128);
      g.addColorStop(0,'#0000');g.addColorStop(1,'#130d20af');
      c.fillStyle=g;c.fillRect(0,0,128,128);
    }
  });
  tex.hasAlpha=false;
  tex.wrapU=tex.wrapV=Texture.WRAP_ADDRESSMODE;
  tex.updateSamplingMode(Texture.NEAREST_SAMPLINGMODE);
  tex.uScale=wall?2:5;tex.vScale=wall?1:5;
  return tex;
}

export class Scenery {
  private meshes: AbstractMesh[]=[];
  private props: BillboardSprite[]=[];
  private materials: (StandardMaterial|ShaderMaterial)[]=[];
  private particles?: ParticleSystem;
  private shadow?: ShadowGenerator;
  private water?: ShaderMaterial;
  private flicker?: StandardMaterial;
  private sun?: Mesh;
  private time=0;
  private clubBeams: { beam: Mesh; pool: Mesh; x: number; phase: number; }[]=[];
  private clubGlow: StandardMaterial[]=[];
  private clubBall?: BillboardSprite;
  private dockSea?: Texture;
  private dockFog: Mesh[]=[];
  private onegaSea?: Texture;
  private onegaTurbine?: Mesh;
  private onegaBoat?: Mesh;

  constructor(scene:Scene, level:LevelConfig, seed:number, quality:number, key:DirectionalLight,
    floor:StandardMaterial, wall:StandardMaterial, trim:StandardMaterial) {
    const rand=seeded(seed);
    const lit=quality>0, ultra=quality===2;
    const onega = level.id === 'onega_solar';
    const liClub = level.id === 'li_punk_club';
    const museum=level.pattern==='stone', park=level.pattern==='ice', desert=level.pattern==='sand', club=level.pattern==='club', dock=level.pattern==='dock';
    const glow=hex(level.glow);
    key.direction.set(desert?-.98:onega?-.32:-.45,desert?-.34:onega?-.78:-1,.38);
    key.intensity=(desert?1.24:onega?1.12:.78)+rand()*.1;
    const clubTexture=(name:string, uScale=1, vScale=1)=>{
      const tex=new Texture(assetPath('assets/club/'+name+'.webp'),scene);
      tex.uScale=uScale;tex.vScale=vScale;
      tex.wrapU=tex.wrapV=Texture.WRAP_ADDRESSMODE;
      return tex;
    };
    const dockTexture=(name:string, uScale=1, vScale=1)=>{
      const tex=new Texture(assetPath('assets/dock/'+name+'.webp'),scene);
      tex.uScale=uScale;tex.vScale=vScale;tex.wrapU=tex.wrapV=Texture.WRAP_ADDRESSMODE;return tex;
    };
    floor.emissiveTexture=null;
    floor.emissiveColor.set(0,0,0);
    let onegaFloorTex: DynamicTexture | null = null;
    if (onega) {
      const onegaFloor = paint(scene, 256, (c) => {
        c.fillStyle = '#7c7579';
        c.fillRect(0, 0, 256, 256);
        for (let y = 0; y < 256; y += 64) {
          for (let x = 0; x < 256; x += 64) {
            const v = 150 + Math.floor(rand() * 30);
            c.fillStyle = `rgb(${v + 4},${v - 1},${v + 3})`;
            c.fillRect(x + 3, y + 3, 58, 58);
            c.fillStyle = 'rgba(255,250,242,0.18)';
            c.fillRect(x + 3, y + 3, 58, 3);
            c.fillStyle = 'rgba(78,118,68,0.42)';
            if (rand() > 0.35) c.fillRect(x + 6 + rand() * 40, y + 1, 8 + rand() * 14, 3);
          }
        }
        // Muted pink embankment guide stripe accent
        c.fillStyle = 'rgba(224, 104, 156, 0.22)';
        c.fillRect(0, 124, 256, 8);
        for (let i = 0; i < 1600; i++) {
          c.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,248,240,0.10)';
          c.fillRect(rand() * 256, rand() * 256, 2, 2);
        }
      });
      onegaFloor.hasAlpha = false;
      onegaFloor.wrapU = onegaFloor.wrapV = Texture.WRAP_ADDRESSMODE;
      onegaFloor.uScale = 5;
      onegaFloor.vScale = 5;
      onegaFloorTex = onegaFloor;
      floor.diffuseTexture = onegaFloor;
      wall.diffuseTexture = surface(scene, level, true);
      floor.specularColor = Color3.Black();
      floor.specularPower = 12;
      key.intensity = 0.92;
    } else if (liClub) {
      const liFloor = paint(scene, 256, (c) => {
        c.fillStyle = '#24182a';
        c.fillRect(0, 0, 256, 256);
        for (let y = 0; y < 256; y += 32) {
          const shift = ((y / 32) % 2) * 64;
          for (let x = -shift; x < 256; x += 128) {
            const r = 56 + Math.floor(rand() * 26);
            const g = 34 + Math.floor(rand() * 16);
            const b = 58 + Math.floor(rand() * 30);
            c.fillStyle = `rgb(${r},${g},${b})`;
            c.fillRect(x + 1, y + 1, 126, 30);
            c.fillStyle = 'rgba(255,255,255,0.07)';
            c.fillRect(x + 1, y + 1, 126, 2);
            c.fillStyle = rand() > 0.5 ? 'rgba(255,58,155,0.07)' : 'rgba(54,185,255,0.07)';
            c.fillRect(x + 4, y + 8, 120, 12);
          }
        }
        for (let i = 0; i < 1800; i++) {
          c.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.16)' : 'rgba(255,210,255,0.06)';
          c.fillRect(rand() * 256, rand() * 256, 8, 1);
        }
      });
      liFloor.hasAlpha = false;
      liFloor.wrapU = liFloor.wrapV = Texture.WRAP_ADDRESSMODE;
      liFloor.uScale = 4;
      liFloor.vScale = 4;
      floor.diffuseTexture = liFloor;
      floor.emissiveTexture = liFloor;
      floor.emissiveColor.set(0.18, 0.11, 0.24);
      wall.diffuseTexture = surface(scene, level, true);
      floor.specularColor = hex('#9c7fb0').scale(0.55);
      floor.specularPower = 52;
      key.intensity = 0.92;
    } else {
      floor.diffuseTexture=club?clubTexture('dancefloor',5,5):dock?dockTexture('wet_concrete',4,4):surface(scene,level,false);
      wall.diffuseTexture=club?clubTexture('velvet',2,1):dock?dockTexture('retaining_wall',2,1):surface(scene,level,true);
      floor.specularColor=Color3.White().scale(club?.43:dock?.52:park?.36:museum?.18:.04);
      floor.specularPower=club?64:dock?70:park?16:40;
      if(club) {
        floor.emissiveTexture=floor.diffuseTexture;
        floor.emissiveColor.set(.36,.26,.41);
        key.intensity=.93;
      } else if(dock){
        key.direction.set(-.35,-.65,.45);key.intensity=.62;
        floor.emissiveTexture=floor.diffuseTexture;floor.emissiveColor.set(.06,.08,.10);
      }
    }

    const material=(color:Color3,emission=false)=>{
      const m=new StandardMaterial('decor',scene);
      m.specularColor=Color3.Black();m.diffuseColor=color;
      if(emission){m.disableLighting=true;m.diffuseColor=Color3.Black();m.emissiveColor=color;}
      this.materials.push(m);return m;
    };
    const position=<T extends AbstractMesh>(m:T,x:number,y:number,z:number)=>{
      m.position.set(x,y,z);m.isPickable=false;this.meshes.push(m);return m;
    };
    const box=(x:number,y:number,z:number,w:number,h:number,d:number,mat=wall)=>{
      const m=MeshBuilder.CreateBox('architecture',{width:w,height:h,depth:d},scene);
      m.material=mat;return position(m,x,y,z);
    };
    const wallStep = (Math.PI * 2) / level.sides;
    const placed: Array<[number, number]> = [];
    let lastDesk: { px: number; pz: number; size: number; yaw: number } | null = null;
    const WALL_ALIGNED = new Set([
      'wallpaper', 'radiator', 'desk', 'couch', 'rack', 'counter', 'relief',
      'banner', 'eye_banner', 'bench', 'cursed_tv', 'gognitog_icon', 'lights',
      'linux', 'atm', 'terminal', 'case', 'throne', 'arch',
    ]);
    const getWallEdge = (x: number, z: number) => {
      const ang = Math.atan2(x, z);
      const nearestEdge = Math.round(ang / wallStep) * wallStep;
      const polyR = 15.72 / Math.cos(ang - nearestEdge);
      return { ang, nearestEdge, polyR };
    };
    const clampInsideWall = (x: number, z: number, size: number, flatWall = false): [number, number] => {
      const dist = Math.hypot(x, z);
      if (dist < 0.01) return [x, z];
      const { polyR } = getWallEdge(x, z);
      const margin = flatWall ? 0.52 : Math.min(2.35, size * 0.44 + 0.65);
      const maxR = Math.max(4.0, polyR - margin);
      if (dist > maxR) {
        const k = maxR / dist;
        return [x * k, z * k];
      }
      return [x, z];
    };
    const prop = (name: string, x: number, z: number, size: number, y = 0, tilt = 0, keepOutside = false): [number, number] => {
      const baseName = name.replace(/^(props|club|dock)\//, '');
      const luminous = name.startsWith('club/') || ['linux', 'lamp', 'lights', 'atm', 'cursed_tv', 'solar_eye'].includes(baseName);
      const flatWall = ['wallpaper', 'relief', 'banner', 'eye_banner', 'lights'].includes(baseName);
      const alignToWall = !keepOutside && WALL_ALIGNED.has(baseName);
      let px = x;
      let pz = z;
      let py = y;
      let wallYaw: number | null = null;

      if (!keepOutside && baseName === 'linux' && y > 0.5 && lastDesk) {
        // Seat the Linux CRT cleanly on top of the preceding desk with matching angle
        const nx = Math.sin(lastDesk.yaw);
        const nz = Math.cos(lastDesk.yaw);
        px = lastDesk.px - nx * 0.24;
        pz = lastDesk.pz - nz * 0.24;
        py = lastDesk.size * 0.72;
        wallYaw = lastDesk.yaw;
      } else if (!keepOutside) {
        const { nearestEdge } = getWallEdge(x, z);
        if (alignToWall) {
          const isBackWall = Math.abs(nearestEdge) <= 0.85;
          // Gently clamp yaw so side props never turn sideways/backwards away from the camera
          const clampedYaw = Math.max(-0.55, Math.min(0.55, nearestEdge));
          const nx = Math.sin(nearestEdge);
          const nz = Math.cos(nearestEdge);
          const tx = Math.cos(nearestEdge);
          const tz = -Math.sin(nearestEdge);
          const lateral = x * tx + z * tz;
          const halfWall = 15.72 * Math.tan(wallStep * 0.5);
          const maxLat = Math.max(0, halfWall - Math.min(halfWall * 0.85, size * 0.36));
          const clampedLat = Math.max(-maxLat, Math.min(maxLat, lateral));
          const inset = flatWall ? 0.45 : isBackWall ? 0.78 : Math.min(2.15, size * 0.38 + 0.9);
          const edgeR = 15.72 - inset;
          px = nx * edgeR + tx * clampedLat;
          pz = nz * edgeR + tz * clampedLat;
          wallYaw = clampedYaw;
        } else {
          [px, pz] = clampInsideWall(x, z, size, false);
        }
      }

      if (baseName === 'desk' && wallYaw !== null) {
        lastDesk = { px, pz, size, yaw: wallYaw };
      }

      const relPath = (name.startsWith('club/') || name.startsWith('dock/')) ? `assets/${name}.webp` : name.startsWith('props/') ? `assets/${name}.png` : `assets/arena/${name}.png`;
      const sprite = new BillboardSprite(scene, {
        name: baseName,
        asset: { path: assetPath(relPath), width: size, height: size, yOffset: size / 2 },
        unlit: true,
        withShadow: lit && py === 0 && !flatWall,
        shadowRadius: size * 0.26,
        preserveAspect: true,
        animProfile: (name.startsWith('club/') || name.startsWith('dock/')) ? undefined : profileForProp(name),
        emissiveTint: luminous ? Color3.White() : dock ? hex('#d8e1eb') : hex(level.sky).scale(0.75),
      });
      sprite.setPosition(px, pz, py);
      if (wallYaw !== null) {
        sprite.setWallRotation(wallYaw);
      }
      sprite.setManualTilt(tilt);
      sprite.updateAnimation(0, 0, 0);
      this.props.push(sprite);
      if (!keepOutside) placed.push([px, pz]);
      return [px, pz];
    };
    const haze=(color:Color3,beam=false,dark=false)=>{
      const m=material(color,true);
      m.opacityTexture=paint(scene,64,c=>{
        const g=c.createRadialGradient(32,32,0,32,32,32);
        g.addColorStop(0,'#fff');g.addColorStop(.52,'#ffffff60');g.addColorStop(1,'#fff0');
        c.fillStyle=g;
        if(beam){c.beginPath();c.moveTo(25,0);c.lineTo(39,0);c.lineTo(64,64);c.lineTo(0,64);c.fill();}
        else c.fillRect(0,0,64,64);
      });
      m.alphaMode=dark?Engine.ALPHA_COMBINE:Engine.ALPHA_ADD;
      m.alpha=dark?.68:beam?.32:.54;m.disableDepthWrite=true;m.backFaceCulling=false;return m;
    };
    const soft=(x:number,y:number,z:number,w:number,h:number,mat:StandardMaterial,ground=false)=>{
      const m=MeshBuilder.CreatePlane('light',{width:w,height:h},scene);
      m.material=mat;if(ground)m.rotation.x=Math.PI/2;
      return position(m,x,y,z);
    };
    const ao=lit?haze(Color3.Black(),false,true):null;
    const halo=lit?haze(glow):null;
    const shaft=lit?haze(park?glow:hex(level.sky),true):null;
    const sheetProp = (
      sheetPath: string,
      cell: number,
      x: number,
      z: number,
      size: number,
      y = 0,
      mirror = false,
      yaw?: number,
    ) => {
      const tex = new Texture(assetPath(sheetPath), scene, true, true);
      tex.hasAlpha = true;
      tex.wrapU = tex.wrapV = Texture.CLAMP_ADDRESSMODE;
      selectCell(tex, cell, 4);
      const mat = new StandardMaterial(`sp_${cell}`, scene);
      mat.diffuseTexture = mat.emissiveTexture = tex;
      mat.diffuseColor = Color3.Black();
      mat.emissiveColor = Color3.White();
      mat.disableLighting = true;
      mat.backFaceCulling = false;
      mat.useAlphaFromDiffuseTexture = true;
      mat.transparencyMode = Material.MATERIAL_ALPHATESTANDBLEND;
      this.materials.push(mat);
      const plane = MeshBuilder.CreatePlane(`sheetProp_${cell}`, { width: size, height: size }, scene);
      plane.material = mat;
      plane.position.set(x, y + size * 0.5, z);
      plane.isPickable = false;
      if (yaw === undefined) {
        plane.billboardMode = Mesh.BILLBOARDMODE_Y;
      } else {
        plane.rotation.y = yaw;
      }
      plane.scaling.x = mirror ? -1 : 1;
      this.meshes.push(plane);
      return plane;
    };
    const rim=MeshBuilder.CreateDisc('arenaFloor',{radius:16/Math.cos(Math.PI/level.sides),tessellation:level.sides},scene);
    rim.rotation.x=Math.PI/2;rim.rotation.y=Math.PI/level.sides;
    rim.material=floor;rim.receiveShadows=ultra;position(rim,0,0,0);
    if (!onega && !liClub) {
      const edge=box(0,0,0,32*Math.tan(Math.PI/level.sides)+.08,1,.48);
      const high=level.pattern==='parquet'||level.pattern==='concrete';
      for(let i=0;i<level.sides;i++){
        const a=i*2*Math.PI/level.sides;
        const m=i?position(edge.createInstance('border'),0,0,0):edge;
        const h=Math.cos(a)<-.3?.22:high?5:desert?.45:park?.72:1.15;
        m.scaling.y=h;m.rotation.y=a;m.position.set(16*Math.sin(a),h/2-.14,16*Math.cos(a));
      }
    }
    for (const args of level.anchors) prop(...args);
    if (!club && !dock && !onega && !liClub) for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const a = (museum ? 1.13 : 0.74) + i * (museum ? 0.23 : 0.305) + rand() * 0.08;
        const name = level.pool[(i + Math.floor(rand() * level.pool.length)) % level.pool.length];
        const size = (['tree', 'fir', 'rack', 'pillar', 'obelisk'].includes(name) ? 4.8 : 3.15) * (0.86 + rand() * 0.26);
        const rawX = side * 15.65 * Math.sin(a);
        const rawZ = 15.65 * Math.cos(a);
        const [cx, cz] = clampInsideWall(rawX, rawZ, size, false);
        const tooClose = placed.some(([ox, oz]) => Math.hypot(ox - cx, oz - cz) < 2.2);
        if (tooClose) continue;
        prop(name, cx, cz, size, 0, (rand() - 0.5) * 0.08);
        if (ao) soft(cx, 0.035, cz, Math.max(3.2, size * 1.1), 2.1, ao, true);
      }
    }
    const neon=material(glow.scale(1.3),true);
    if (onega) {
      // Onega · White Sea Solarpunk promenade: cropped horizon panorama, animated sea, pink-railed pier, turbine, solar array, boat & sprites.
      const panoMat = material(Color3.Black(), true);
      const panoTex = new Texture(assetPath('assets/secret/gel/onega.webp'), scene);
      panoTex.vScale = 0.72;
      panoTex.vOffset = 0.28;
      panoMat.emissiveTexture = panoTex;
      panoMat.fogEnabled = false;
      panoMat.backFaceCulling = false;
      soft(0, 6.2, 23.0, 42, 14.5, panoMat);

      // Animated shimmering White Sea ocean around the stone pier
      const seaMat = material(hex('#4bb5cc'));
      const seaTex = paint(scene, 256, (c) => {
        const g = c.createLinearGradient(0, 0, 256, 256);
        g.addColorStop(0, '#1e8da8');
        g.addColorStop(0.5, '#37b4c8');
        g.addColorStop(1, '#1a7f9c');
        c.fillStyle = g;
        c.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 420; i++) {
          const rx = rand() * 256;
          const ry = rand() * 256;
          c.fillStyle = rand() > 0.45 ? 'rgba(210,250,255,0.28)' : 'rgba(18,86,112,0.25)';
          c.fillRect(rx, ry, 10 + rand() * 26, 2);
        }
      });
      seaTex.hasAlpha = false;
      seaTex.wrapU = seaTex.wrapV = Texture.WRAP_ADDRESSMODE;
      seaTex.uScale = 8;
      seaTex.vScale = 8;
      this.onegaSea = seaTex;
      seaMat.diffuseTexture = seaTex;
      seaMat.emissiveTexture = seaTex;
      seaMat.emissiveColor = hex('#185566');
      seaMat.specularColor = hex('#d7f7ff');
      seaMat.specularPower = 68;
      soft(0, -0.58, 6, 96, 80, seaMat, true);

      // Raised 3D promenade concrete deck & pink-granite curb (well below arenaFloor y=0 to eliminate z-fighting!)
      const deckMat = material(hex('#c8c1c4'));
      deckMat.diffuseTexture = onegaFloorTex;
      deckMat.specularColor = Color3.Black();
      deckMat.emissiveColor = Color3.Black();
      const curbMat = material(hex('#e3b5c4'));
      const postMat = material(hex('#9c9498'));
      const railPinkMat = material(hex('#ef5b98'));
      railPinkMat.emissiveColor = hex('#6e193d');
      const woodMat = material(hex('#785138'));
      const roofMat = material(hex('#4e5964'));
      const whiteMat = material(hex('#f0f4f8'));
      whiteMat.emissiveColor = hex('#3d4854');
      const metalMat = material(hex('#5f7386'));

      box(0, -0.36, 0, 33.6, 0.56, 33.6, deckMat);
      box(0, 0.05, 16.55, 33.9, 0.24, 0.65, curbMat);
      box(-16.55, 0.05, 0, 0.65, 0.24, 33.6, curbMat);
      box(16.55, 0.05, 0, 0.65, 0.24, 33.6, curbMat);

      // 3D embankment concrete bollards & glossy pink steel railings matching onega.webp
      for (let x = -14; x <= 14; x += 3.5) {
        box(x, 0.48, 15.85, 0.55, 1.0, 0.55, postMat);
        box(x, 1.02, 15.85, 0.66, 0.12, 0.66, curbMat);
        if (x < 14) box(x + 1.75, 0.74, 15.85, 3.2, 0.14, 0.14, railPinkMat);
      }
      for (const side of [-1, 1]) {
        for (let z = -8; z <= 14; z += 4.4) {
          box(side * 16.2, 0.48, z, 0.55, 1.0, 0.55, postMat);
          box(side * 16.2, 1.02, z, 0.66, 0.12, 0.66, curbMat);
          if (z < 14) box(side * 16.2, 0.74, z + 2.2, 0.14, 0.14, 4.1, railPinkMat);
        }
      }

      // Left-back 3D Karelian pavilion wall with bright "Я ♥ ОНЕГУ" salmon mural sign
      box(-10.8, 2.2, 15.8, 6.2, 4.4, 1.8, woodMat);
      const shedRoof = box(-10.8, 4.75, 15.7, 6.8, 0.45, 2.8, roofMat);
      shedRoof.rotation.x = 0.22;
      const muralMat = material(Color3.Black(), true);
      muralMat.emissiveTexture = paint(scene, 512, (c) => {
        const bg = c.createLinearGradient(0, 0, 512, 512);
        bg.addColorStop(0, '#f3b778');
        bg.addColorStop(1, '#d87e45');
        c.fillStyle = bg;
        c.fillRect(0, 0, 512, 512);
        c.strokeStyle = '#623a23';
        c.lineWidth = 14;
        c.strokeRect(8, 8, 496, 496);
        c.fillStyle = '#1b1d24';
        c.textAlign = 'center';
        c.font = 'bold 82px Georgia';
        c.fillText('Я', 82, 152);
        // Red heart cleanly spaced between Я and ОНЕГУ
        c.fillStyle = '#e5334a';
        c.beginPath();
        c.arc(136, 118, 20, 0, Math.PI * 2);
        c.arc(168, 118, 20, 0, Math.PI * 2);
        c.moveTo(118, 126);
        c.lineTo(152, 168);
        c.lineTo(186, 126);
        c.fill();
        c.fillStyle = '#1b1d24';
        c.font = 'bold 80px Georgia';
        c.fillText('ОНЕГУ', 342, 152);
        // Stylized White Sea blue salmon
        c.fillStyle = '#2d8fd5';
        c.beginPath();
        c.ellipse(260, 326, 148, 56, -0.06, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        c.moveTo(122, 328);
        c.lineTo(64, 278);
        c.lineTo(74, 382);
        c.closePath();
        c.fill();
        c.strokeStyle = '#dff6ff';
        c.lineWidth = 5;
        c.stroke();
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(366, 314, 9, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#0e1720';
        c.beginPath();
        c.arc(369, 314, 4, 0, Math.PI * 2);
        c.fill();
        for (let i = 0; i < 16; i++) {
          c.fillStyle = 'rgba(220,248,255,0.75)';
          c.beginPath();
          c.arc(165 + i * 11, 312 + Math.sin(i * 1.9) * 16, 4, 0, Math.PI * 2);
          c.fill();
        }
        c.fillStyle = '#fff5e1';
        c.font = 'bold 34px system-ui';
        c.fillText('РОДИНА СЁМГИ', 256, 444);
      });
      muralMat.fogEnabled = false;
      muralMat.backFaceCulling = false;
      soft(-10.8, 2.35, 14.85, 5.2, 3.6, muralMat);

      // Right-back 3D Solarpunk Solar Array & spinning Wind Turbine
      const panelMat = material(hex('#1c4278'));
      panelMat.specularColor = hex('#88d8ff');
      panelMat.specularPower = 60;
      panelMat.emissiveTexture = paint(scene, 128, (c) => {
        c.fillStyle = '#183e74';
        c.fillRect(0, 0, 128, 128);
        c.strokeStyle = '#f2c95f';
        c.lineWidth = 3;
        for (let i = 0; i <= 128; i += 32) {
          c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 128); c.stroke();
          c.beginPath(); c.moveTo(0, i); c.lineTo(128, i); c.stroke();
        }
      });
      panelMat.emissiveColor = hex('#102644');
      for (const ox of [7.8, 10.6]) {
        box(ox, 0.9, 15.5, 0.22, 1.8, 0.22, metalMat);
        const panel = box(ox, 1.85, 15.5, 2.6, 0.14, 1.75, panelMat);
        panel.rotation.x = -0.58;
      }
      // 3D Wind Turbine tower + animated 3-blade hub
      const pole = MeshBuilder.CreateCylinder('turbinePole', { diameterTop: 0.28, diameterBottom: 0.58, height: 7.2, tessellation: 12 }, scene);
      pole.material = whiteMat;
      position(pole, 12.6, 3.6, 15.8);
      const hub = MeshBuilder.CreateSphere('onegaTurbine', { diameter: 0.68, segments: 10 }, scene);
      hub.material = curbMat;
      hub.position.set(12.6, 7.2, 15.35);
      hub.isPickable = false;
      this.onegaTurbine = hub;
      this.meshes.push(hub);
      for (let b = 0; b < 3; b++) {
        const blade = MeshBuilder.CreateBox('turbineBlade', { width: 0.32, height: 3.2, depth: 0.08 }, scene);
        blade.material = whiteMat;
        blade.parent = hub;
        const a = (b * Math.PI * 2) / 3;
        blade.rotation.z = a;
        blade.position.set(-Math.sin(a) * 1.6, Math.cos(a) * 1.6, -0.08);
        blade.isPickable = false;
      }

      // Right-side wooden pier & gently bobbing 3D rowboat on the White Sea
      box(16.8, -0.1, 10.5, 4.6, 0.26, 8.6, woodMat);
      for (const [px, pz] of [[15.0, 6.8], [18.6, 6.8], [15.0, 14.2], [18.6, 14.2]]) {
        box(px, -0.55, pz, 0.34, 1.2, 0.34, woodMat);
      }
      const boat = MeshBuilder.CreateBox('onegaBoat', { width: 1.9, height: 0.52, depth: 4.4 }, scene);
      boat.material = woodMat;
      boat.position.set(16.6, -0.34, 4.8);
      boat.isPickable = false;
      this.onegaBoat = boat;
      this.meshes.push(boat);
      const boatTrim = MeshBuilder.CreateBox('boatTrim', { width: 2.02, height: 0.14, depth: 4.5 }, scene);
      boatTrim.material = railPinkMat;
      boatTrim.parent = boat;
      boatTrim.position.y = 0.22;
      for (const bz of [-0.9, 0.9]) {
        const seat = MeshBuilder.CreateBox('boatSeat', { width: 1.78, height: 0.1, depth: 0.45 }, scene);
        seat.material = whiteMat;
        seat.parent = boat;
        seat.position.set(0, 0.12, bz);
      }

      // Coastal 3D lampposts + benches + planters
      const lampGlowMat = material(hex('#ffe79a'), true);
      for (const [lx, lz] of [[-12.8, 13.6], [12.8, 13.6], [-15.8, 5.0], [15.8, 5.0]]) {
        box(lx, 2.1, lz, 0.18, 4.2, 0.18, metalMat);
        box(lx, 4.3, lz, 0.55, 0.5, 0.55, lampGlowMat);
        if (halo) soft(lx, 4.3, lz - 0.15, 4.4, 4.4, halo);
      }
      for (const side of [-1, 1]) {
        for (const bz of [0.5, 9.5]) {
          // 3D promenade bench
          box(side * 15.4, 0.42, bz, 0.72, 0.12, 2.2, woodMat);
          box(side * 15.72, 0.78, bz, 0.12, 0.64, 2.2, woodMat);
          box(side * 15.4, 0.21, bz - 0.85, 0.65, 0.42, 0.12, metalMat);
          box(side * 15.4, 0.21, bz + 0.85, 0.65, 0.42, 0.12, metalMat);
        }
      }

      // Sprite props around perimeter (keepOutside = true so never pushed into arena center)
      prop('tree', -14.6, 14.8, 6.2, 0, 0, true);
      prop('tree', 14.6, 14.8, 5.9, 0, 0, true);
      prop('tree', -15.6, 8.2, 5.6, 0, 0, true);
      prop('rock', -16.4, 13.0, 3.0, 0, 0, true);
      prop('rock', 16.4, 13.5, 2.8, 0, 0, true);
      prop('bench', -15.3, 6.2, 3.4, 0, 0, true);
      prop('props/santa_pigeon', -9.2, 15.85, 1.85, 1.0, 0, true);
      prop('props/santa_pigeon', 8.5, 15.85, 1.85, 1.0, 0, true);
      prop('props/solar_eye', 0, 17.2, 3.2, 1.15, 0, true);
      // Floral pots from li/props.webp (cell 5 hydrangea, cell 7 wildflowers)
      sheetProp('assets/secret/li/props.webp', 5, -14.8, 12.2, 2.5, 0);
      sheetProp('assets/secret/li/props.webp', 5, 14.8, 12.2, 2.5, 0, true);
      sheetProp('assets/secret/li/props.webp', 7, -15.0, -2.5, 2.3, 0);
      sheetProp('assets/secret/li/props.webp', 7, 15.0, -2.5, 2.3, 0, true);

      // Golden diagonal solarpunk sunbeams + warm sunlit pollen motes
      if (lit) {
        const sunShaftMat = haze(hex('#ffe788'), true);
        sunShaftMat.alpha = 0.22;
        for (const [sx, sz, rot] of [[-7.5, 15.0, 0.34], [0.5, 16.0, 0.22], [8.5, 14.5, 0.38]]) {
          soft(sx, 5.8, sz, 6.2, 13.5, sunShaftMat).rotation.z = rot;
        }
        const pollen = this.particles = new ParticleSystem('onegaPollen', 64, scene);
        pollen.particleTexture = new Texture(assetPath('assets/fx/particle.png'), scene);
        pollen.emitter = new Vector3(0, 4.2, 3);
        pollen.minEmitBox = new Vector3(-16, -2.5, -10);
        pollen.maxEmitBox = new Vector3(16, 4.0, 15);
        pollen.direction1 = new Vector3(0.25, -0.15, 0.05);
        pollen.direction2 = new Vector3(0.55, 0.22, 0.12);
        pollen.minLifeTime = 5;
        pollen.maxLifeTime = 9;
        pollen.emitRate = 9;
        pollen.updateSpeed = 0.016;
        pollen.minSize = 0.05;
        pollen.maxSize = 0.12;
        pollen.color1 = new Color4(1.0, 0.94, 0.62, 0.75);
        pollen.color2 = new Color4(1.0, 0.72, 0.88, 0.65);
        pollen.colorDead = new Color4(1, 1, 0.85, 0);
        pollen.start();
      }
    } else if (liClub) {
      // LI · TURBOTRANCE Punk Club: cropped club backdrop, 3D DJ stage, neon walls, sweeping rave beams & ALL 16 props from li/props.webp.
      const photo = material(Color3.Black(), true);
      const clubTex = new Texture(assetPath('assets/secret/li/club.webp'), scene);
      clubTex.vScale = 0.70;
      clubTex.vOffset = 0.30;
      photo.emissiveTexture = clubTex;
      photo.fogEnabled = false;
      photo.backFaceCulling = false;
      soft(0, 6.3, 22.2, 40, 14.2, photo);

      const darkFloorMat = material(hex('#1b1224'));
      darkFloorMat.emissiveColor = hex('#140b1d');
      const wallBrickMat = material(hex('#26192c'));
      wallBrickMat.emissiveColor = hex('#1d1022');
      const trussMat = material(hex('#3a3644'));
      const stageMat = material(hex('#291c30'));
      stageMat.emissiveColor = hex('#180d22');

      const pink = material(hex('#ff2e88'), true);
      const cyan = material(hex('#24c2ff'), true);
      const acid = material(hex('#5eff78'), true);
      this.clubGlow.push(pink, cyan);

      // Extended dark subfloor so no void shows outside the circular ring (below arenaFloor y=0 to avoid z-fighting)
      box(0, -0.24, 0, 38, 0.32, 38, darkFloorMat);
      // Raised 3D DJ / Rave stage behind the arena perimeter
      box(0, 0.36, 18.2, 18, 0.72, 6.5, stageMat);
      box(0, 0.72, 15.0, 18.2, 0.12, 0.14, pink);
      box(0, 0.16, 14.95, 16.0, 0.1, 0.1, cyan);

      // 3D industrial side club walls + vertical neon tubes + overhead steel truss beams
      for (const side of [-1, 1]) {
        box(side * 17.8, 4.5, 6, 0.45, 9.0, 32, wallBrickMat);
        box(side * 17.45, 2.5, 6, 0.14, 0.12, 30, side < 0 ? cyan : pink);
        for (let i = 0; i < 6; i++) {
          const z = 16 - i * 4.5;
          box(side * 17.35, 4.4, z, 0.16, 7.2, 0.16, i % 3 === 0 ? pink : i % 3 === 1 ? cyan : acid);
        }
        box(side * 12.2, 8.4, 16.0, 0.35, 0.4, 12.0, trussMat);
      }
      box(0, 8.4, 16.8, 28, 0.42, 0.42, trussMat);
      box(0, 8.4, 15.0, 26, 0.28, 0.28, trussMat);

      // Sweeping volumetric rave beams & floor pools
      if (lit) {
        const beamColors = [hex('#ff369b'), hex('#29c4ff'), hex('#9c4dff'), hex('#2d7dff')];
        for (let i = 0; i < 4; i++) {
          const x = [-9, -3, 3, 9][i];
          const beamMat = haze(beamColors[i], true);
          beamMat.alpha = 0.22;
          const poolMat = haze(beamColors[i]);
          poolMat.alpha = 0.3;
          const beam = soft(x, 4.9, 13.0, 5.6, 11.4, beamMat);
          const pool = soft(x, 0.035, 9.5, 7.4, 5.4, poolMat, true);
          this.clubBeams.push({ beam, pool, x, phase: i * Math.PI * 0.55 });
        }
      }

      // 3D Glowing TURBOTRANCE club neon sign
      const signMat = material(Color3.Black(), true);
      signMat.emissiveTexture = paint(scene, 512, (c) => {
        c.fillStyle = '#0e0715';
        c.fillRect(0, 0, 512, 512);
        c.strokeStyle = '#ff3a9e';
        c.lineWidth = 10;
        c.strokeRect(12, 48, 488, 416);
        c.strokeStyle = '#24c2ff';
        c.lineWidth = 4;
        c.strokeRect(24, 62, 464, 388);
        c.scale(1, 3.6);
        c.textAlign = 'center';
        c.fillStyle = '#ff7ad9';
        c.font = 'bold 54px Georgia';
        c.fillText('TURBOTRANCE', 256, 66, 456);
        c.fillStyle = '#7de6ff';
        c.font = 'bold 28px system-ui';
        c.fillText('PUNK CLUB', 256, 108, 420);
      });
      signMat.fogEnabled = false;
      signMat.backFaceCulling = false;
      soft(0, 9.2, 17.6, 9.2, 2.5, signMat);

      // ALL 16 custom photographic props from public/assets/secret/li/props.webp (all outside r=15, lanes clear for LiOrcs!)
      // Back stage (z = 15.4..16.6)
      sheetProp('assets/secret/li/props.webp', 11, 0, 16.5, 3.8, 0.65);
      sheetProp('assets/secret/li/props.webp', 2, -8.0, 16.6, 5.8, 0.55);
      sheetProp('assets/secret/li/props.webp', 2, 8.0, 16.6, 5.8, 0.55, true);
      sheetProp('assets/secret/li/props.webp', 3, -4.8, 16.0, 3.1, 0.55);
      sheetProp('assets/secret/li/props.webp', 3, 4.8, 16.0, 3.1, 0.55, true);
      sheetProp('assets/secret/li/props.webp', 10, -11.4, 15.6, 4.3, 2.2);
      sheetProp('assets/secret/li/props.webp', 10, 11.4, 15.6, 4.3, 2.2, true);
      sheetProp('assets/secret/li/props.webp', 12, -5.6, 15.8, 2.2, 6.4);
      sheetProp('assets/secret/li/props.webp', 12, 5.6, 15.8, 2.2, 6.4, true);
      sheetProp('assets/secret/li/props.webp', 6, -9.4, 15.4, 3.2, 6.0);
      sheetProp('assets/secret/li/props.webp', 6, 0, 15.4, 3.4, 6.5);
      sheetProp('assets/secret/li/props.webp', 6, 9.4, 15.4, 3.2, 6.0, true);
      sheetProp('assets/secret/li/props.webp', 13, -2.8, 15.5, 1.9, 0.05);
      sheetProp('assets/secret/li/props.webp', 13, 3.2, 15.5, 1.9, 0.05, true);

      // Left & right perimeter walls (keeping x=±14, z=-7..7 clear for LiOrcs charges)
      sheetProp('assets/secret/li/props.webp', 8, -14.6, 13.6, 5.4, 0, false, 0.45);
      sheetProp('assets/secret/li/props.webp', 9, 14.6, 13.6, 5.4, 0, false, -0.45);
      sheetProp('assets/secret/li/props.webp', 0, -17.1, 8.8, 4.8, 1.6, false, Math.PI / 2);
      sheetProp('assets/secret/li/props.webp', 0, 17.1, 3.0, 4.8, 1.6, false, -Math.PI / 2);
      sheetProp('assets/secret/li/props.webp', 1, 17.1, 8.8, 4.6, 1.7, false, -Math.PI / 2);
      sheetProp('assets/secret/li/props.webp', 1, -17.1, 3.0, 4.6, 1.7, false, Math.PI / 2);
      sheetProp('assets/secret/li/props.webp', 14, -15.7, 6.2, 3.0, 0);
      sheetProp('assets/secret/li/props.webp', 14, 15.7, -3.5, 2.9, 0, true);
      sheetProp('assets/secret/li/props.webp', 15, 15.7, 6.2, 3.3, 0);
      sheetProp('assets/secret/li/props.webp', 15, -15.7, -3.5, 3.1, 0, true);
      sheetProp('assets/secret/li/props.webp', 4, -11.0, 14.9, 2.9, 0);
      sheetProp('assets/secret/li/props.webp', 4, 15.6, 10.6, 2.8, 0);
      sheetProp('assets/secret/li/props.webp', 5, 11.0, 14.9, 2.8, 0);
      sheetProp('assets/secret/li/props.webp', 5, -15.6, 10.6, 2.8, 0, true);
      sheetProp('assets/secret/li/props.webp', 7, -15.6, 1.2, 2.5, 0);
      sheetProp('assets/secret/li/props.webp', 7, 15.6, 1.2, 2.5, 0, true);

      // Subtle pink/cyan floating club dust motes
      if (lit) {
        const sparks = this.particles = new ParticleSystem('liClubDust', 72, scene);
        sparks.particleTexture = new Texture(assetPath('assets/fx/particle.png'), scene);
        sparks.emitter = new Vector3(0, 4.0, 4);
        sparks.minEmitBox = new Vector3(-16, -2.5, -10);
        sparks.maxEmitBox = new Vector3(16, 4.0, 14);
        sparks.direction1 = new Vector3(-0.2, 0.08, -0.05);
        sparks.direction2 = new Vector3(0.2, 0.35, 0.12);
        sparks.minLifeTime = 4;
        sparks.maxLifeTime = 8;
        sparks.emitRate = 11;
        sparks.updateSpeed = 0.016;
        sparks.minSize = 0.04;
        sparks.maxSize = 0.1;
        sparks.color1 = new Color4(1.0, 0.25, 0.65, 0.8);
        sparks.color2 = new Color4(0.18, 0.8, 1.0, 0.75);
        sparks.colorDead = new Color4(0.8, 0.4, 1.0, 0);
        sparks.start();
      }
    } else if(club){
      // Keep every large prop outside the playable circle; the nightclub decoration is non-colliding.
      // Photographic rear plate plus independent 3D stage/floor and cutout furniture.
      const photo=material(Color3.White(),true);
      photo.emissiveTexture=clubTexture('stage_backdrop');
      photo.emissiveColor=Color3.Black();
      photo.fogEnabled=false;
      photo.backFaceCulling=false;
      soft(0,8.4,23.5,43,17.4,photo);
      const black=material(hex('#160f24'));
      black.diffuseTexture=clubTexture('chrome_wall',2,1);
      black.emissiveColor=hex('#30213d');
      const marble=material(hex('#c1a6c8'));
      marble.diffuseTexture=clubTexture('marble',3,2);
      marble.specularColor=hex('#9d7ead');
      const pink=material(hex('#ff4ba6'),true);
      const blue=material(hex('#5079ff'),true);
      this.clubGlow.push(pink, blue);
      // Raised DJ booth and chrome-edged platforms behind arena boundary.
      box(0,.35,18.3,18,.7,7,marble);
      box(0,.13,15.4,14,.26,2,marble);
      box(0,.50,15.2,17,.10,.14,pink);
      box(0,.85,15.0,12,.10,.10,blue);
      // High side-room walls and velvet VIP seating, with repeating vertical LED batons.
      for(const side of [-1,1]){
        box(side*17.9,4.0,9,.35,8.0,27,black);
        box(side*17.6,.02,6.0,4,.12,28,marble);
        box(side*17.6,2.1,8,.12,.12,23,pink);
        for(let i=0;i<5;i++){
          const z=16-i*4.4;
          box(side*17.45,3.8,z,.15,6.4,.15,i%2?pink:blue);
        }
        prop('club/speaker_tower',side*7.2,17.1,5.6,.65,0,true);
        prop('club/stage_spotlights',side*10.4,16.3,4.2,.2,0,true);
        prop('club/led_pillar',side*13.4,12.3,6.2,0,0,true);
        prop('club/vip_sofa',side*15.1,5.0,5.7,0,0,true);
        prop('club/cocktail_table',side*14.5,3.0,2.3,0,0,true);
        prop('club/velvet_rope',side*14.0,7.8,3.8,0,0,true);
        prop('club/floor_monitor',side*4.9,15.3,2.0,.62,0,true);
        prop('club/champagne_bucket',side*12.7,9.0,2.5,0,0,true);
      }
      prop('club/stage_arch',0,19.5,11.0,.7,0,true);
      prop('club/dj_console',0,16.7,6.4,.7,0,true);
      prop('club/light_truss',0,19.1,9.0,5.3,0,true);
      prop('club/disco_ball',0,15.7,3.7,5.8,0,true);
      this.clubBall=this.props[this.props.length-1];
      prop('club/bar_counter',-13.4,11.0,5.4,0,0,true);
      prop('club/neon_star',-13.0,13.4,3.4,3.2,0,true);
      prop('club/pink_handbag',11.4,13.5,3.7,0,0,true);
      prop('club/dance_pole',15.0,9.6,4.8,0,0,true);
      // Pools of moving light and broad theatrical shafts. All effects are gently animated, no hard flashes.
      if(lit){
        for(let i=0;i<4;i++){
          const x=[-9,-3,3,9][i];
          const col=i%2?hex('#fb47c6'):hex('#506dff');
          const beamMat=haze(col,true);
          beamMat.alpha=.20;
          const poolMat=haze(col);
          poolMat.alpha=.33;
          const beam=soft(x,4.8,12.8,5.8,11.3,beamMat);
          const pool=soft(x,.035,9.7,7.8,5.8,poolMat,true);
          this.clubBeams.push({beam,pool,x,phase:i*Math.PI*.57});
        }
      }
      // Subtle 3D floor perimeter and stage sign with high readability.
      const sign=material(Color3.White(),true);
      sign.emissiveTexture=paint(scene,512,c=>{
        c.fillStyle='#100914';c.fillRect(0,0,512,512);
        c.strokeStyle='#ff65bc';c.lineWidth=7;c.strokeRect(12,24,488,464);
        c.scale(1,3.6);c.fillStyle='#ffe1f5';c.font='bold 72px Georgia';c.textAlign='center';
        c.fillText('JUICY',256,65,475);c.font='bold 40px system-ui';c.fillStyle='#bc9dff';c.fillText('NIGHTCLUB',256,113,470);
      });
      sign.emissiveColor=Color3.Black();
      sign.fogEnabled=false;
      soft(0,11.7,18.5,8,2.4,sign);
    } else if(dock){
      // A playable wet concrete dock framed by a cold ocean and an immense spectral submarine.
      const photo=material(Color3.Black(),true);
      photo.emissiveTexture=dockTexture('submarine_backdrop');
      photo.emissiveTexture.hasAlpha=true;photo.opacityTexture=photo.emissiveTexture;photo.disableDepthWrite=true;
      photo.fogEnabled=false;photo.backFaceCulling=false;
      soft(0,4.0,23.5,37,13.95,photo);
      const ocean=material(hex('#8a9eae'));
      this.dockSea=dockTexture('seawater',8,8);
      ocean.diffuseTexture=this.dockSea;
      ocean.specularColor=hex('#9caaba');ocean.specularPower=75;
      ocean.emissiveTexture=this.dockSea;ocean.emissiveColor.set(.06,.09,.13);
      soft(0,-.55,3,95,85,ocean,true);
      // The collision circle remains the battle footprint; concrete extensions frame the playable pier.
      const wet=material(hex('#b7bec4'));wet.diffuseTexture=dockTexture('wet_concrete',5,4);
      wet.specularColor=hex('#a2acbb');wet.specularPower=60;
      const rust=material(hex('#555961'));rust.diffuseTexture=dockTexture('rusted_steel',3,2);
      box(0,-.32,0,33.8,.60,33.8,wet);
      box(0,-.20,19,14.4,.4,14,wet);
      box(-20,-.26,9,7,.54,30,wet);
      for(const side of [-1,1]){
        for(let i=0;i<5;i++){
          const z=14-i*6.4;
          prop('dock/bollard',side*16.8,z,1.8,0,0,true);
          if(i<4)box(side*16.8,.62,z-3.2,.045,.045,6.0,rust);
        }
        prop('dock/fence_segment',side*12.7,14.2,5.1,0,0,true);
        prop('dock/concrete_block',side*13.4,10.4,3.8,0,0,true);
      }
      prop('dock/girder_heap',-16.3,-1.7,4.0,0,0,true);
      prop('dock/steel_ladder',-18,5,4.5,0,0,true);
      prop('dock/steel_hatch',-10.5,17.1,3.0,0,0,true);
      prop('dock/harbor_beacon',-7.5,16.3,4.8,0,0,true);
      prop('dock/shipping_crate',-16.3,8.5,3.1,0,0,true);
      prop('dock/winch',12.4,16.7,3.5,0,0,true);
      prop('dock/tire_stack',-18.0,13,3.0,0,0,true);
      prop('dock/anchor',9.0,19,4.2,0,0,true);
      prop('dock/broken_railing',14.4,18,4.2,0,0,true);
      prop('dock/pipe_flange',-12.4,17.4,2.4,0,0,true);
      prop('dock/life_buoy',-16.6,14.6,2.2,0,0,true);
      prop('dock/barrier',-10.5,12.7,3.6,0,0,true);
      prop('dock/electrical_cabinet',-16.3,4.8,3.2,0,0,true);
      if(lit){
        const mist=haze(hex('#8194a7'));
        mist.alphaMode=Engine.ALPHA_COMBINE;mist.alpha=.23;mist.fogEnabled=false;
        for(let i=0;i<5;i++) this.dockFog.push(soft(-20+i*10,1.2,20+i%2,16,5.0,mist));
      }
    } else if(park){
      this.flicker=halo??undefined;
      for(const x of [-12,-6,6,12]){
        const z=Math.abs(x)===12?9:14;
        prop('lamp',x,z,5.6);
        if(halo&&shaft){
          soft(x,4.6,z-.2,5,5,halo);soft(x,2.4,z-.3,6,5.3,shaft);
          soft(x,.04,z-1,8,6,halo,true);
        }
      }
      for(let i=-6;i<=6;i++){
        prop(i%2?'fir':'tree',i*3,19+rand()*3,6+rand()*5,0,0,true);
        box(i*.54,4.85+.023*i*i,13.8,.14,.15,.15,neon);
      }
    } else if(desert){
      this.sun=MeshBuilder.CreateDisc('sun',{radius:2.1,tessellation:32},scene);
      this.sun.material=neon;neon.fogEnabled=false;position(this.sun,10,7,23);
      if(halo)soft(10,7,22.9,13,13,halo);
      for(let i=-5;i<=5;i++){
        const h=2+rand()*5;
        box(i*4,h/2-1,24,5,h,5).rotation.z=rand()*.6;
        if(ao)soft(i*4-3,.04,13,10,1.8,ao,true).rotation.y=.4;
      }
    } else if(museum){
      const glass=material(Color3.White(),true);
      glass.diffuseTexture=glass.emissiveTexture=paint(scene,256,c=>{
        const sky=c.createLinearGradient(0,0,0,256);
        sky.addColorStop(0,'#122543');sky.addColorStop(.58,'#4886ac');sky.addColorStop(1,'#b4e6ed');
        c.fillStyle=sky;c.fillRect(0,0,256,256);
        for(let i=0;i<64;i++){
          const h=12+rand()*74;
          c.fillStyle='#203c57';c.fillRect(i*4,256-h,4,h);
          for(let j=0;j<h-5;j+=7)if(rand()>.55){
            c.fillStyle=rand()>.4?'#d8ae68':'#85b9d1';c.fillRect(i*4+1,259-h+j,1,3);
          }
        }
      });
      glass.diffuseTexture.hasAlpha=false;
      const frame=material(hex('#23354a'));
      const gold=material(hex('#ffbf72'));
      gold.emissiveColor=hex('#422513');
      gold.diffuseTexture=surface(scene,level,true);
      box(0,6,23,84,16,.3,glass);
      for(const side of [-1,1]){
        box(side*23,5,8,.35,18,31,glass);
        for(let z=-6;z<23;z+=4)box(side*22.7,5,z,.24,18,.24,frame);
        for(const y of [2,6,10])box(side*22.7,y,8,.25,.18,31,frame);
        box(side*19,-.46,3,10,.5,42,wall);
      }
      const bar=box(-24,6,22.6,.18,16,.18,frame);
      for(let x=-21;x<=24;x+=3)position(bar.createInstance('mullion'),x,6,22.6);
      for(const y of [2,5,8,11])box(0,y,22.5,52,.16,.18,frame);
      for(let i=0;i<3;i++)box(0,.18+i*.36,18,14-i,.36,5-i*.8,gold);
      box(0,3.2,20,13,5,1,gold);
      for(const side of [-1,1]){
        prop('relief',side*6.6,17,4.7,1,0,true);
        prop('pharaoh',side*8.6,15,3.6,.15,0,true);
        prop('column',side*4.25,16.3,5.1,.9,0,true);
        box(side*6.4,5.65,17.4,3.7,.45,2.4,gold);
      }
      box(0,3,19.4,4.5,5,.1,frame);
      for(const x of [-5,-3,3,5])box(x,3.3,17.2,1.25,4.6,1.5,gold);
      box(0,5.65,17.3,12,.72,2.2,gold);
      box(0,6.12,17.3,12.6,.24,2.6,trim);
      prop('gate',0,16.1,6.1,.65,0,true);
      box(0,6.46,17.3,13,.24,2.85,gold);
      for(let j=-8;j<=8;j++)box(j*.7,6,16.08,.38,.28,.14,trim);
      const pillar=MeshBuilder.CreateCylinder('colonnade',{diameterTop:1.15,diameterBottom:1.6,height:8,tessellation:10},scene);
      pillar.material=gold;position(pillar,-10,4,14);
      for(const side of [-1,1]){
        for(const [x,z] of [[10,14],[14,10],[17,5]]){
          if(side!==-1||x!==10)position(pillar.createInstance('column'),side*x,4,z);
          box(side*x,7.8,z,2,.56,2,gold);box(side*x,.33,z,2.2,.66,2.2,gold);
          if(ao)soft(side*x,.05,z,6,4,ao,true);
          if(shaft)soft(side*x,4,z-.4,6,12,shaft).rotation.z=-side*.43;
        }
        if(halo)soft(side*3.7,2,15.7,6,4,halo);
        box(side*4,11,14.4,.07,5,.08,frame);
      }
      const sign=material(Color3.White(),true);
      sign.diffuseTexture=sign.emissiveTexture=paint(scene,512,c=>{
        c.fillStyle='#08090c';c.fillRect(0,0,512,512);
        c.strokeStyle='#e2bc73';c.lineWidth=6;c.strokeRect(7,20,498,472);
        c.scale(1,4);c.fillStyle='#fff0c4';c.font='bold 86px Georgia';c.textAlign='center';
        c.fillText('NET NALA',256,94,474);
      });
      sign.diffuseTexture.hasAlpha=false;sign.fogEnabled=false;
      soft(0,8.65,14.3,11.3,2.13,sign).rotation.x=.38;
      const water=ultra?this.makeWater(scene):material(hex('#277083'),true);
      for(const side of [-1,1]){
        const pool=MeshBuilder.CreateGround('pool',{width:5,height:13,subdivisions:ultra?12:1},scene);
        pool.material=water;position(pool,side*14,.07,10.5);
        for(const x of [11.5,16.5])box(side*x,.1,10.5,.23,.22,13,trim);
        for(const z of [4,17])box(side*14,.1,z,5,.22,.2,trim);
      }
    } else {
      for(const x of [-10,-5,0,5,10]){
        const z=15.8-Math.abs(x)*.28;
        box(x,4.5,z,3.6,.18,.28,neon);
        if(halo)soft(x,4.35,z-.25,7,3,halo);
        if(shaft)soft(x,2.1,z-.3,6,5,shaft);
      }
    }
    // Batch the static architecture by material. Instanced meshes keep their source.
    const groups=new Map<StandardMaterial,Mesh[]>();
    for(const m of this.meshes){
      if(m.name!=='architecture'||!(m instanceof Mesh)||m.instances.length)continue;
      const mat=m.material as StandardMaterial;
      if(!groups.has(mat))groups.set(mat,[]);
      groups.get(mat)!.push(m);
    }
    for(const group of groups.values()){
      if(group.length<2)continue;
      const batch=Mesh.MergeMeshes(group,true);
      if(batch){batch.name='architecture';this.meshes.push(batch);}
    }
    this.meshes=this.meshes.filter(m=>!m.isDisposed());
    if(lit && level.particles){
      const snow=level.particles==='snow';
      const p=this.particles=new ParticleSystem('weather',snow?110:52,scene);
      p.particleTexture=new Texture(assetPath('assets/fx/particle.png'),scene);
      p.emitter=new Vector3(0,snow?9:4,3);
      p.minEmitBox=new Vector3(-17,-3,-12);p.maxEmitBox=new Vector3(17,2,14);
      p.direction1=new Vector3(.1,snow?-1:-.1,.05);p.direction2=new Vector3(.4,snow?-.6:.12,.1);
      p.minLifeTime=6;p.maxLifeTime=11;p.emitRate=snow?13:6;p.updateSpeed=.016;
      p.minSize=.035;p.maxSize=snow?.13:.075;
      p.color1=p.color2=Color4.FromColor3(snow?Color3.White():glow,.68);
      p.colorDead=new Color4(1,1,1,0);p.start();
    }
    if(ultra){
      const shadow=this.shadow=new ShadowGenerator(512,key);
      shadow.usePercentageCloserFiltering=true;shadow.filteringQuality=ShadowGenerator.QUALITY_LOW;
      shadow.bias=.001;shadow.normalBias=.025;shadow.setDarkness(.45);
      shadow.transparencyShadow=true;
      for(const m of scene.meshes)if(/^(player|boss)_(head|body)|^architecture$|^colonnade$/.test(m.name))shadow.addShadowCaster(m,false);
    }
    for(const m of scene.meshes)if(/^(boss|player)_shadow$/.test(m.name))m.setEnabled(lit);
  }

  private makeWater(scene:Scene){
    const water=this.water=new ShaderMaterial('water',scene,{
      vertexSource:`
        precision highp float;
        attribute vec3 position;
        uniform mat4 world,worldViewProjection;
        uniform float time;
        varying vec3 pos;
        void main(){
          vec3 p=position;
          p.y+=.018*sin(p.z*3.+time)*cos(p.x*4.-time);
          pos=(world*vec4(p,1.)).xyz;
          gl_Position=worldViewProjection*vec4(p,1.);
        }`,
      fragmentSource:`
        precision highp float;
        varying vec3 pos;
        uniform float time;
        uniform vec3 eye;
        uniform sampler2D wavesA,wavesB;
        void main(){
          vec2 uv=pos.xz*.19;
          vec2 n=texture2D(wavesA,uv+time*vec2(.02,.012)).rg+
                 texture2D(wavesB,uv.yx*1.6-time*vec2(.015,.03)).gr-1.;
          vec3 N=normalize(vec3(n.x*.16,1.,n.y*.16));
          vec3 V=normalize(eye-pos);
          float f=pow(1.-max(0.,dot(N,V)),3.);
          vec3 R=reflect(-V,N);
          vec3 q=pos+R*((10.-pos.z)/max(.01,R.z));
          float pillar=(1.-smoothstep(.48,.92,abs(abs(q.x)-14.)))*step(0.,q.y)*step(q.y,8.);
          vec3 mirror=mix(vec3(.38,.66,.85),vec3(.98,.73,.41),pillar);
          float spec=pow(max(0.,dot(R,normalize(vec3(.2,.48,1.)))),38.);
          gl_FragColor=vec4(mix(vec3(.035,.21,.27),mirror,.32+.65*f)+spec*.44,1.);
        }`
    },{attributes:['position'],uniforms:['world','worldViewProjection','time','eye'],samplers:['wavesA','wavesB']});
    for(const [name,k] of [['wavesA',2],['wavesB',3]] as const){
      const tex=paint(scene,64,c=>{
        for(let x=0;x<64;x++)for(let y=0;y<64;y++){
          const a=x*Math.PI/32,b=y*Math.PI/32;
          c.fillStyle='rgb('+[128+100*Math.sin(k*a+Math.sin(b)),128+100*Math.cos(3*b+Math.sin(a*k)),245]+')';
          c.fillRect(x,y,1,1);
        }
      });
      tex.wrapU=tex.wrapV=Texture.WRAP_ADDRESSMODE;
      water.setTexture(name,tex);
    }
    water.setVector3('eye',scene.activeCamera!.position);
    this.materials.push(water);return water;
  }

  update(dt:number){
    this.time+=dt;
    this.water?.setFloat('time',this.time);
    if(this.flicker)this.flicker.alpha=.54+Math.sin(this.time*2.7)*.055;
    if(this.sun)this.sun.scaling.y=1+.012*Math.sin(this.time*4);
    for(const [i,l] of this.clubBeams.entries()){
      const a=Math.sin(this.time*.63+l.phase)*.42;
      l.beam.rotation.z=a;
      l.beam.position.x=l.x+Math.sin(a)*2.5;
      l.pool.position.x=l.x+Math.sin(a)*5.5;
      l.pool.position.z=8.5+Math.cos(this.time*.48+l.phase)*3.1;
      (l.beam.material as StandardMaterial).alpha=.16+.045*Math.sin(this.time*2.7+l.phase);
      (l.pool.material as StandardMaterial).alpha=.28+.07*Math.sin(this.time*2.0+i);
    }
    for(const [i,m] of this.clubGlow.entries()){
      const base=i===0?hex('#ff4ba6'):hex('#5079ff');
      m.emissiveColor.copyFrom(base.scale(.84+.16*Math.sin(this.time*2.4+i)));
    }
    if(this.dockSea){this.dockSea.uOffset=this.time*.006;this.dockSea.vOffset=this.time*.004;}
    if(this.onegaSea){this.onegaSea.uOffset=this.time*.012;this.onegaSea.vOffset=Math.sin(this.time*.35)*.015;}
    if(this.onegaTurbine){this.onegaTurbine.rotation.z+=dt*1.8;}
    if(this.onegaBoat){this.onegaBoat.position.y=-0.34+Math.sin(this.time*1.4)*0.08;this.onegaBoat.rotation.z=Math.sin(this.time*1.1)*0.045;}
    for(const [i,m] of this.dockFog.entries())m.position.x=-20+i*10+Math.sin(this.time*.23+i)*2.8;
    if(this.clubBall)this.clubBall.setManualTilt(Math.sin(this.time*.65)*.05);
    for(const sprite of this.props)sprite.updateAnimation(dt,0,0);
  }

  dispose(){
    this.shadow?.dispose();
    this.particles?.dispose();
    for(const sprite of this.props)sprite.dispose();
    for(const m of this.meshes.reverse())m.dispose();
    for(const mat of this.materials)mat.dispose(false,true);
  }
}

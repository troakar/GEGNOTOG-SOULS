import {
  Color3, Color4, DynamicTexture, Engine, Mesh, MeshBuilder, ParticleSystem,
  Scene, ShaderMaterial, ShadowGenerator, StandardMaterial, Texture, Vector3,
  type DirectionalLight, type AbstractMesh,
} from '@babylonjs/core';
import { assetPath } from '../config/assets';
import { seeded, type LevelConfig } from '../config/levels';
import { BillboardSprite } from './BillboardSprite';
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

  constructor(scene:Scene, level:LevelConfig, seed:number, quality:number, key:DirectionalLight,
    floor:StandardMaterial, wall:StandardMaterial, trim:StandardMaterial) {
    if(level.id==='onega_solar' || level.id==='li_punk_club'){
      key.direction.set(-.35,-1,.38); key.intensity=1.05;
      floor.diffuseTexture=surface(scene,level,false);
      floor.specularColor=Color3.Black();
      const ground=MeshBuilder.CreateGround('onegaPromenade',{width:48,height:48},scene);
      ground.material=floor; this.meshes.push(ground);
      const pano=MeshBuilder.CreatePlane('onegaWhiteSea',{width:60,height:33.75},scene);
      pano.position.set(0,12.7,21); pano.isPickable=false;
      const mat=new StandardMaterial('onegaBackdrop',scene);
      mat.diffuseTexture=mat.emissiveTexture=new Texture(assetPath(level.id==='li_punk_club' ? 'assets/secret/li/club.webp' : 'assets/secret/gel/onega.webp'),scene);
      mat.diffuseColor=Color3.Black();mat.emissiveColor=Color3.White();mat.disableLighting=true;mat.backFaceCulling=false;mat.fogEnabled=false;
      pano.material=mat;this.materials.push(mat);this.meshes.push(pano);
      return;
    }
    const rand=seeded(seed);
    const lit=quality>0, ultra=quality===2;
    const museum=level.pattern==='stone', park=level.pattern==='ice', desert=level.pattern==='sand', club=level.pattern==='club', dock=level.pattern==='dock';
    const glow=hex(level.glow);
    key.direction.set(desert?-.98:-.45,desert?-.34:-1,.38);
    key.intensity=(desert?1.24:.78)+rand()*.1;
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
    const rim=MeshBuilder.CreateDisc('arenaFloor',{radius:16/Math.cos(Math.PI/level.sides),tessellation:level.sides},scene);
    rim.rotation.x=Math.PI/2;rim.rotation.y=Math.PI/level.sides;
    rim.material=floor;rim.receiveShadows=ultra;position(rim,0,0,0);
    const edge=box(0,0,0,32*Math.tan(Math.PI/level.sides)+.08,1,.48);
    const high=level.pattern==='parquet'||level.pattern==='concrete';
    for(let i=0;i<level.sides;i++){
      const a=i*2*Math.PI/level.sides;
      const m=i?position(edge.createInstance('border'),0,0,0):edge;
      const h=Math.cos(a)<-.3?.22:high?5:desert?.45:park?.72:1.15;
      m.scaling.y=h;m.rotation.y=a;m.position.set(16*Math.sin(a),h/2-.14,16*Math.cos(a));
    }
    for (const args of level.anchors) prop(...args);
    if (!club && !dock) for (const side of [-1, 1]) {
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
    if(club){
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

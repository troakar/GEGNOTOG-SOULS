import { DynamicTexture, Scene, Texture } from '@babylonjs/core';
import { assetPath } from '../config/assets';
import { loadAnekimSprite, TAROT_ART } from './AnekimArt';

export type Special = 'needle'|'tarot'|'pill'|'statue'|'juicyBag';

export const ESYA_BAGS = ['juicy_pink', 'juicy_black', 'juicy_leopard'] as const;
export type EsyaSprite = typeof ESYA_BAGS[number] | 'juicy_slash';
export function loadEsyaSprite(scene: Scene, name: EsyaSprite): Texture {
  const tex = new Texture(assetPath('assets/esya/' + name + '.webp'), scene, true, true, Texture.BILINEAR_SAMPLINGMODE);
  tex.hasAlpha = true;
  tex.wrapU = tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  return tex;
}

function safeRoundRect(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  c.moveTo(x + rad, y);
  c.lineTo(x + w - rad, y);
  c.quadraticCurveTo(x + w, y, x + w, y + rad);
  c.lineTo(x + w, y + h - rad);
  c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  c.lineTo(x + rad, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - rad);
  c.lineTo(x, y + rad);
  c.quadraticCurveTo(x, y, x + rad, y);
  c.closePath();
}

// Textures shared by all missiles of the same kind for the whole run.
export function makeMissile(scene:Scene,kind:Special,index:number):Texture {
  if (kind === 'juicyBag') return loadEsyaSprite(scene, ESYA_BAGS[((index % 3) + 3) % 3]);
  if(kind==='statue'){
    const statue=new Texture(assetPath('assets/arena/pharaoh.png'),scene);
    statue.hasAlpha=true;
    return statue;
  }
  if (kind === 'tarot') return loadAnekimSprite(scene, TAROT_ART[((index % 3) + 3) % 3]);
  const tex=new DynamicTexture(kind,128,scene,false);
  tex.hasAlpha=true;
  const c=tex.getContext() as CanvasRenderingContext2D;
  c.lineWidth=4;
  if(kind==='pill'){
    c.beginPath();safeRoundRect(c,11,37,106,54,27);c.clip();
    c.fillStyle='#fffded';c.fillRect(0,0,128,128);
    c.fillStyle='#34d6d3';c.fillRect(64,0,64,128);
    c.fillStyle='#184264';c.font='bold 27px Arial';c.fillText('L',33,74);
    c.fillStyle='#ffffff98';c.fillRect(21,46,87,6);
    c.strokeStyle='#263257';c.lineWidth=9;c.stroke();
  } else if(kind==='needle'){
    c.beginPath();c.moveTo(64,1);c.lineTo(81,31);c.lineTo(76,116);
    c.lineTo(52,116);c.lineTo(47,31);c.closePath();
    c.fillStyle='#fff9eb';c.strokeStyle='#9f2268';c.fill();c.stroke();
    c.fillStyle='#77d5fa';c.fillRect(65,24,8,90);
    c.fillStyle='#fe398b';c.fillRect(37,111,54,15);
  }
  tex.update();return tex;
}

export function drawFenrir(tex:DynamicTexture){
  const c=tex.getContext() as CanvasRenderingContext2D;
  c.clearRect(0,0,128,96);
  function polygon(fill:string,...p:number[]){
    c.beginPath();c.moveTo(p[0],p[1]);
    for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);
    c.closePath();c.fillStyle=fill;c.fill();
  }
  polygon('#76faff',1,21,30,39,14,13,51,32,38,5,74,24,61,3,91,20,110,4,109,26,127,41,108,58,80,73,54,61,28,69);
  polygon('#14233e',36,49,26,77,9,83,8,90,35,90,51,58,82,60,99,88,121,88,116,79,107,77,99,44);
  polygon('#203657',4,28,47,43,32,24,58,30,53,15,85,27,90,6,98,25,107,15,107,33,125,41,115,53,96,55,78,73,47,58,35,75,18,73);
  polygon('#edfaff',4,28,24,48,37,54,22,55,15,50);
  polygon('#e4faff',49,56,74,49,62,38,81,44,75,28,94,40,103,34,106,40,124,42,113,51,98,51,79,68,72,61,66,73);
  polygon('#86cbec',34,60,46,64,42,83,55,87,54,92,28,92,35,76);
  polygon('#e4faff',75,61,85,58,84,81,99,86,101,92,73,92);
  polygon('#021529',92,38,103,31,110,36,101,43);
  polygon('#2fffff',72,29,106,35,100,39);
  polygon('#081423',117,40,126,40,122,46);
  polygon('#ffc960',73,25,91,60,86,65,68,27);
  polygon('#74faff',87,57,94,65,87,75,80,65);
  tex.update();
}

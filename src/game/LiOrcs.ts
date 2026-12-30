import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial, Texture, Material } from '@babylonjs/core';
import { assetPath } from '../config/assets';
import { selectCell } from './FighterAtlas';
import type { Player } from './Player';

interface Orc {
  mesh: Mesh; mat: StandardMaterial; tex: Texture; lane: Mesh; laneMat: StandardMaterial;
  side: number; index: number; timer: number; x: number; z: number; state: 'wait'|'warn'|'rush'|'hurt';
  hitPlayer: boolean;
}

// Independent edge chargers. Telegraph locks the lane before the orc enters;
// intercepting a charge staggers the familiar and transfers reduced damage.
export class LiOrcs {
  private orcs: Orc[]=[];
  constructor(scene: Scene) {
    for(let i=0;i<2;i++){
      const side=i===0?-1:1;
      const tex=new Texture(assetPath('assets/secret/li/orcs.webp'),scene,true,true);
      tex.hasAlpha=true; tex.wrapU=tex.wrapV=Texture.CLAMP_ADDRESSMODE;
      const mat=new StandardMaterial('liOrc'+i,scene);
      mat.diffuseTexture=mat.emissiveTexture=tex;mat.diffuseColor=Color3.Black();mat.emissiveColor=Color3.White();
      mat.disableLighting=true;mat.backFaceCulling=false;mat.useAlphaFromDiffuseTexture=true;
      mat.transparencyMode=Material.MATERIAL_ALPHATESTANDBLEND;
      const mesh=MeshBuilder.CreatePlane('liOrc'+i,{width:5.1,height:5.1},scene);
      mesh.billboardMode=Mesh.BILLBOARDMODE_Y;mesh.material=mat;mesh.isPickable=false;
      const lane=MeshBuilder.CreateGround('liOrcLane'+i,{width:29,height:2.5},scene);
      const laneMat=new StandardMaterial('liOrcWarning'+i,scene);
      laneMat.disableLighting=true;laneMat.emissiveColor=Color3.FromHexString(i===0?'#ff3460':'#36afff');laneMat.alpha=.32;
      lane.material=laneMat;lane.isPickable=false;
      this.orcs.push({mesh,mat,tex,lane,laneMat,side,index:i,timer:3+i*3,x:0,z:0,state:'wait',hitPlayer:false});
    }
    this.reset();
  }
  reset():void{
    for(const o of this.orcs){o.state='wait';o.timer=3+o.index*3;o.mesh.setEnabled(false);o.lane.setEnabled(false);}
  }
  update(dt:number,player:Player,phase:number,shake:(v:number)=>void):void{
    for(const o of this.orcs){
      o.timer-=dt;
      if(o.state==='wait' && o.timer<=0){
        o.state='warn';o.timer=1.05;o.z=Math.max(-7,Math.min(7,player.pos.z));o.x=o.side*14;
        o.lane.position.set(0,.045,o.z);o.lane.setEnabled(true);o.mesh.setEnabled(true);o.hitPlayer=false;
      }
      if(o.state==='warn'){
        o.laneMat.alpha=.18+.24*(1+Math.sin(o.timer*20))*.5;
        if(o.timer<=0){o.state='rush';o.timer=3;o.lane.setEnabled(false);}
      }
      if(o.state==='rush'){
        o.x-=o.side*dt*(phase===2?14:11);
        if(!o.hitPlayer && Math.hypot(player.pos.x-o.x,player.pos.z-o.z)<2.05){
          player.takeDamage(phase===2?18:14,o.x,o.z,shake,false,1.8);o.hitPlayer=true;
        }
        if(Math.abs(o.x)>15.8 || o.timer<=0){o.state='wait';o.timer=phase===2?3.5:5.0;o.mesh.setEnabled(false);}
      }
      if(o.state==='hurt' && o.timer<=0){o.state='wait';o.timer=4.5;o.mesh.setEnabled(false);}
      if(o.state!=='wait'){
        selectCell(o.tex,o.index*8+(o.state==='warn'?1:o.state==='hurt'?6:2+Math.floor(o.timer*12)%2),4);
        o.mesh.scaling.x=-o.side;o.mesh.position.set(o.x,2.55,o.z);
      }
    }
  }
  canHit(x:number,z:number,r:number):boolean{
    return this.orcs.some(o=>(o.state==='rush'||o.state==='warn')&&Math.hypot(x-o.x,z-o.z)<r+1.25);
  }
  hit(x:number,z:number,r:number):boolean{
    const o=this.orcs.find(o=>(o.state==='rush'||o.state==='warn')&&Math.hypot(x-o.x,z-o.z)<r+1.25);
    if(!o)return false;
    o.state='hurt';o.timer=.65;o.lane.setEnabled(false);return true;
  }
  dispose():void{for(const o of this.orcs){o.mesh.dispose();o.lane.dispose();o.mat.dispose();o.laneMat.dispose();o.tex.dispose();}}
}

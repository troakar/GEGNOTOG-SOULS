import { Color3, Engine, Material, Mesh, MeshBuilder, Scene, StandardMaterial, Texture, Vector3 } from '@babylonjs/core';
import { assetPath } from '../config/assets';

/** Visuals for the telegraphed, ground-targeted Yarilo strike. */
export class GelyaSun {
  private readonly sun:Mesh;
  private readonly sunMat:StandardMaterial;
  private readonly marker:Mesh;
  private readonly markerMat:StandardMaterial;
  private rays:Mesh[]=[];
  private readonly rayMat:StandardMaterial;
  constructor(private readonly scene:Scene){
    this.sunMat=new StandardMaterial('yarilo',scene);
    const tex=new Texture(assetPath('assets/secret/gel/yarilo.webp'),scene);tex.hasAlpha=true;
    this.sunMat.diffuseTexture=this.sunMat.emissiveTexture=tex;
    this.sunMat.diffuseColor=Color3.Black();this.sunMat.emissiveColor=Color3.White();this.sunMat.disableLighting=true;
    this.sunMat.useAlphaFromDiffuseTexture=true;this.sunMat.backFaceCulling=false;this.sunMat.fogEnabled=false;
    this.sunMat.transparencyMode=Material.MATERIAL_ALPHATESTANDBLEND;
    this.sun=MeshBuilder.CreatePlane('YARILO',{size:12},scene);
    this.sun.position.set(0,8.5,13.4);this.sun.isPickable=false;
    this.markerMat=new StandardMaterial('solarWarning',scene);
    this.markerMat.disableLighting=true;this.markerMat.emissiveColor=new Color3(1,.64,.06);this.markerMat.alpha=.48;this.markerMat.backFaceCulling=false;
    this.marker=MeshBuilder.CreateDisc('solarTarget',{radius:1,tessellation:48},scene);this.marker.rotation.x=Math.PI/2;this.marker.material=this.markerMat;this.marker.isPickable=false;
    this.rayMat=new StandardMaterial('yariloRays',scene);this.rayMat.disableLighting=true;this.rayMat.emissiveColor=new Color3(1,.88,.25);
    this.rayMat.alpha=.9;this.rayMat.alphaMode=Engine.ALPHA_ADD;this.rayMat.fogEnabled=false;
    this.sun.material=this.sunMat;
    this.clear();
  }
  warn(target:Vector3,radius:number){this.clear();this.sun.setEnabled(true);this.marker.position.set(target.x,.09,target.z);this.marker.scaling.set(radius,radius,1);this.marker.setEnabled(true);}
  fire(target:Vector3){
    this.markerMat.alpha=.8;
    for(const eye of [-.8,.8]){
      const ray=MeshBuilder.CreateTube('yariloEyeRay',{path:[new Vector3(eye,9.3,13.32),new Vector3(target.x,.24,target.z)],radius:.24,tessellation:8},this.scene);
      ray.material=this.rayMat;ray.isPickable=false;this.rays.push(ray);
    }
  }
  clear(){this.sun.setEnabled(false);this.marker.setEnabled(false);this.markerMat.alpha=.48;for(const ray of this.rays)ray.dispose();this.rays=[];}
  dispose(){this.clear();this.sun.dispose();this.marker.dispose();this.sunMat.dispose(false,true);this.markerMat.dispose();this.rayMat.dispose();}
}

import { type GridSettings } from "@heroesofcrypto/common";
import { GlProgram, Mesh, MeshGeometry, Shader } from "pixi.js";
import { BLOOD_DROP_LIMIT, ValkyrieBloodMotion, type ValkyrieBloodBounds } from "./ValkyrieBloodMotion";

export { bloodDropPosition, BLOOD_DROP_LIMIT, BLOOD_PULSE_SPEED } from "./ValkyrieBloodMotion";

export const valkyrieBloodDropMaterial = `vec4 valkyrieBloodDrop(vec2 vUV,vec4 vMaterial){
 vec2 p=vUV;float landed=vMaterial.y,phase=vMaterial.z,seed=vMaterial.w;
 // A rounded leading bead pulls a tapered ligament behind it in flight.
 vec2 bead=(p-vec2(.22,0.))/vec2(.65,.70);
 float beadD=(length(bead)-1.)*.65;
 float tailWidth=.055+.26*smoothstep(-.87,.20,p.x);
 float tailD=max(abs(p.y)-tailWidth,max(-.88-p.x,p.x-.25));
 float blend=clamp(.5+.5*(tailD-beadD)/.14,0.,1.);
 float airD=mix(tailD,beadD,blend)-.14*blend*(1.-blend);
 // Impact opens into uneven fingers, then a thicker pool with a fading wet rim.
 float angle=atan(p.y,p.x);
 float r=length(p);
 float fingers=sin(angle*5.+seed*19.)*.10+sin(angle*9.-seed*11.)*.055;
 float bank=.72+fingers*(.45+.55*exp(-phase*5.));
 float groundD=r-bank;
 float d=mix(airD,groundD,landed);
 float aa=max(fwidth(d),.008);
 float a=(1.-smoothstep(-aa,aa,d))*vMaterial.x;
 vec2 local=mix(bead,p/.78,landed);
 float body=sqrt(max(0.,1.-dot(local,local)));
 float absorption=clamp(body*.8+.12,0.,1.);
 vec3 color=mix(vec3(.13,.002,.008),vec3(.66,.019,.037),absorption);
 // Broad coat reflection plus a small bright glint retain volume at native scale.
 vec2 light=p-vec2(.08,.25);
 float coat=exp(-dot(light/vec2(.35,.20),light/vec2(.35,.20))*2.);
 float glint=exp(-dot(light/vec2(.12,.11),light/vec2(.12,.11))*2.);
 float rim=exp(-pow((d+.045)/.025,2.));
 float crown=exp(-pow((r-(.32+.36*phase))/.045,2.))*exp(-phase*5.);
 color+=vec3(.48,.19,.13)*coat*(1.-landed*.5);
 color+=vec3(.72,.52,.42)*glint*(1.-landed*.65);
 color+=vec3(.18,.024,.023)*rim+vec3(.24,.036,.025)*crown*landed;
 color*=1.-landed*.16;
 return vec4(color*a,a);
}`;

export class ValkyrieBloodSpray {
    public readonly mesh: Mesh<MeshGeometry, Shader>;
    private readonly motion = new ValkyrieBloodMotion();
    public readonly drops = this.motion.drops;
    public constructor() {
        const uvs = new Float32Array(BLOOD_DROP_LIMIT * 8);
        const indices = new Uint32Array(BLOOD_DROP_LIMIT * 6);
        for (let i = 0; i < BLOOD_DROP_LIMIT; i++) {
            uvs.set([-1, -1, 1, -1, 1, 1, -1, 1], i * 8);
            const k = i * 4;
            indices.set([k, k + 1, k + 2, k, k + 2, k + 3], i * 6);
        }
        const geometry = new MeshGeometry({ positions: this.motion.positions, uvs, indices });
        geometry.addAttribute("aMaterial", { buffer: this.motion.material, format: "float32x4" });
        const shader = new Shader({
            glProgram: GlProgram.from({
                name: "valkyrie-blood-spray",
                vertex: `#version 300 es
in vec2 aPosition,aUV;in vec4 aMaterial;out vec2 vUV;out vec4 vMaterial,vColor;
uniform mat3 uProjectionMatrix,uWorldTransformMatrix,uTransformMatrix;uniform vec4 uWorldColorAlpha,uColor;
void main(){vUV=aUV;vMaterial=aMaterial;vColor=uColor*uWorldColorAlpha;gl_Position=vec4((uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(aPosition,1.)).xy,0.,1.);}`,
                fragment: `#version 300 es
precision highp float;in vec2 vUV;in vec4 vMaterial,vColor;out vec4 finalColor;
${valkyrieBloodDropMaterial}
void main(){finalColor=valkyrieBloodDrop(vUV,vMaterial)*vColor;}`,
            }),
        });
        this.mesh = new Mesh({ geometry, shader });
        this.mesh.label = "valkyrie-blood-spray";
        this.mesh.eventMode = "none";
        this.mesh.once("destroyed", () => {
            geometry.destroy(true);
            shader.destroy();
            this.drops.length = 0;
        });
    }
    public update(bounds: ValkyrieBloodBounds, gs: GridSettings, now: number, alpha: number, narrowing = 0): void {
        this.motion.update(bounds, gs, now, narrowing);
        this.mesh.geometry.getBuffer("aPosition").update();
        this.mesh.geometry.getBuffer("aMaterial").update();
        this.mesh.visible = true;
        this.mesh.alpha = Math.min(1, alpha * 1.25);
    }
}

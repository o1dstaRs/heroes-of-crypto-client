// Sampled once from the original WebGL water hash. Trigonometric precision varies by GPU,
// so baking its values keeps the same drop trajectories in both shader backends.
const waterDropSeeds = [
    0.24609375, 0.60546875, 0.638671875, 0.234375, 0.75439453125, 0.6484375, 0.9248046875, 0.23046875, 0.458984375,
    0.28125, 0.859375, 0.84375, 0.8359375, 0.052734375, 0.8671875, 0.6396484375, 0.0859375, 0.8751220703125, 0.58984375,
    0.82421875, 0.87109375, 0.87890625, 0.21875, 0.318359375, 0.244140625, 0.37109375, 0.412109375, 0.8203125,
    0.4453125, 0.36328125, 0.7646484375, 0.15625, 0.384765625, 0.72265625, 0.484375, 0.484375, 0.203125, 0.7265625,
    0.4921875, 0.1142578125, 0.703125, 0.43115234375, 0.30078125, 0.1796875, 0.19140625, 0.240234375, 0.564453125,
    0.4140625, 0.626953125, 0.125, 0.3408203125, 0.2734375, 0.0128173828125, 0.37109375, 0.2451171875, 0.5859375,
    0.0859375, 0.31640625, 0.9765625, 0.578125, 0.8984375, 0.935546875, 0.4140625, 0.4326171875, 0.3984375,
    0.3603515625, 0.453125, 0.12109375, 0.8203125, 0.71484375, 0.080078125, 0.359375, 0.599609375, 0.09765625,
    0.64697265625, 0.56640625, 0.0625, 0.75, 0.115234375, 0.33984375, 0.884765625, 0.830078125, 0.9921875, 0.998046875,
    0.78515625, 0.8232421875, 0.11328125, 0.191162109375, 0.06640625, 0.7763671875, 0.45703125, 0.9140625, 0.140625,
    0.328125, 0.87890625, 0.05859375, 0.6572265625, 0.81640625, 0.362548828125, 0.16796875,
]
    .map((seed) => seed.toFixed(9))
    .join(", ");

/** Bounded analytic liquid trajectories: drag in the air, gravity, exact plane contact and secondary splash. */
export const waterShieldSprayFunctions = (backend: "webgl" | "metal"): string => /* glsl */ `
${
    backend === "metal"
        ? `constant float waterSeeds[100] = {${waterDropSeeds}};`
        : `const float waterSeeds[100] = float[100](${waterDropSeeds});`
}
vec4 waterSpray(vec2 p,float age,float ground,float front){
    float body=0.,light=0.,wet=0.;
    for(int i=0;i<48;i++){
        float seed=float(i);
        float h=waterSeeds[i],h2=waterSeeds[i+52];
        float a=seed*2.399963+h*.6;
        vec2 radial=vec2(cos(a),sin(a));
        float major=1.-step(12.,seed);
        float mist=step(34.,seed);
        float delay=.025+h2*.11;
        float t=max(0.,age-delay);
        float floorY=ground+(h2-.5)*.25;
        vec2 start=radial*vec2(.83,.81);
        start.y=min(start.y,floorY-.06);
        vec2 velocity=vec2(radial.x*(1.5+h*1.6),radial.y*.65-.65-h2*.45);
        float drag=.65+mist*.9;
        float gravity=4.6;
        float hit=(-velocity.y+sqrt(velocity.y*velocity.y+2.*gravity*(floorY-start.y)))/gravity;
        float flight=min(t,hit);
        vec2 center=start+vec2(velocity.x*(1.-exp(-drag*flight))/drag,
            velocity.y*flight+.5*gravity*flight*flight);
        vec2 speed=vec2(velocity.x*exp(-drag*flight),velocity.y+gravity*flight);
        float radius=mix(.035,.060,major)*( .75+h*.5)*(1.-mist*.40);
        float stretch=radius+major*.18*exp(-t*7.)+length(speed)*.009;
        vec2 axis=normalize(speed+vec2(.0001,0.));
        vec2 delta=p-center;
        vec2 q=vec2(dot(delta,axis)/stretch,dot(delta,vec2(-axis.y,axis.x))/radius);
        float d=length(q);
        float aa=max(fwidth(d),.12);
        float coverage=1.-smoothstep(1.-aa,1.+aa,d);
        float rim=exp(-pow((d-.73)/.22,2.));
        float spec=exp(-dot(q-vec2(-.25,-.35),q-vec2(-.25,-.35))*9.);
        float flying=smoothstep(delay,delay+.025,age)*(1.-step(hit,t));
        body+=coverage*flying*(.18+major*.10+rim*.26);
        light+=(rim*.18+spec*.70)*coverage*flying;
        // The droplet stops at its own ground contact. Time past contact drives a low elliptical splash.
        float impact=t-hit;
        if(impact>=0.){
            vec2 contact=vec2(start.x+velocity.x*(1.-exp(-drag*hit))/drag,floorY);
            vec2 groundDelta=p-contact;
            float life=1.-smoothstep(.10,.55,impact);
            float ringRadius=.035+impact*(.46+major*.18);
            vec2 ringPoint=groundDelta/vec2(1.,.25);
            float ring=exp(-pow((length(ringPoint)-ringRadius)/max(.016,fwidth(length(ringPoint))),2.));
            float puddle=exp(-dot(groundDelta/vec2(.13,.030),groundDelta/vec2(.13,.030))*1.8);
            wet+=puddle*(1.-smoothstep(.18,.65,impact))*.10;
            body+=ring*life*(.13+major*.10);
            light+=ring*life*.16;
            // Two short outward/upward spurs only on substantial impacts, then settle back to the floor.
            if(i<24){
                for(int j=0;j<2;j++){
                    float side=float(j)*2.-1.;
                    float bounce=min(impact,.25);
                    vec2 secondary=contact+vec2(side*bounce*(.44+h*.45),-bounce*.72+2.9*bounce*bounce);
                    vec2 small=(p-secondary)/vec2(.019+major*.008,.026);
                    float bead=exp(-dot(small,small)*1.8)*(1.-smoothstep(.16,.25,impact));
                    body+=bead*.45;
                    light+=bead*.28;
                }
            }
        }
    }
    float layer=mix(.22,1.,front);
    float alpha=clamp((body+light+wet)*layer,0.,.88);
    vec3 color=mix(vec3(.10,.34,.39),vec3(.83,.97,1.),clamp(light/max(body+light,.001),0.,1.));
    return vec4(color*alpha,alpha);
}`;

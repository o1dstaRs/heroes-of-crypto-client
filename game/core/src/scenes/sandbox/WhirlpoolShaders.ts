// GLSL for the Whirlpool that holds a creature. Dependency-free, so the macOS client can convert the same sources to
// Metal without loading the Pixi effect. Names here must stay clear of Metal's keywords (thread, vertex, half...) and
// of the converter's own `u` and `raster`.

/** The floor mesh spans this many pool radii each way: room past the waterline for the splash and the wet stone. */
export const WHIRLPOOL_MESH_REACH = 1.25;

export const WHIRLPOOL_VERTEX = `#version 300 es
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
out vec4 vColor;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uWorldColorAlpha;
void main(){
    vUV=aUV; vColor=uWorldColorAlpha;
    gl_Position=vec4((uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(aPosition,1.)).xy,0.,1.);
}`;

const NOISE = `
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float wrap(float x,float n){return x-n*floor(x/n);}
// Value noise that repeats every n steps across, so it closes around the pool without a seam.
float ring(vec2 p,float n){
    vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    float a=wrap(i.x,n),b=wrap(i.x+1.,n),c=wrap(i.y,64.),d=wrap(i.y+1.,64.);
    return mix(mix(hash(vec2(a,c)),hash(vec2(b,c)),f.x),mix(hash(vec2(a,d)),hash(vec2(b,d)),f.x),f.y);
}`;

/** The pool on the floor (`uFront` 0), and the water that laps over the creature's feet (`uFront` 1). */
export const WHIRLPOOL_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
// Seconds since the water broke open, in real time.
uniform float uTime;
// 0 is dry stone and 1 the settled pool; then 0 is the settled pool and 1 the last of it gone.
uniform float uOpen;
uniform float uDrain;
// The pool's size against a one-cell creature's, so foam keeps its scale under a large body.
uniform float uScale;
uniform float uFront;
${NOISE}
// Sea-foam lace: 1 on the walls between bubbles, 0 inside them.
float lace(vec2 p,float n){
    vec2 c=floor(p),f=fract(p);
    float near=8.,next=8.;
    for(int y=-1;y<=1;y++){
        for(int x=-1;x<=1;x++){
            vec2 g=vec2(float(x),float(y));
            vec2 id=vec2(wrap(c.x+g.x,n),wrap(c.y+g.y,64.));
            float d=length(g+vec2(hash(id),hash(id+vec2(17.3,41.7)))*.86+.07-f);
            next=min(next,max(near,d));
            near=min(near,d);
        }
    }
    return 1.-smoothstep(.02,.5,next-near);
}
void main(){
    // 1 is the resting waterline.
    vec2 p=(vUV-.5)*${(WHIRLPOOL_MESH_REACH * 2).toFixed(1)};
    float pixel=max(fwidth(p.x),fwidth(p.y));
    float burst=1.-pow(1.-uOpen,3.);
    float swell=burst*(1.+.14*sin(uOpen*3.14159));
    float size=max(.02,swell*(1.-.74*uDrain*uDrain));
    vec2 s=p/size;
    if(uFront>.5&&s.y<0.){finalColor=vec4(0.);return;}
    // The surface sinks into a funnel. Seen across the board, sunken water shows lower on the screen.
    float sink=.36*smoothstep(.1,1.,uOpen)*(1.-smoothstep(.1,.9,uDrain));
    vec2 q=s;
    for(int i=0;i<5;i++) q.y=s.y-sink*exp(-dot(q,q)*5.);
    float r=length(q);
    float turn=atan(q.y,q.x)/6.28318;
    float deep=log(r+.06);
    // Streaks follow the water: around the eye, and in towards it.
    float swirl=turn+deep*.36-uTime*.4-uDrain*uDrain*1.1;
    float inward=deep*1.5+uTime*.85;
    float mids=floor(11.*uScale+.5),fines=floor(24.*uScale+.5),cells=floor(15.*uScale+.5);
    // Detail finer than the screen can hold settles to its average instead of sparkling.
    float grain=pixel/(size*max(r,.02))*.4;
    float broad=ring(vec2(swirl*5.,inward*.8),5.);
    float mid=ring(vec2(swirl*mids+broad*.9,inward*1.5+7.),mids);
    float fine=mix(ring(vec2(swirl*fines+mid*1.2,inward*2.4+3.),fines),.5,smoothstep(.25,.75,grain*fines));
    float bubbles=mix(lace(vec2(swirl*cells+mid*.8,inward*3.3*uScale),cells),.42,smoothstep(.2,.6,grain*cells));
    float edge=1.+(ring(vec2(turn*6.+uTime*.2,uTime*.55),6.)-.5)*.1
        +(ring(vec2(turn*mids-uTime*.5,uTime*.9),mids)-.5)*.09/uScale;
    float body=1.-smoothstep(edge-.03-pixel/size,edge+.5*pixel/size,r);
    float eye=1.-smoothstep(.04,.42,r);
    vec3 ink=vec3(.004,.018,.03);
    vec3 pale=vec3(.3,.66,.7);
    // The far wall of the funnel turns up to the light, the near one away from it.
    float lit=-q.y*exp(-r*r*5.)*3.4;
    vec3 water=mix(vec3(.01,.085,.125),vec3(.045,.29,.35),smoothstep(.3,.78,broad*.55+mid*.45)*.85+.12*smoothstep(.3,1.,r));
    water=mix(water,pale,smoothstep(.6,.9,mid*.6+fine*.4)*.42);
    water*=1.+lit*.85;
    water=mix(water,ink,eye*.94);
    // Foam gathers at the waterline as lace, breaks into streaks, and is dragged down the funnel in threads.
    float lip=smoothstep(edge-.34,edge-.02,r);
    float churn=((1.-uOpen)*.55+uDrain*.25)*smoothstep(.12,.55,r);
    float dense=clamp(lip*(.34+.72*broad)+(mid-.5)*.45+churn,0.,1.);
    float froth=smoothstep(1.-dense,1.34-dense,bubbles*.74+fine*.32);
    // A thread never gets thinner than the screen can draw; it fades instead.
    float width=max(.24,fwidth(mid)*3.5);
    float crest=(1.-smoothstep(0.,width,abs(2.*mid-1.)))*.24/width*(.3+.7*fine)*(.4+.6*broad);
    float white=clamp(froth*.92+crest*smoothstep(.12,.5,r)*.75,0.,1.);
    vec3 foam=mix(vec3(.6,.82,.85),vec3(.88,.97,.97),smoothstep(.25,.75,fine*.6+bubbles*.4));
    vec3 color=mix(water,foam,white*.95);
    // The rim is a lip of raised water, shaded just inside its crest.
    color*=1.-.35*smoothstep(edge-.3,edge-.14,r)*(1.-smoothstep(edge-.14,edge-.03,r))*(1.-white);
    // A glint where a crest faces the fires above the board.
    float spark=fine*mid; spark*=spark;
    color+=foam*spark*spark*2.*smoothstep(.25,.7,r)*(.6+.4*sin(uTime*7.+turn*40.));
    float alpha=body*(.92+.08*white);
    // Outside the waterline: wet stone, and the ring of the opening splash.
    float wet=(1.-smoothstep(-.02,.17,r-edge))*(1.-body)*.5;
    float rush=(length(p)-mix(.25,1.2,burst))/.05;
    float splash=exp(-rush*rush)*(1.-uOpen)*(.25+.55*ring(vec2(turn*14.,uTime*3.),14.))*(1.-body);
    color=color*alpha+(vec3(.003,.014,.02)*wet+pale*1.15*splash)*(1.-alpha);
    alpha+=clamp(wet+splash,0.,1.)*(1.-alpha);
    float life=smoothstep(0.,.1,uOpen)*(1.-smoothstep(.6,1.,uDrain))
        *(1.-smoothstep(${(WHIRLPOOL_MESH_REACH - 0.1).toFixed(2)},${WHIRLPOOL_MESH_REACH.toFixed(2)},length(p)));
    if(uFront>.5) life*=smoothstep(0.,.24,s.y)*body*(.86-.4*eye);
    finalColor=vec4(color*life,alpha*life)*vColor;
}`;

/**
 * The splash in front of the creature: as the pool breaks open a sheet of water stands up along its near rim and
 * throws drops off its crest. Afterwards a stray drop leaps now and then.
 */
export const WHIRLPOOL_SPRAY_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
// Seconds since the splash, and how far it has run (0 to 1).
uniform float uTime;
uniform float uOpen;
uniform float uDrain;
// The pool's half extents, the quad's size and the height of the pool's centre in it, all in cells.
uniform float uWide;
uniform float uTall;
uniform float uSpanX;
uniform float uSpanY;
uniform float uFloor;
${NOISE}
void main(){
    // Cells from the pool's centre; y grows up the screen.
    vec2 p=vec2((vUV.x-.5)*uSpanX,vUV.y*uSpanY-uFloor);
    float rim=max(.05,(1.-pow(1.-uOpen,3.))*(1.+.14*sin(uOpen*3.14159)));
    float rise=sin(3.14159*pow(uOpen,.7));
    float across=clamp(p.x/(uWide*rim),-1.,1.);
    float bow=sqrt(1.-across*across);
    float around=acos(across);
    float shape=ring(vec2(around*3.2+.7,2.),64.)*.75+ring(vec2(around*9.,uTime*5.),64.)*.35;
    float tall=.62*rise*shape*(.25+.75*bow)+.001;
    float up=(p.y+uTall*rim*bow)/tall;
    float strands=ring(vec2(around*26.,up*1.4-uTime*5.),64.);
    float sheet=smoothstep(-.12,.02,up)*(1.-smoothstep(.72+.28*strands,1.04,up))
        *(1.-smoothstep(.93,1.,abs(p.x/(uWide*rim))))*smoothstep(0.,.25,rise);
    float curl=clamp(smoothstep(.45,1.,up)+smoothstep(.5,.85,strands)*.6,0.,1.);
    float a=sheet*(.42+.5*curl);
    vec3 color=mix(vec3(.04,.27,.33),vec3(.82,.95,.96),curl);
    float light=0.;
    // The first sixteen drops belong to the splash; the others keep leaping while the pool turns.
    for(int i=uTime>1.?16:0;i<24;i++){
        float fi=float(i);
        float crown=step(fi,15.5);
        float delay=hash(vec2(fi,8.3));
        float span=mix(.7+.4*hash(vec2(fi,2.1)),.42+.24*delay,crown);
        float beat=mix(uTime/span+delay,(uTime-.06-.14*delay)/span,crown);
        float lap=floor(beat);
        if(crown>.5&&lap!=0.) continue;
        if(crown<.5&&(uTime<.7||hash(vec2(fi,wrap(lap,64.)+3.))>.5)) continue;
        float t=beat-lap;
        lap=wrap(lap,64.);
        float angle=3.14159*(1.03+.94*hash(vec2(fi*1.7,lap*3.1+.5)));
        float reach=mix(.88+.12*hash(vec2(fi,lap+5.)),.62+.14*delay+t*(.42+.16*delay),crown);
        float leap=mix(.14+.18*hash(vec2(fi,lap+7.)),.34+.5*hash(vec2(fi,7.7)),crown);
        vec2 drop=vec2(cos(angle)*uWide*reach,sin(angle)*uTall*reach+leap*4.*t*(1.-t));
        vec2 go=vec2(cos(angle)*uWide*.5*crown-sin(angle)*.2,leap*4.*(1.-2.*t));
        go/=max(length(go),.001);
        vec2 d=p-drop;
        float fat=mix(.018,.034,hash(vec2(fi,lap+9.)))*(1.-.4*t);
        float side=(d.x*go.y-d.y*go.x)/fat;
        float along=dot(d,go)/(fat*(1.2+1.1*crown*abs(1.-2.*t)));
        light+=exp(-side*side-along*along)*smoothstep(0.,.08,t)*(1.-smoothstep(.82,1.,t));
    }
    float bead=clamp(light*1.2,0.,1.);
    color=mix(color,vec3(.86,.97,.98),bead);
    a=max(a,bead)*(1.-smoothstep(0.,.5,uDrain));
    finalColor=vec4(color*a,a)*vColor;
}`;

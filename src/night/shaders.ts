/** Bends a flat map position over the globe. Shared by the ground and the lights. */
const BEND = `
uniform mat4 camera; uniform sampler2D heights; uniform vec4 box; uniform float globe; out vec3 up;
vec2 uvAt(vec2 p){ return vec2((p.x-box.x)/(box.y-box.x),(box.w-p.y)/(box.w-box.z)); }
vec3 bend(vec2 p,float extra){
  float h=texture(heights,uvAt(p)).r; h=h*h*35.+extra;
  float r=length(p),a=r/globe; vec2 d=r>0.?p/r:vec2(0.);
  up=vec3(d.x*sin(a),cos(a),-d.y*sin(a));
  return up*(globe+h)-vec3(0.,globe,0.);
}`;

/** Open sea, and the air between it and the camera. The map and the globe around it share this, so no edge shows. */
const AIR = `
uniform float dawn, zones;
// Behind the grid regions this is the page's own background, so the picture has no border.
#define OPEN mix(vec3(.008,.015,.028),vec3(.0157,.0235,.0510),zones)
vec3 air(vec3 c,float graze,float shine){
  float clear=1.-zones; vec3 haze=mix(vec3(.045,.105,.190),vec3(.30,.20,.20),dawn*.8);
  return mix(c,haze,pow(graze,5.)*.95*clear)+dawn*vec3(.95,.42,.20)*pow(graze,3.)*(.05+shine*.30)*clear;
}`;

export const groundVertex = `#version 300 es
in vec2 at; out vec2 uv; out vec3 place; ${BEND}
void main(){ uv=at; place=bend(vec2(mix(box.x,box.y,at.x),mix(box.w,box.z,at.y)),0.); gl_Position=camera*vec4(place,1.); }`;

/**
 * The ground picture holds sea in its darkest fifth and moonlit land above that, so one grey image
 * carries the coastline, the relief and the snow.
 */
export const groundFragment = `#version 300 es
precision highp float; in vec2 uv; in vec3 place, up; out vec4 color;
uniform sampler2D ground, glow, zonesA, zonesB; uniform vec3 eye; uniform float light, lit; uniform float level[6]; ${AIR}
vec3 three(float t,vec3 a,vec3 b,vec3 c){ return t<.5?mix(a,b,t*2.):mix(b,c,t*2.-1.); }
void main(){
  float v=texture(ground,uv).r, land=smoothstep(.19,.25,v), l=clamp((v-.25)/.75,0.,1.), deep=clamp(v/.18,0.,1.);
  vec3 sea=mix(vec3(.006,.012,.025),vec3(.018,.040,.070),deep*deep);
  vec3 rock=three(pow(l,1.25),vec3(.012,.020,.036),vec3(.115,.165,.245),vec3(.66,.78,.94));
  vec3 c=mix(sea,rock,land);
  vec3 lamp=vec3(1.,.55,.22);
  c+=lamp*texture(glow,uv).r*(.045+land*(.22+l*1.35))*lit*(1.-zones*.8);
  if(zones>.001){
    vec3 A=texture(zonesA,uv).rgb*63.75-32., B=texture(zonesB,uv).rgb*63.75-32.; float d[6]=float[6](A.x,A.y,A.z,B.x,B.y,B.z);
    float inside=0., on=0., line=0.; float w=fwidth(d[0])+fwidth(d[1])+fwidth(d[2])+fwidth(d[3])+fwidth(d[4])+fwidth(d[5])+.6;
    for(int i=0;i<6;i++){ float s=smoothstep(-w*.5,w*.5,d[i]); inside=max(inside,s); on+=s*level[i]; line=max(line,(1.-smoothstep(0.,w*1.15,abs(d[i])))*(.35+.65*level[i])); }
    on=clamp(on,0.,1.);
    vec3 cold=mix(vec3(.020,.031,.051),vec3(.175,.240,.345),pow(l,1.35)), hot=mix(vec3(.150,.060,.016),vec3(1.,.66,.34),pow(l,1.05));
    vec3 region=mix(OPEN+c*.09,mix(sea,mix(cold,hot,on),land),inside);
    c=mix(c,region+mix(vec3(.20,.29,.42),lamp*1.1,on)*line*.6*max(land,.35),zones);
  }
  vec3 look=normalize(place-eye); float graze=clamp(1.-max(0.,dot(-look,up)),0.,1.);
  vec2 e=min(uv,1.-uv); float known=smoothstep(.004,.10,e.x)*smoothstep(.004,.06,e.y);
  color=vec4(air(mix(OPEN,c,known),graze,land*l*known)*light,1.);
}`;

export const skyVertex = `#version 300 es
in vec2 at; out vec2 q; void main(){ q=at*2.-1.; gl_Position=vec4(q,.9999,1.); }`;

export const skyFragment = `#version 300 es
precision highp float; in vec2 q; out vec4 color;
uniform mat4 back; uniform vec3 eye, sun; uniform float globe, time, light, grain; ${AIR}
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float wave(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(hash(vec2(i,1.)),hash(vec2(i+1.,1.)),f); }
void main(){
  vec4 a=back*vec4(q,-1.,1.), b=back*vec4(q,1.,1.); vec3 d=normalize(b.xyz/b.w-a.xyz/a.w), o=vec3(0.,-globe,0.)-eye;
  float t=dot(o,d), alt=sqrt(max(0.,dot(o,o)-t*t))-globe, soft=fwidth(alt); vec3 c=vec3(0.), sea=vec3(0.);
  if(alt<soft){ float s=t-sqrt(max(0.,globe*globe-dot(o,o)+t*t)); vec3 up=(d*s-o)/globe; sea=air(OPEN,clamp(1.-max(0.,dot(-d,up)),0.,1.),0.); }
  if(alt>-soft){
    c=vec3(.004,.006,.013)+vec3(.16,.36,.62)*exp(-alt/11.)*.62+vec3(.05,.15,.25)*exp(-alt/60.)*.50;
    float az=atan(d.x,-d.z)*9., fold=wave(az*.9+time*.012)*1.2+wave(az*2.3-time*.02)*.5, x=az+fold*.55;
    float band=smoothstep(.42,.95,wave(x*.62+11.)*.7+wave(x*1.9-time*.03)*.42), ray=.62+.38*wave(x*22.+time*.10)*wave(x*7.);
    float y=alt-66.-20.*fold, curtain=(y>0.?exp(-y/58.)*(1.-exp(-(y+6.)/9.)):0.)*band*ray+exp(-abs(y)/70.)*band*.10;
    c+=(1.-dawn)*curtain*mix(vec3(.10,.62,.42),vec3(.22,.22,.52),clamp(y/150.,0.,1.))*.50;
    vec2 cell=floor(gl_FragCoord.xy/grain); float s=hash(cell); if(s>.9986) c+=vec3(.75,.85,1.)*pow(hash(cell+7.),3.)*.6*smoothstep(20.,160.,alt)*(1.-dawn*.7);
    float near=max(0.,dot(d,sun)); c+=dawn*(vec3(1.,.52,.24)*exp(-alt/26.)*(.18+1.1*pow(near,24.))+vec3(.42,.22,.34)*exp(-alt/110.)*(.10+.55*pow(near,8.))+vec3(1.,.86,.66)*exp(-alt/9.)*pow(near,240.)*1.6);
    c=mix(c,OPEN,zones);
  }
  c=mix(sea,c,smoothstep(-soft,soft,alt));
  c+=(hash(gl_FragCoord.xy+fract(time))-.5)/255.; color=vec4(c*mix(1.,light,.55),1.);
}`;

export const lightVertex = `#version 300 es
in vec2 at; in vec2 kind; out vec3 tint; uniform float density, focal, time, lit, light; uniform vec3 eye; ${BEND}
void main(){
  vec3 p=bend(at,1.2); gl_Position=camera*vec4(p,1.); float away=length(p-eye), seen=smoothstep(.0,.08,dot(up,normalize(eye-p)));
  gl_PointSize=clamp(kind.x*focal/away,1.1*density,14.*density)*7.;
  float flicker=.88+.12*sin(time*(.8+kind.y*1.7)+kind.y*40.), on=smoothstep(kind.y*.78,kind.y*.78+.22,lit);
  tint=mix(vec3(1.,.56,.22),vec3(1.,.82,.60),fract(kind.y*7.31))*flicker*on*seen*light*(.75+.6*fract(kind.y*3.7));
}`;

export const lightFragment = `#version 300 es
precision highp float; in vec3 tint; out vec4 color;
void main(){ float r=length(gl_PointCoord*2.-1.); if(r>1.) discard; float hot=exp(-r*r*60.); color=vec4(mix(tint,vec3(1.,.93,.80)*length(tint)*.7,hot)*(exp(-r*r*70.)*1.5+exp(-r*r*11.)*.13+pow(1.-r,3.)*.026),1.); }`;

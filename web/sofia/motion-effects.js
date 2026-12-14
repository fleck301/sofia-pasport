export const effect = {
  values: new Float32Array(4),
  shader: `
float id=scene.x,u=scene.y,ink=0.;
float rnd=fract(seed*31.71+pos.z*14.11);
float sideY=p.y*.5+.5;
if(id==1. || id==16.){
  ink=exp(-abs(sideY-u)*24.);
  // Keep the scanner on the same geometry as the resting portrait.
  band=0.;
  light*=1.+.9*ink;
  grain+=ink*.2;
}else if(id==3.){
  // The timeline controls distance to the original portrait, never the scan band.
  band=0.;
  float scatter=fract(seed*13.1);
  float remaining=1.-smoothstep(.16*rnd,.74+.26*rnd,u);
  float angle=seed*9.17+.18*sin(time*.46+seed);
  vec2 offset=vec2(cos(angle),.78*sin(angle));
  float radius=.006+.18*pow(scatter,2.6);
  p+=remaining*radius*offset;
  grain*=1.-.17*remaining;
  light*=mix(1.5,1.25-.62*scatter,remaining)*(1.-smoothstep(.56,.86,p.y));
}else if(id==4.){
  float front=mix(-.68,.68,u);
  ink=exp(-abs(p.x-front)*8.)*step(0.,u)*(1.-step(1.,u));
  light*=1.+ink*1.8;
  grain+=ink*.36;
}else if(id==7.){
  band=0.;
  float progress=(1.-smoothstep(u-.09,u+.09,sideY))*step(.01,u);
  ink=progress*(.3+.6*smoothstep(.4,1.,detail.y));
  light*=.88+progress*.42;
  p.x+=.028*(1.-progress)*sin(flow*.65)*loose;
}else if(id==8.){
  band=0.;
  float thread=smoothstep(.79,.99,detail.y);
  ink=thread*(.38+.34*u);
  p.x+=.032*thread*sin(flow*.55);
  light+=.35*ink;
}else if(id==9.){
  band=0.;
  float subset=smoothstep(.84,.98,detail.y);
  if(u==1.){
    ink=subset*.72;
    p.x+=.014*subset*sin(flow*.8);
  }else if(u==2.){
    ink=subset*.85;
    p*=1.-.018*subset;
    p.x-=.08*max(p.x,0.)*loose;
  }
  // Only a small strand leaves the silhouette. Travel reverses for a saved takeaway.
  float age=(time-scene.z)*.5;
  if(scene.w!=0. && age>0. && age<1.){
    float t=clamp(age*1.53-rnd*.53,0.,1.);
    float travel=scene.w>0.?t:1.-t;
    float strand=subset*smoothstep(.02,.20,pos.x);
    float fade=smoothstep(.0,.16,t)*(1.-smoothstep(.76,1.,t));
    p.x+=.53*strand*travel;
    p.y=mix(p.y,.09+.07*sin(travel*5.+pos.y)+.04*sin(seed),strand*travel);
    light*=1.-strand*(1.-fade)*smoothstep(.57,.93,travel);
    ink+=strand*fade;
  }
  light+=ink*.6;
}
vec3 sectionTint=contrast>2.5?vec3(.31,.085,.83):vec3(.72,.51,1.);
if(id==16.)sectionTint=contrast>2.5?vec3(206.,40.,40.)/255.:vec3(255.,89.,89.)/255.;
color=mix(color,sectionTint,clamp(ink,0.,1.));
`,
};

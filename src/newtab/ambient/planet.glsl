#version 300 es
precision highp float;

uniform sampler2D uDay, uNight, uClouds, uWater;
uniform mat3 uBasis;
uniform vec2 uResolution, uCenter;
uniform vec3 uSun;
uniform float uRadius, uDistance, uOrbit;
out vec4 fragment;
const float PI = 3.14159265;

vec2 globeUV(vec3 normal) {
  return vec2(.5 + atan(normal.x, normal.z)/(2.*PI), .5 - asin(clamp(normal.y,-1.,1.))/PI);
}

// Break up the cloud edges at scales smaller than a texture sample.
float grain(vec2 p) {
  vec3 q = fract(p.xyx*.1031);
  q += dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
vec3 surface(vec3 n, vec3 eye, float mu, float light) {
  vec3 world = uBasis*n;
  vec2 uv = globeUV(world);
  // Explicit LOD avoids a dark seam where longitude wraps by an entire map.
  float lod = max(0., log2(580. / (uRadius * max(.065, mu))) + uOrbit * .36);
  vec3 base = textureLod(uDay, uv, lod).rgb;
  float water = textureLod(uWater, uv, lod).r;
  vec3 sea = vec3(.019,.105,.215) + base * vec3(.23,.61,.78);
  vec3 ground = mix(base * vec3(1.04,1.02,1.05), sea, water);
  float day = smoothstep(-.14,.22,light);
  float incident = sqrt(max(.0,light));
  vec3 halfVector = normalize(eye+uSun);
  float glint = max(0.,dot(halfVector,n));
  vec3 reflection = vec3(1.,.85,.65) * (pow(glint,95.)*.64 + pow(glint,12.)*.12);
  vec3 direct = (ground * (.38 + incident * .99) + reflection * water) * day;
  vec3 shadow = vec3(.009,.021,.051) + ground * vec3(.043,.085,.17);

  // Independent cloud shell, slightly above the ground, with displaced shadows.
  vec2 high = globeUV(normalize(uBasis * (n + eye * (.0012 / max(.16,mu)))));
  float cloud = textureLod(uClouds, high, lod).r;
  float detail = grain(floor(high*vec2(31500.,15750.)))-.5;
  float billow = textureLod(uClouds, high*vec2(8.,4.), lod+.5).r;
  cloud = clamp(cloud + (.68*detail+.79*(billow-.28))*cloud*(1.-cloud),0.,1.);
  float shade = textureLod(uClouds, globeUV(normalize(world + uBasis*uSun*.003)), lod+.52).r;
  vec3 terrain = direct * (1.-.58*shade) + shadow;
  terrain *= mix(vec3(.48,.66,.94),vec3(1.), uOrbit);
  vec3 vapor = mix(vec3(.086,.148,.24), mix(vec3(.52,.59,.76), vec3(.94,.976,1.),smoothstep(.0,.37,light))*(.48+.61*incident), day);
  vec3 color = mix(terrain,vapor, pow(cloud,1.12)*.9);

  // Black Marble is radiance data. Two broader mip levels provide city bloom.
  float street = textureLod(uNight, uv, max(0.,lod-.5)).r;
  street *= mix(1.+detail*.68,1., uOrbit);
  float glow = textureLod(uNight, uv, lod+2.).r*.65 + textureLod(uNight, uv, lod+4.).r*.43;
  vec3 lamps = pow(max(.0,street-.013),.68)*vec3(1.49,.91,.46) + street*street*vec3(.4,.57,.68);
  lamps += vec3(.91,.34,.08)*glow;
  color += lamps * (1.-.62*cloud) * (1.-smoothstep(-.2,.05,light)) * smoothstep(.0,.21,mu);
  return color;
}

void main() {
  vec2 xy = vec2(gl_FragCoord.x,uResolution.y-gl_FragCoord.y);
  vec2 p = (xy - uCenter)*vec2(1.,-1.)/uRadius;
  float edge = length(p)-1.;
  float f = sqrt(uDistance*uDistance-1.);
  // Solve the near intersection of a perspective camera ray and a unit sphere.
  vec3 ray = vec3(p,-f);
  float t = (uDistance*f - f*sqrt(max(0.,1.-dot(p,p)))) / dot(ray,ray);
  vec3 n = normalize(vec3(0.,0.,uDistance)+ray*t);
  vec3 eye = -normalize(ray);
  float mu = max(.0,dot(n,eye));
  float light = dot(n,uSun);
  float day = smoothstep(-.42,.43,light);
  float coverage = 1.-smoothstep(-.65,.65,edge*uRadius);

  float spread = mix(1.6,.83,uOrbit);
  float height = abs(edge)*spread;
  vec3 deep = mix(vec3(.02,.088,.245),vec3(.042,.38,.94),day);
  vec3 rim = mix(vec3(.18,.45,.92),vec3(.59,.83,1.),day);
  vec3 atmosphere = deep * (exp(-height*44.)*.66+exp(-height*12.)*.18);
  atmosphere += rim*exp(-height*220.)*.74;
  atmosphere *= mix(.74,1.,uOrbit);
  float opacity = coverage;
  vec3 color = vec3(0.);
  if(coverage>0.){
    color = surface(n,eye,mu,light);
    color += vec3(.04,.25,.53)*(1.-mu)*(1.-mu)*day;
    color *= 1.-.25*smoothstep(.74,1.,xy.y/uResolution.y)*(1.-uOrbit);
  }
  color *= coverage;
  color += atmosphere;

  color += (grain(xy)-.5)*.012;
  opacity = max(opacity,max(color.r,max(color.g,color.b)));
  fragment = vec4(color,min(1.,opacity));
}

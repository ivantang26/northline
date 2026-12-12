import * as THREE from 'three';
import { rand, curve, fract, uniform } from '../math.mjs';
import { light, glow, surface, dome, particles, flock, basis } from '../drawing.mjs';

// III. The sky and the lake share the same angular mapping and sun direction.
const dawnShader = `
  uniform sampler2D uDawn;
  uniform float uSun;
  vec3 domeCol(vec3 dir, float sunK){
    float el = asin(clamp(dir.y,-1.,1.)), az = atan(dir.x,dir.z);
    float v = clamp((el-radians(-6.))/radians(34.),0.,1.);
    float u = .5 + az/2.3;
    u = .15 + .7*abs(fract(u*.5)*2.-1.);
    vec3 img = texture2D(uDawn, vec2(u,mix(.6,.95,v))).rgb;
    img = mix(img, vec3(.30,.29,.31),smoothstep(radians(24.),radians(55.),el));
    vec3 sunDir = normalize(vec3(0.,mix(-.02,.06,uSun),1.));
    float s = max(dot(dir,sunDir),0.);
    img += vec3(1.,.97,.92)*(pow(s,900.)*1.6*sunK+pow(s,60.)*.25+pow(s,8.)*.1)*mix(.55,1.,uSun);
    return img*mix(.78,1.,uSun);
  }`;

export function buildDawn(stage) {
  const { assets, viewport } = stage.ctx;
  const { scene, camera } = stage;
  const sun = uniform(0), uniforms = { uDawn: uniform(assets.dawn), uSun: sun };
  dome(stage, 1500, dawnShader + `
    void main(){
      gl_FragColor = vec4(domeCol(normalize(vWorld-cameraPosition),1.),1.);
    }`, uniforms);
  const lake = surface(stage, new THREE.PlaneGeometry(4000, 4000), dawnShader + `
    uniform sampler2D uCloud;
    void main(){
      vec2 xz = vWorld.xz;
      float n1 = texture2D(uCloud,xz*.004).r;
      float n2 = texture2D(uCloud,xz*.021+.3).r;
      float n3 = texture2D(uCloud,xz*.09).r;
      vec3 base = mix(vec3(.43,.43,.46),vec3(.78,.78,.80),n1*.6+n2*.4);
      float cracks = (1.-smoothstep(0.,.02,abs(n2-.52)))*.5
                   + (1.-smoothstep(0.,.015,abs(n3-.5)))*.25;
      base = mix(base,vec3(.93,.94,.96),cracks);
      float d = distance(cameraPosition,vWorld);
      vec3 V = normalize(vWorld-cameraPosition), col;
      if(cameraPosition.y > 0.){
        vec3 R = reflect(V,vec3(0.,1.,0.)) + vec3(n2-.5,n3-.5,n1-.5)*.035;
        vec3 reflection = domeCol(normalize(R),0.);
        float fresnel = .25+.75*pow(1.-max(-V.y,0.),5.);
        col = mix(base,reflection,fresnel*.8);
        vec3 edge = domeCol(normalize(vec3(V.x,-.012,V.z)),0.);
        col = mix(col,edge,smoothstep(250.,1400.,d));
      } else {
        col = mix(vec3(.16,.155,.165),vec3(.72,.72,.75)*(.7+.5*n2),pow(max(V.y,0.),1.2));
        col += vec3(.93,.94,.96)*cracks*.65;
        col = mix(col,vec3(.12,.115,.125),smoothstep(10.,120.,d));
      }
      gl_FragColor = vec4(col,1.);
    }`, { ...uniforms, uCloud: uniform(assets.sky) }, { side: THREE.DoubleSide });
  lake.rotation.x = -Math.PI / 2;
  const volume = new THREE.Mesh(new THREE.BoxGeometry(600, 300, 600),
    new THREE.MeshBasicMaterial({ color: 0x121113, side: THREE.BackSide }));
  volume.position.y = -150.5;
  scene.add(volume, new THREE.HemisphereLight(0xf2efe9, 0x6a6770, 2.2));
  light(stage, 0xfff5e6, 1.5, 0, .4, 1);

  const crystals = particles(stage, 5000, [40, -30, -.5, -40, 60], [.02, .07], .5);
  const snow = particles(stage, 2500, [60, -2, 70, -40, 80], [.05, .14], .45, .6, 1.2, 40);
  stage.shot.flights.forEach((coords, index) => {
    const path = curve(coords, true), lap = rand(55, 70), b = basis();
    const mesh = flock(stage, 'goose', 11, .14, 10);
    stage.tick.push(time => {
      const u = fract(time / lap + index * .5);
      path.getPointAt(u, b.p);
      path.getTangentAt(u, b.x);
      b.orient();
      for (let i = 0; i < 11; ++i) {
        const rank = Math.ceil(i / 2);
        b.place(mesh, i, 1.55, rank * (i % 2 ? 1.6 : -1.6), 0, -rank * 1.5);
      }
      mesh.instanceMatrix.needsUpdate = true;
    });
  });
  const flare = glow(stage, 430, 430, `
    uniform float uSun;
    void main(){
      vec2 p = 2.*(vUv-.5);
      float a = atan(p.y,p.x), r = length(p);
      float rays = pow(.5+.5*sin(a*18.+uTime*.05)*sin(a*29.-uTime*.04+2.),4.);
      float g = ((1.-smoothstep(0.,1.,r))*rays*.35+(1.-smoothstep(0.,.5,r))*.15)*mix(.4,1.,uSun);
      gl_FragColor = vec4(vec3(1.,.97,.92)*g*.8,1.);
    }`, { uSun: sun });
  stage.tick.push((time, p) => {
    volume.material.color.setHex(stage.ctx.film ? 0x59565a : 0x121113);
    sun.value = THREE.MathUtils.smoothstep(p, 0, .7);
    flare.position.set(0, -.02 + sun.value * .08, 1).setLength(1400).add(camera.position);
    flare.visible = camera.position.y > 0;
    snow.points.visible = camera.position.y > -2;
    crystals.points.geometry.setDrawRange(0, viewport.phone ? 2500 : 5000);
    snow.points.geometry.setDrawRange(0, viewport.phone ? 1250 : 2500);
  });
}

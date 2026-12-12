import * as THREE from 'three';
import { random, rand, spread, v3, repeat, uniform } from './math.mjs';

// Shared drawing primitives
const worldVertex = `
  varying vec2 vUv;
  varying vec3 vWorld;
  void main(){
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;
export function surface(stage, geometry, fragment, uniforms = {}, options = {}) {
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: stage.ctx.clock, ...uniforms },
    vertexShader: worldVertex,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vWorld;
      uniform float uTime;
      ${fragment}`,
    ...options
  });
  const mesh = new THREE.Mesh(geometry, material);
  stage.scene.add(mesh);
  return mesh;
}
export function dome(stage, radius, shader, uniforms, transparent = false) {
  const sphere = surface(stage, new THREE.SphereGeometry(radius, 64, 32), shader,
    uniforms, { side: THREE.BackSide, depthWrite: false, transparent });
  sphere.renderOrder = transparent ? -9 : -10;
  stage.tick.push(() => sphere.position.copy(stage.camera.position));
  return sphere;
}
export function light(stage, color, intensity, x, y, z) {
  const source = new THREE.DirectionalLight(color, intensity);
  source.position.set(x, y, z);
  stage.scene.add(source);
}
export function glow(stage, width, height, shader, uniforms, face = true) {
  const mesh = surface(stage, new THREE.PlaneGeometry(width, height), shader, uniforms,
    { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  mesh.material.forceSinglePass = true;
  if (face) stage.tick.push(() => mesh.quaternion.copy(stage.camera.quaternion));
  return mesh;
}

// Each flock shares the original vertex data but has a distinct phase stream.
export function flock(stage, name, count, amp, frequency, emissive = 0) {
  const { geo, map } = stage.ctx.assets[name];
  const geometry = new THREE.BufferGeometry().setIndex(geo.index);
  for (const [key, attr] of Object.entries(geo.attributes)) geometry.setAttribute(key, attr);
  geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(
    new Float32Array(repeat(count, () => rand(0, 100))), 1));
  const material = new THREE.MeshLambertMaterial({ map, emissive, side: THREE.DoubleSide, fog: true });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uTime: stage.ctx.clock, uFlapFreq: uniform(frequency), uFlapAmp: uniform(amp) });
    shader.vertexShader = `
      attribute float aPhase;
      uniform float uTime, uFlapFreq, uFlapAmp;
    ` + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float wTip = pow(clamp(abs(position.z)/.5,0.,1.),1.5);
      float fl = sin(uTime*uFlapFreq*(.85+.3*fract(aPhase*.37)) + aPhase);
      transformed.y += uFlapAmp*wTip*fl;
      transformed.z *= 1. - .08*wTip*max(fl,0.);
    `);
  };
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  stage.scene.add(mesh);
  return mesh;
}

export function basis() {
  const up = v3(0, 1, 0);
  const x = v3(), y = v3(), z = v3(), p = v3(), matrix = new THREE.Matrix4();
  return {
    x, y, z, p,
    orient() {
      x.normalize();
      z.crossVectors(x, up).normalize();
      y.crossVectors(z, x);
    },
    place(mesh, index, scale, across, vertical, forward) {
      matrix.makeBasis(x, y, z).multiplyScalar(scale);
      const m = matrix.elements;
      m[12] = p.x + across*z.x + vertical*y.x + forward*x.x;
      m[13] = p.y + across*z.y + vertical*y.y + forward*x.y;
      m[14] = p.z + across*z.z + vertical*y.z + forward*x.z;
      m[15] = 1;
      mesh.setMatrixAt(index, matrix);
    }
  };
}

export function particles(stage, count, bounds, sizes, opacity, soft = .6, fall = 0, wrap = 0) {
  const [x, bottom, top, near, far] = bounds;
  const geometry = new THREE.BufferGeometry();
  const xyz = new Float32Array(count * 3), size = new Float32Array(count), seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    xyz.set([spread(x), rand(bottom, top), rand(near, far)], i * 3);
    size[i] = rand(...sizes);
    seed[i] = random();
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const fade = uniform(opacity);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uSize: uniform(1), uTime: stage.ctx.clock, uScale: stage.ctx.pixelScale, uFall: uniform(fall),
      uWrap: uniform(wrap || top - bottom), uMid: uniform((bottom + top) * .5),
      uSoft: uniform(soft), uOpacity: fade
    },
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: true,
    vertexShader: `
      #include <fog_pars_vertex>
      attribute float aSize, aSeed;
      uniform float uSize, uTime, uScale, uFall, uWrap, uMid;
      void main(){
        vec3 p = position;
        if(uFall > 0.){
          p.y = mod(p.y-uMid+uWrap*.5-uTime*uFall*(.4+.6*aSeed),uWrap)+uMid-uWrap*.5;
          p.x += sin(uTime*.3+aSeed*6.283185)*.25*uFall;
        }
        vec4 mvPosition = modelViewMatrix * vec4(p,1.);
        gl_PointSize = uSize*aSize*uScale / max(.001,-mvPosition.z);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      uniform float uSoft, uOpacity;
      void main(){
        float disc = 1.-smoothstep(1.-uSoft,1.,length(gl_PointCoord-.5)*2.);
        gl_FragColor = vec4(1.,1.,1.,disc*uOpacity);
        #include <fog_fragment>
      }`
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  stage.scene.add(points);
  return { points, fade };
}

export function gradientSky(stage, colors, direction, power) {
  const [mid, top, bottom, halo] = colors.map(hex => uniform(new THREE.Color(hex)));
  dome(stage, 900, `
    uniform vec3 mid, top, bottom, halo, source;
    uniform float exponent;
    void main(){
      vec3 dir = normalize(vWorld-cameraPosition);
      vec3 col = mix(mid,top,clamp(dir.y/.8,0.,1.));
      col = mix(col,bottom,clamp(-dir.y/.6,0.,1.));
      col += halo*pow(max(dot(dir,source),0.),exponent);
      gl_FragColor = vec4(col,1.);
    }`, { mid, top, bottom, halo, source: uniform(v3(...direction).normalize()), exponent: uniform(power) });
}

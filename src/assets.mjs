import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { gsap } from 'gsap';
import { $ } from './dom.mjs';

const urls = {
  sky: './assets/sky.webp',
  moon: './assets/moon.webp',
  dawn: './assets/dawn.webp',
  crystals: './assets/crystals.webp',
  vortex: './assets/goose-vortex.glb',
  goose: './assets/goose-low.glb',
  bunting: './assets/bunting.glb',
  owl: './assets/owl.glb',
};

function meter(progress) {
  const p = Math.round(progress * 100);
  $('#arc').style.strokeDashoffset = (1 - progress) * 301.6;
  $('#percent').textContent = p + '%';
  $('#percent').setAttribute('aria-valuenow', p);
}

function prepareBird(gltf, owl) {
  gltf.scene.updateMatrixWorld(true);
  let mesh;
  gltf.scene.traverse(node => { if (node.isMesh) mesh = node; });
  const geo = mesh.geometry;
  for (const [name, attr] of Object.entries(geo.attributes)) {
    const data = new Float32Array(attr.count * attr.itemSize);
    // InterleavedBufferAttribute in r160 exposes only the individual accessors.
    const components = ['getX', 'getY', 'getZ', 'getW'];
    for (let i = 0, k = 0; i < attr.count; i++) {
      for (let j = 0; j < attr.itemSize; j++) {
        data[k++] = attr.getComponent ? attr.getComponent(i, j) : attr[components[j]](i);
      }
    }
    geo.setAttribute(name, new THREE.BufferAttribute(data, attr.itemSize));
  }
  geo.applyMatrix4(mesh.matrixWorld);
  if (owl) geo.rotateX(Math.PI / 2).rotateY(Math.PI / 2);
  geo.center();
  geo.computeBoundingBox();
  const scale = 1 / (geo.boundingBox.max.z - geo.boundingBox.min.z);
  geo.scale(scale, scale, scale);
  geo.computeVertexNormals();
  const map = mesh.material.map;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return { geo, map };
}

export async function loadAssets() {
  const images = new THREE.TextureLoader();
  const models = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const items = Object.entries(urls);
  const counter = { value: 0 };
  let loaded = 0;
  const result = await Promise.all(items.map(async ([key, url]) => {
    let asset;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        if (url.endsWith('.glb')) {
          asset = prepareBird(await models.loadAsync(url), key === 'owl');
        } else {
          asset = await images.loadAsync(url);
          asset.colorSpace = THREE.SRGBColorSpace;
          asset.anisotropy = 4;
          if (key === 'sky' || key === 'dawn') asset.wrapS = THREE.MirroredRepeatWrapping;
          if (key === 'sky') asset.wrapT = THREE.MirroredRepeatWrapping;
        }
        break;
      } catch (error) {
        if (attempt === 2) throw error;
        await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)));
      }
    }
    gsap.to(counter, {
      value: ++loaded / items.length, duration: .6, ease: 'power2.out',
      overwrite: true, onUpdate: () => meter(counter.value)
    });
    return [key, asset];
  }));
  return Object.fromEntries(result);
}

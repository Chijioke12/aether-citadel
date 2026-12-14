import * as THREE from 'three';

export function isNativeKaiOS() {
  try {
    if (/KAIOS/i.test(navigator.userAgent || '')) return true;
    if (window.innerWidth <= 360 && window.innerHeight <= 420) return true;
    return false;
  } catch {
    return false;
  }
}

export function isMobileGpu() {
  try {
    if (isNativeKaiOS()) return true;
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
      navigator.userAgent || '',
    );
  } catch {
    return false;
  }
}

export function detectSoftwareWebGLFromContext(gl) {
  try {
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

/**
 * WebGL1 & WebGL2 compatible stepped cel-shading gradient map using RGBAFormat
 * (RedFormat is WebGL2-only and fails on KaiOS 2.5 / Firefox 48 WebGL1).
 */
export function createCelGradientTexture(steps = [72, 138, 208, 255]) {
  const data = new Uint8Array(steps.length * 4);
  for (let i = 0; i < steps.length; i++) {
    const v = steps[i];
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function createCelMaterial(color, gradientMap, options = {}) {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap,
    vertexColors: options.vertexColors ?? false,
    emissive: options.emissive ?? 0x000000,
    emissiveIntensity: options.emissiveIntensity ?? 0,
    side: options.side ?? THREE.FrontSide,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
  });
}

export function createOutlineMaterial(color = 0x0b1020) {
  return new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
  });
}

export function createCelSkyDome() {
  const geo = new THREE.SphereGeometry(420, 14, 10);
  const posAttr = geo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;

  const sunGeo = new THREE.CircleGeometry(28, 16);
  const sunMat = new THREE.MeshBasicMaterial({
    color: 0xfff3d6,
    fog: false,
    depthWrite: false,
  });
  const sunDisc = new THREE.Mesh(sunGeo, sunMat);
  sunDisc.position.set(55, 85, -340);
  sunDisc.renderOrder = -9;

  const haloGeo = new THREE.RingGeometry(33, 39, 18);
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xfde68a,
    transparent: true,
    opacity: 0.45,
    fog: false,
    depthWrite: false,
  });
  const sunHalo = new THREE.Mesh(haloGeo, haloMat);
  sunHalo.position.set(55, 85, -342);
  sunHalo.renderOrder = -9;

  const topColor = new THREE.Color();
  const horizonColor = new THREE.Color();
  const midColor = new THREE.Color();
  const tmpColor = new THREE.Color();

  const updateThemeColors = (topHex, horizonHex, sunHex) => {
    topColor.set(topHex);
    horizonColor.set(horizonHex);
    midColor.copy(topColor).lerp(horizonColor, 0.55);

    const colorAttr = geo.attributes.color;
    for (let i = 0; i < posAttr.count; i++) {
      const y = posAttr.getY(i);
      const t = THREE.MathUtils.clamp((y + 40) / 360, 0, 1);
      const stepped = Math.round(t * 7) / 7;
      if (stepped < 0.45) {
        tmpColor.copy(horizonColor).lerp(midColor, stepped / 0.45);
      } else {
        tmpColor.copy(midColor).lerp(topColor, (stepped - 0.45) / 0.55);
      }
      colorAttr.setXYZ(i, tmpColor.r, tmpColor.g, tmpColor.b);
    }
    colorAttr.needsUpdate = true;

    sunMat.color.set(sunHex);
    haloMat.color.set(horizonHex);
  };

  return { mesh, sunDisc, sunHalo, updateThemeColors };
}

export function createContactShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(8, 12, 24, 0.72)');
  grad.addColorStop(0.55, 'rgba(8, 12, 24, 0.42)');
  grad.addColorStop(1, 'rgba(8, 12, 24, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

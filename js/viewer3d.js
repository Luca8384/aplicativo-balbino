/**
 * Motor 3D PBR de Estúdio (Escala Física Real 1:1) — Marcenaria do Balbino
 * Extraído e adaptado de referencia-3d.html:
 * - RoundedBoxGeometry(lenM, thkM, widM, 4, bevelRadius) em escala real 1:1 (metros)
 * - RoomEnvironment + PMREMGenerator, ACESFilmicToneMapping (1.06) e PCFSoftShadowMap (4 luzes + ShadowMaterial)
 * - MeshPhysicalMaterial Acetinado (satin) com shader onBeforeCompile sutil nas laterais (edgeShade)
 * - Auto-enquadramento dinâmico da câmera para qualquer medida + OrbitControls sem travar a rolagem vertical
 */

import { STANDARD_THICKNESS_CM } from './calculations.js';

const SATIN_FINISH = {
  roughness: 0.54,
  metalness: 0.02,
  clearcoat: 0.28,
  clearcoatRoughness: 0.34,
  envMapIntensity: 0.9,
  proceduralBumpScale: 0.0032,
  imageBumpScale: 0.0015
};

// Espécies procedurais PBR da referência (fallback quando a madeira não possui imagem própria)
const WOOD_SPECIES = [
  {
    id: 'freijo',
    base: [168, 114, 62],
    dark: [96, 58, 28],
    light: [198, 146, 88],
    pore: [62, 36, 16],
    grainFreq: 18,
    warp: 2.6,
    poreDensity: 0.55,
    knots: 0,
    seed: 11
  },
  {
    id: 'carvalho',
    base: [188, 146, 94],
    dark: [130, 92, 50],
    light: [214, 176, 124],
    pore: [98, 66, 32],
    grainFreq: 22,
    warp: 2.1,
    poreDensity: 0.72,
    knots: 0,
    seed: 23
  },
  {
    id: 'nogueira',
    base: [94, 60, 39],
    dark: [46, 26, 16],
    light: [128, 88, 58],
    pore: [30, 16, 10],
    grainFreq: 16,
    warp: 3.1,
    poreDensity: 0.62,
    knots: 0,
    seed: 37
  },
  {
    id: 'mogno',
    base: [126, 52, 32],
    dark: [74, 24, 14],
    light: [158, 76, 48],
    pore: [52, 16, 10],
    grainFreq: 24,
    warp: 1.7,
    poreDensity: 0.5,
    knots: 0,
    seed: 49
  },
  {
    id: 'cerejeira',
    base: [176, 104, 64],
    dark: [122, 64, 34],
    light: [204, 134, 90],
    pore: [92, 46, 24],
    grainFreq: 20,
    warp: 1.9,
    poreDensity: 0.4,
    knots: 0,
    seed: 61
  },
  {
    id: 'pinus',
    base: [224, 194, 146],
    dark: [176, 136, 86],
    light: [240, 218, 178],
    pore: [152, 112, 66],
    grainFreq: 14,
    warp: 2.8,
    poreDensity: 0.25,
    knots: 3,
    seed: 73
  },
  {
    id: 'cumaru',
    base: [148, 102, 54],
    dark: [94, 60, 28],
    light: [178, 132, 76],
    pore: [72, 44, 18],
    grainFreq: 26,
    warp: 1.6,
    poreDensity: 0.65,
    knots: 0,
    seed: 89
  },
  {
    id: 'ebano',
    base: [46, 34, 28],
    dark: [20, 14, 12],
    light: [74, 54, 42],
    pore: [12, 8, 6],
    grainFreq: 28,
    warp: 1.4,
    poreDensity: 0.78,
    knots: 0,
    seed: 103
  },
  {
    id: 'mdf_branco',
    base: [241, 245, 249],
    dark: [229, 234, 240],
    light: [252, 253, 255],
    pore: [215, 222, 230],
    grainFreq: 6,
    warp: 0.25,
    poreDensity: 0.04,
    knots: 0,
    seed: 131
  },
  {
    id: 'mdf_grafite',
    base: [63, 63, 70],
    dark: [46, 46, 52],
    light: [80, 80, 88],
    pore: [34, 34, 38],
    grainFreq: 6,
    warp: 0.25,
    poreDensity: 0.04,
    knots: 0,
    seed: 149
  }
];

const PRESET_TO_SPECIES_ID = {
  angelim: 'cerejeira',
  cedro: 'mogno',
  freijo: 'freijo',
  ipe: 'ebano',
  cumaru: 'cumaru',
  pinus: 'pinus',
  nogueira: 'nogueira',
  carvalho: 'carvalho',
  mdf_branco: 'mdf_branco',
  mdf_grafite: 'mdf_grafite'
};

function hash2D(ix, iy, seed) {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x, y, seed, octaves = 4) {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * valueNoise(x * freq, y * freq, seed + i * 17);
    freq *= 2.02;
    amp *= 0.5;
  }
  return value;
}

function lerpNum(a, b, t) {
  return a + (b - a) * t;
}

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

export class WoodPlankViewer3D {
  constructor(containerEl) {
    this.container = containerEl;
    this.THREE = null;
    this.RoundedBoxGeometry = null;
    this.ready = false;
    this.isPaused = false;
    this.webglSupported = true;
    this.rafId = null;

    // Medidas em centímetros (convertidas 1:1 para metros na geometria)
    this.lengthCm = 150;
    this.widthCm = 60;
    this.thicknessCm = STANDARD_THICKNESS_CM;

    this.currentWoodKey = null;
    this._pendingWood = null;
    this._loadToken = 0;
    this.isCustomImageTexture = false;

    this.proceduralCache = new Map();
    this.imageTextureCache = new Map();

    // Auto-enquadramento, giro automático vitrine e reset suave ao ângulo diagonal 3/4 de estúdio
    this.targetCamDistance = 2.15;
    this._isResettingCamera = false;
    this._userInteracting = false;
    this.autoRotateTimer = null;

    this._initAsync();
  }

  async _initAsync() {
    if (!this.container) return;

    try {
      const [THREE, orbitMod, roundedMod, envMod] = await Promise.all([
        import('three'),
        import('three/addons/controls/OrbitControls.js'),
        import('three/addons/geometries/RoundedBoxGeometry.js'),
        import('three/addons/environments/RoomEnvironment.js')
      ]);

      this.THREE = THREE;
      const { OrbitControls } = orbitMod;
      this.RoundedBoxGeometry = roundedMod.RoundedBoxGeometry;
      const { RoomEnvironment } = envMod;

      const width = Math.max(1, this.container.clientWidth || 360);
      const height = Math.max(1, this.container.clientHeight || 264);

      this.scene = new THREE.Scene();

      this.camera = new THREE.PerspectiveCamera(36, width / height, 0.02, 60);

      // Direção diagonal 3/4 exata de referencia-3d.html: (1.55, 1.02 - 0.02, 1.68) em relação ao alvo (0, 0.02, 0)
      this.defaultTarget = new THREE.Vector3(0, 0.02, 0);
      this.studioDir = new THREE.Vector3(1.55, 1.0, 1.68).normalize();

      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance'
      });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(width, height, false);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.06;
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;

      this.container.innerHTML = '';
      const canvas = this.renderer.domElement;
      canvas.style.width = '100%';
      canvas.style.maxWidth = '100%';
      canvas.style.height = '100%';
      canvas.style.display = 'block';
      this.container.appendChild(canvas);

      // Ambiente de estúdio (PMREM + RoomEnvironment) idêntico à referência
      const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      const envTexture = pmremGenerator.fromScene(roomEnv, 0.04).texture;
      this.scene.environment = envTexture;
      roomEnv.dispose?.();
      pmremGenerator.dispose();

      // OrbitControls 360° livres (horizontal + vertical) com efeito vitrine suave e sem travar o scroll
      this.controls = new OrbitControls(this.camera, canvas);
      this.controls.enableRotate = true;
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.06;
      this.controls.enableZoom = false;
      this.controls.enablePan = false;
      this.controls.minDistance = 0.25;
      this.controls.maxDistance = 25;
      this.controls.minAzimuthAngle = -Infinity;
      this.controls.maxAzimuthAngle = Infinity;
      this.controls.minPolarAngle = 0.08;
      this.controls.maxPolarAngle = Math.PI - 0.08;
      this.controls.autoRotate = true;
      this.controls.autoRotateSpeed = 1.5;
      this.controls.target.copy(this.defaultTarget);

      // Importante: OrbitControls define touchAction='none' no construtor; restauramos pan-y logo após
      canvas.style.setProperty('touch-action', 'pan-y', 'important');
      this._setupAutoRotateInteractionHandlers();

      this._setupLightsAndShadowFloor();
      this._setupPbrMaterial();
      this._rebuildPlankGeometry();

      // Posiciona câmera inicial já auto-enquadrada no ângulo 3/4 de estúdio
      this.targetCamDistance = this._computeAutoFrameDistance();
      this.camera.position
        .copy(this.defaultTarget)
        .addScaledVector(this.studioDir, this.targetCamDistance);
      this.controls.update();

      this._setupLifecycleEvents();
      this.ready = true;

      if (this._pendingWood) {
        const pending = this._pendingWood;
        this.currentWoodKey = null;
        this.updateWood(pending);
      } else {
        this._applyProceduralSpecies('freijo');
      }

      if (!this.isPaused) {
        this._startLoop();
      }
    } catch (err) {
      console.warn('Three.js/WebGL indisponível, ativando fallback visual:', err);
      this.webglSupported = false;
      this.ready = true;
      this._renderFallbackStage();
      if (this._pendingWood) {
        this._updateFallbackVisual(this._pendingWood);
      }
      this._updateFallbackDimensions(
        this.lengthCm / 100,
        this.widthCm / 100,
        this.thicknessCm
      );
    }
  }

  /**
   * Pausa imediatamente o giro automático ao tocar/arrastar a prancha e retoma
   * suavemente após 3 segundos sem interação.
   */
  _setupAutoRotateInteractionHandlers() {
    this.controls.addEventListener('start', () => {
      this._userInteracting = true;
      this._isResettingCamera = false;
      if (this.autoRotateTimer) {
        clearTimeout(this.autoRotateTimer);
        this.autoRotateTimer = null;
      }
      this.controls.autoRotate = false;
    });

    this.controls.addEventListener('end', () => {
      this._userInteracting = false;
      if (this.autoRotateTimer) {
        clearTimeout(this.autoRotateTimer);
      }
      this.autoRotateTimer = setTimeout(() => {
        this.autoRotateTimer = null;
        if (!this._userInteracting && !this._isResettingCamera && this.controls) {
          this.controls.autoRotate = true;
        }
      }, 3000);
    });
  }

  /**
   * Iluminação de estúdio em 4 luzes + chão invisível ShadowMaterial idênticos a referencia-3d.html.
   */
  _setupLightsAndShadowFloor() {
    const { THREE } = this;

    this.hemiLight = new THREE.HemisphereLight(0xfff6eb, 0x1b1e24, 0.55);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff7ed, 2.05);
    this.keyLight.position.set(2.4, 3.8, 2.2);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.width = 2048;
    this.keyLight.shadow.mapSize.height = 2048;
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 16;
    const d = 2.6;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.radius = 5;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xdbeafe, 1.05);
    this.rimLight.position.set(-2.6, 1.8, -2.4);
    this.scene.add(this.rimLight);

    this.fillLight = new THREE.DirectionalLight(0xfef3c7, 0.42);
    this.fillLight.position.set(-2.2, 1.0, 2.0);
    this.scene.add(this.fillLight);

    const shadowPlaneGeo = new THREE.PlaneGeometry(24, 24);
    const shadowPlaneMat = new THREE.ShadowMaterial({
      color: 0x000000,
      opacity: 0.44,
      side: THREE.FrontSide
    });
    this.shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    this.shadowPlane.rotation.x = -Math.PI / 2;
    this.shadowPlane.position.y = -0.22;
    this.shadowPlane.receiveShadow = true;
    this.scene.add(this.shadowPlane);
  }

  /**
   * Material PBR no preset Acetinado (satin) com escurecimento sutil nas laterais da espessura (edgeShade).
   */
  _setupPbrMaterial() {
    const { THREE } = this;

    this.woodMaterial = new THREE.MeshPhysicalMaterial({
      roughness: SATIN_FINISH.roughness,
      metalness: SATIN_FINISH.metalness,
      clearcoat: SATIN_FINISH.clearcoat,
      clearcoatRoughness: SATIN_FINISH.clearcoatRoughness,
      envMapIntensity: SATIN_FINISH.envMapIntensity,
      bumpScale: SATIN_FINISH.proceduralBumpScale
    });

    try {
      this.woodMaterial.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
             varying float vEdgeFactor;`
          )
          .replace(
            '#include <beginnormal_vertex>',
            `#include <beginnormal_vertex>
             vEdgeFactor = abs(objectNormal.y);`
          );

        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
             varying float vEdgeFactor;`
          )
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
             float edgeShade = mix(0.76, 1.0, smoothstep(0.25, 0.78, vEdgeFactor));
             diffuseColor.rgb *= edgeShade;`
          );
      };
    } catch (err) {
      console.warn('Fallback de shader padrão ativado:', err);
    }
  }

  /**
   * Reconstrói a geometria chanfrada na escala física exata 1:1 (em metros: cm / 100).
   */
  _rebuildPlankGeometry() {
    if (!this.THREE || !this.RoundedBoxGeometry) return;
    const { THREE, RoundedBoxGeometry } = this;

    const lenM = this.lengthCm / 100;
    const widM = this.widthCm / 100;
    const thkM = this.thicknessCm / 100;

    // Chanfro proporcional fiel à referência
    const bevelRadius = Math.min(thkM * 0.22, 0.0045);
    const newGeo = new RoundedBoxGeometry(lenM, thkM, widM, 4, bevelRadius);

    if (this.plankMesh) {
      this.plankMesh.geometry.dispose();
      this.plankMesh.geometry = newGeo;
    } else {
      this.plankMesh = new THREE.Mesh(newGeo, this.woodMaterial);
      this.plankMesh.castShadow = true;
      this.plankMesh.receiveShadow = true;
      this.plankMesh.position.y = 0.06;
      this.scene.add(this.plankMesh);
    }

    // Chão de sombra sempre posicionado logo abaixo da face inferior da prancha
    if (this.shadowPlane) {
      this.shadowPlane.position.y = this.plankMesh.position.y - thkM / 2 - 0.16;
    }

    // Ajusta frustum da sombra da keyLight para cobrir tanto peças pequenas quanto mesas grandes (> 2.5m)
    if (this.keyLight) {
      const shadowSpan = Math.max(1.8, Math.max(lenM, widM) * 0.95);
      const cam = this.keyLight.shadow.camera;
      if (Math.abs(cam.right - shadowSpan) > 0.25) {
        cam.left = -shadowSpan;
        cam.right = shadowSpan;
        cam.top = shadowSpan;
        cam.bottom = -shadowSpan;
        cam.updateProjectionMatrix();
      }
    }

    this._updateTextureRepeat();
    this.targetCamDistance = this._computeAutoFrameDistance();
  }

  /**
   * Calcula a distância ideal da câmera a partir da diagonal/bounding sphere da prancha
   * para manter a peça grande, centralizada e sem cortar pontas em qualquer medida.
   */
  _computeAutoFrameDistance() {
    if (!this.camera || !this.container) return 2.15;

    const lenM = this.lengthCm / 100;
    const widM = this.widthCm / 100;
    const thkM = this.thicknessCm / 100;

    const width = Math.max(1, this.container.clientWidth || 360);
    const height = Math.max(1, this.container.clientHeight || 264);
    const aspect = Math.max(0.65, width / height);

    const tanHalfV = Math.tan((this.camera.fov * Math.PI) / 360);
    const tanHalfH = tanHalfV * aspect;

    // Projeção exata no ângulo diagonal 3/4 de estúdio + raio da bounding sphere como piso de segurança
    const boundingRadius = 0.5 * Math.hypot(lenM, thkM, widM);
    const halfProjW = Math.max(boundingRadius * 0.78, 0.5 * (lenM * 0.74 + widM * 0.68));
    const halfProjH = 0.5 * (lenM * 0.28 + thkM * 0.92 + widM * 0.30) + 0.06;

    const distForWidth = halfProjW / (tanHalfH * 0.78);
    const distForHeight = halfProjH / (tanHalfV * 0.56);

    return Math.max(0.32, Math.min(22, Math.max(distForWidth, distForHeight)));
  }

  _updateTextureRepeat() {
    if (!this.woodMaterial) return;
    const repX = Math.max(0.35, this.lengthCm / 180);
    const repY = Math.max(0.35, this.widthCm / 80);

    [this.woodMaterial.map, this.woodMaterial.bumpMap, this.woodMaterial.roughnessMap].forEach((tex) => {
      if (tex) {
        tex.repeat.set(repX, repY);
        tex.needsUpdate = true;
      }
    });
  }

  /**
   * Gerador procedural PBR fiel a generateWoodPBR de referencia-3d.html (768x384: Diffuse, Bump, Roughness).
   */
  _generateWoodPBR(speciesId) {
    const spec = WOOD_SPECIES.find((s) => s.id === speciesId) || WOOD_SPECIES[0];
    if (this.proceduralCache.has(spec.id)) {
      return this.proceduralCache.get(spec.id);
    }

    const { THREE } = this;
    const width = 768;
    const height = 384;

    const diffCanvas = document.createElement('canvas');
    diffCanvas.width = width;
    diffCanvas.height = height;
    const diffCtx = diffCanvas.getContext('2d');
    const diffImg = diffCtx.createImageData(width, height);

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = width;
    bumpCanvas.height = height;
    const bumpCtx = bumpCanvas.getContext('2d');
    const bumpImg = bumpCtx.createImageData(width, height);

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = width;
    roughCanvas.height = height;
    const roughCtx = roughCanvas.getContext('2d');
    const roughImg = roughCtx.createImageData(width, height);

    const knots = [];
    for (let k = 0; k < spec.knots; k++) {
      knots.push({
        x: 0.18 + hash2D(k, 1, spec.seed) * 0.64,
        y: 0.18 + hash2D(k, 2, spec.seed) * 0.64,
        rx: 0.032 + hash2D(k, 3, spec.seed) * 0.022,
        ry: 0.018 + hash2D(k, 4, spec.seed) * 0.014
      });
    }

    const dData = diffImg.data;
    const bData = bumpImg.data;
    const rData = roughImg.data;

    for (let y = 0; y < height; y++) {
      const v = y / height;
      for (let x = 0; x < width; x++) {
        const u = x / width;
        const idx = (y * width + x) * 4;

        const n1 = fbm(u * 2.2, v * 5.0, spec.seed, 4);
        const n2 = fbm(u * 6.5, v * 14.0, spec.seed + 50, 3);

        let knotWarp = 0;
        let knotDarken = 0;
        for (let k = 0; k < knots.length; k++) {
          const kn = knots[k];
          const dx = (u - kn.x) / kn.rx;
          const dy = (v - kn.y) / kn.ry;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 3.0) {
            knotWarp += Math.exp(-dist * 1.1) * 1.45;
          }
          if (dist < 1.25) {
            knotDarken = Math.max(knotDarken, Math.pow(1.0 - dist / 1.25, 1.5));
          }
        }

        const ringCoord = v * spec.grainFreq + n1 * spec.warp + n2 * 0.65 + knotWarp;
        const ringWave = 0.5 + 0.5 * Math.sin(ringCoord * Math.PI * 2.0);
        const grain = Math.pow(ringWave, 1.6);

        const toneShift = (fbm(u * 1.4, v * 2.6, spec.seed + 111, 3) - 0.5) * 0.32;
        const fiberNoise = valueNoise(u * 95.0, v * 420.0, spec.seed + 200);
        const poreTrigger = valueNoise(u * 42.0, v * 260.0, spec.seed + 300);
        const isPore =
          poreTrigger > 1.0 - spec.poreDensity * 0.14
            ? (poreTrigger - (1.0 - spec.poreDensity * 0.14)) * 7.0
            : 0;

        let r;
        let g;
        let b;
        if (grain < 0.5) {
          const t = grain * 2.0;
          r = lerpNum(spec.dark[0], spec.base[0], t);
          g = lerpNum(spec.dark[1], spec.base[1], t);
          b = lerpNum(spec.dark[2], spec.base[2], t);
        } else {
          const t = (grain - 0.5) * 2.0;
          r = lerpNum(spec.base[0], spec.light[0], t);
          g = lerpNum(spec.base[1], spec.light[1], t);
          b = lerpNum(spec.base[2], spec.light[2], t);
        }

        const micro = (fiberNoise - 0.5) * 14;
        r = r * (1 + toneShift) + micro;
        g = g * (1 + toneShift) + micro * 0.85;
        b = b * (1 + toneShift) + micro * 0.7;

        if (isPore > 0) {
          const pt = Math.min(0.65, isPore);
          r = lerpNum(r, spec.pore[0], pt);
          g = lerpNum(g, spec.pore[1], pt);
          b = lerpNum(b, spec.pore[2], pt);
        }

        if (knotDarken > 0) {
          r = lerpNum(r, spec.dark[0] * 0.52, knotDarken * 0.88);
          g = lerpNum(g, spec.dark[1] * 0.48, knotDarken * 0.88);
          b = lerpNum(b, spec.dark[2] * 0.44, knotDarken * 0.88);
        }

        dData[idx] = clampByte(r);
        dData[idx + 1] = clampByte(g);
        dData[idx + 2] = clampByte(b);
        dData[idx + 3] = 255;

        const bumpVal = clampByte(
          135 + (grain - 0.5) * 48 + (fiberNoise - 0.5) * 26 - isPore * 75 - knotDarken * 35
        );
        bData[idx] = bumpVal;
        bData[idx + 1] = bumpVal;
        bData[idx + 2] = bumpVal;
        bData[idx + 3] = 255;

        const roughVal = clampByte(
          150 + (1.0 - grain) * 40 + isPore * 55 + (fiberNoise - 0.5) * 20
        );
        rData[idx] = roughVal;
        rData[idx + 1] = roughVal;
        rData[idx + 2] = roughVal;
        rData[idx + 3] = 255;
      }
    }

    diffCtx.putImageData(diffImg, 0, 0);
    bumpCtx.putImageData(bumpImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const configureTex = (canvas, isSRGB) => {
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = maxAniso;
      if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };

    const pack = {
      map: configureTex(diffCanvas, true),
      bumpMap: configureTex(bumpCanvas, false),
      roughnessMap: configureTex(roughCanvas, false)
    };

    this.proceduralCache.set(spec.id, pack);
    return pack;
  }

  _applyProceduralSpecies(presetKey) {
    if (!this.woodMaterial) return;
    const speciesId = PRESET_TO_SPECIES_ID[presetKey] || 'freijo';
    const pack = this._generateWoodPBR(speciesId);

    this.isCustomImageTexture = false;
    this.woodMaterial.map = pack.map;
    this.woodMaterial.bumpMap = pack.bumpMap;
    this.woodMaterial.roughnessMap = pack.roughnessMap;
    this.woodMaterial.roughness = SATIN_FINISH.roughness;
    this.woodMaterial.clearcoat = SATIN_FINISH.clearcoat;
    this.woodMaterial.clearcoatRoughness = SATIN_FINISH.clearcoatRoughness;
    this.woodMaterial.envMapIntensity = SATIN_FINISH.envMapIntensity;
    this.woodMaterial.bumpScale = SATIN_FINISH.proceduralBumpScale;
    this.woodMaterial.needsUpdate = true;

    this._updateTextureRepeat();
  }

  _loadImage(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = (err) => reject(err);
      img.src = url;
    });
  }

  /**
   * Aplica imagem real (das 12 amostras assets/woods/ ou foto da câmera) com a lógica limpa
   * de handleCustomTextureUpload da referência (SRGBColorSpace, anisotropy: 8, bumpScale: 0.0015).
   */
  async _applyImageTextureUrl(imageUrl) {
    const { THREE } = this;
    const token = ++this._loadToken;

    if (this.imageTextureCache.has(imageUrl)) {
      this._bindCustomThreeTexture(this.imageTextureCache.get(imageUrl));
      return;
    }

    try {
      const img = await this._loadImage(imageUrl);
      if (token !== this._loadToken) return;

      // Remove 4% da margem externa em canvas limpo para evitar artefatos de borda na miniatura
      const insetX = Math.round(img.width * 0.04);
      const insetY = Math.round(img.height * 0.04);
      const cropW = Math.max(16, img.width - insetX * 2);
      const cropH = Math.max(16, img.height - insetY * 2);

      const cleanCanvas = document.createElement('canvas');
      cleanCanvas.width = 512;
      cleanCanvas.height = 512;
      const ctx = cleanCanvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, insetX, insetY, cropW, cropH, 0, 0, 512, 512);

      const customTex = new THREE.CanvasTexture(cleanCanvas);
      customTex.wrapS = THREE.MirroredRepeatWrapping;
      customTex.wrapT = THREE.MirroredRepeatWrapping;
      customTex.colorSpace = THREE.SRGBColorSpace;
      customTex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      customTex.needsUpdate = true;

      this.imageTextureCache.set(imageUrl, customTex);
      this._bindCustomThreeTexture(customTex);
    } catch (err) {
      console.warn('Falha ao carregar imagem da madeira, usando fallback procedural PBR:', err);
      this._applyProceduralSpecies('freijo');
    }
  }

  _bindCustomThreeTexture(customTex) {
    if (!this.woodMaterial) return;
    this.isCustomImageTexture = true;
    this.woodMaterial.map = customTex;
    this.woodMaterial.bumpMap = customTex;
    this.woodMaterial.roughnessMap = null;
    this.woodMaterial.roughness = SATIN_FINISH.roughness;
    this.woodMaterial.clearcoat = SATIN_FINISH.clearcoat;
    this.woodMaterial.clearcoatRoughness = SATIN_FINISH.clearcoatRoughness;
    this.woodMaterial.envMapIntensity = SATIN_FINISH.envMapIntensity;
    this.woodMaterial.bumpScale = SATIN_FINISH.imageBumpScale;
    this.woodMaterial.needsUpdate = true;

    this._updateTextureRepeat();
  }

  /**
   * Atualiza a madeira selecionada no carrossel (foto/amostra real ou fallback procedural generateWoodPBR).
   */
  updateWood(wood) {
    if (!wood) return;
    this._pendingWood = wood;
    if (!this.ready) return;

    const explicitImage = wood.customImage || wood.textureUrl || null;
    const signature = explicitImage
      ? `${wood.id || ''}_img_${explicitImage.slice(0, 64)}_${explicitImage.length}`
      : `${wood.id || ''}_proc_${wood.presetKey || 'freijo'}`;

    if (this.currentWoodKey === signature) return;
    this.currentWoodKey = signature;

    if (!this.webglSupported) {
      this._updateFallbackVisual(wood);
      return;
    }

    if (explicitImage) {
      this._applyImageTextureUrl(explicitImage);
    } else {
      ++this._loadToken;
      this._applyProceduralSpecies(wood.presetKey || 'freijo');
    }
  }

  /**
   * Atualiza dimensões reais da prancha (Comprimento e Largura em metros; Espessura em cm)
   * em escala física estrita 1:1 e auto-enquadra a câmera suavemente.
   */
  updateDimensions({
    comprimento = 1.5,
    largura = 0.6,
    thicknessCm = STANDARD_THICKNESS_CM
  } = {}) {
    const safeLengthM = Math.max(0.08, Math.min(12, Number(comprimento) || 1.5));
    const safeWidthM = Math.max(0.08, Math.min(12, Number(largura) || 0.6));
    const safeThicknessCm = Math.max(0.2, Math.min(30, Number(thicknessCm) || STANDARD_THICKNESS_CM));

    const nextLenCm = Math.round(safeLengthM * 1000) / 10;
    const nextWidCm = Math.round(safeWidthM * 1000) / 10;
    const nextThkCm = Math.round(safeThicknessCm * 100) / 100;

    const changed =
      Math.abs(nextLenCm - this.lengthCm) > 0.01 ||
      Math.abs(nextWidCm - this.widthCm) > 0.01 ||
      Math.abs(nextThkCm - this.thicknessCm) > 0.005;

    this.lengthCm = nextLenCm;
    this.widthCm = nextWidCm;
    this.thicknessCm = nextThkCm;

    if (!this.ready) return;

    if (!this.webglSupported) {
      this._updateFallbackDimensions(safeLengthM, safeWidthM, safeThicknessCm);
      return;
    }

    if (changed) {
      this._rebuildPlankGeometry();
    } else {
      this.targetCamDistance = this._computeAutoFrameDistance();
    }
  }

  resetCameraAngle() {
    if (!this.ready || !this.webglSupported || !this.camera || !this.controls) return;
    if (this.autoRotateTimer) {
      clearTimeout(this.autoRotateTimer);
      this.autoRotateTimer = null;
    }
    this.targetCamDistance = this._computeAutoFrameDistance();
    this.controls.autoRotate = false;
    this._isResettingCamera = true;
  }

  resize() {
    if (!this.ready || !this.webglSupported || !this.renderer || !this.container) return;
    const width = Math.max(1, this.container.clientWidth || 360);
    const height = Math.max(1, this.container.clientHeight || 264);
    if (width === 0 || height === 0) return;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.targetCamDistance = this._computeAutoFrameDistance();
  }

  setPaused(paused) {
    this.isPaused = Boolean(paused);
    if (!this.ready) return;
    if (this.isPaused) {
      this._stopLoop();
    } else {
      this.resize();
      this._startLoop();
    }
  }

  _setupLifecycleEvents() {
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this._stopLoop();
      } else if (!this.isPaused && this.ready) {
        this._startLoop();
      }
    });
  }

  _startLoop() {
    if (!this.ready || !this.webglSupported || this.rafId) return;
    const { THREE } = this;
    const desiredPos = new THREE.Vector3();
    const offsetVec = new THREE.Vector3();
    let lastTime = performance.now();

    const animate = (now) => {
      this.rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const smooth = Math.min(1, dt * 8.5);

      if (this._isResettingCamera) {
        desiredPos
          .copy(this.defaultTarget)
          .addScaledVector(this.studioDir, this.targetCamDistance);

        this.camera.position.lerp(desiredPos, smooth);
        this.controls.target.lerp(this.defaultTarget, smooth);

        if (
          this.camera.position.distanceTo(desiredPos) < 0.004 &&
          this.controls.target.distanceTo(this.defaultTarget) < 0.002
        ) {
          this.camera.position.copy(desiredPos);
          this.controls.target.copy(this.defaultTarget);
          this._isResettingCamera = false;
          this.controls.autoRotate = true;
        }
      } else if (!this._userInteracting) {
        // Mantém o ângulo escolhido pelo usuário enquanto auto-enquadra suavemente a distância para novas medidas
        offsetVec.subVectors(this.camera.position, this.controls.target);
        const currentDist = offsetVec.length();
        if (currentDist > 0.001 && Math.abs(currentDist - this.targetCamDistance) > 0.002) {
          const nextDist = lerpNum(currentDist, this.targetCamDistance, smooth);
          offsetVec.setLength(nextDist);
          this.camera.position.copy(this.controls.target).add(offsetVec);
        }
      }

      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };

    this.rafId = requestAnimationFrame(animate);
  }

  _stopLoop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  _renderFallbackStage() {
    this.container.innerHTML = `
      <div class="w-full h-full flex items-center justify-center p-4">
        <div id="fallback-plank-box" class="w-60 h-12 rounded-lg shadow-2xl border border-amber-300/35 transition-all duration-200 bg-amber-800 bg-cover bg-center"></div>
      </div>
    `;
  }

  _updateFallbackVisual(wood) {
    const el = this.container?.querySelector('#fallback-plank-box');
    if (!el) return;
    const url = wood.customImage || wood.textureUrl || null;
    if (url) {
      el.style.backgroundImage = `url(${url})`;
    } else {
      el.style.backgroundImage = 'none';
      el.style.backgroundColor = '#a8723e';
    }
  }

  _updateFallbackDimensions(lengthM, widthM, thicknessCm) {
    const el = this.container?.querySelector('#fallback-plank-box');
    if (!el) return;
    const ratio = lengthM / Math.max(0.1, widthM);
    const wPx = Math.max(90, Math.min(270, Math.round(170 * Math.min(1.6, Math.max(0.55, ratio / 2)))));
    const hPx = Math.max(8, Math.min(90, Math.round(14 * (thicknessCm / STANDARD_THICKNESS_CM))));
    el.style.width = `${wPx}px`;
    el.style.height = `${hPx}px`;
  }
}

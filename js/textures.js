/**
 * Gerador Procedural de Texturas de Madeiras Reais + Compressor de Fotos da Câmera
 * Produz texturas de alta definição em Canvas 2D para miniaturas de UI e materiais 3D (Three.js).
 */

export const WOOD_SWATCHES = Array.from({ length: 12 }, (_, idx) => {
  const num = String(idx + 1).padStart(2, '0');
  return {
    id: `wood-${num}`,
    index: idx + 1,
    src: `./assets/woods/wood-${num}.jpg`
  };
});

export function getWoodSwatchById(swatchId) {
  return WOOD_SWATCHES.find((s) => s.id === swatchId) || WOOD_SWATCHES[2];
}

export const WOOD_PRESETS = [
  {
    key: 'angelim',
    label: 'Angelim Pedra',
    baseHex: '#B6632F',
    darkHex: '#7A3714',
    lightHex: '#D5894E',
    fleckHex: '#5C260B',
    grainScale: 16,
    cathedralStrength: 0.35,
    flecks: 220,
    roughness: 0.62
  },
  {
    key: 'cedro',
    label: 'Cedro Rosa',
    baseHex: '#AD4D36',
    darkHex: '#6E2617',
    lightHex: '#CD6F55',
    fleckHex: '#541B10',
    grainScale: 13,
    cathedralStrength: 0.72,
    flecks: 80,
    roughness: 0.52
  },
  {
    key: 'ipe',
    label: 'Ipê Tabaco',
    baseHex: '#4E3624',
    darkHex: '#2B1B10',
    lightHex: '#6B4C33',
    fleckHex: '#1F130B',
    grainScale: 22,
    cathedralStrength: 0.4,
    flecks: 110,
    roughness: 0.45
  },
  {
    key: 'freijo',
    label: 'Louro Freijó',
    baseHex: '#C28546',
    darkHex: '#845020',
    lightHex: '#DDA467',
    fleckHex: '#693E17',
    grainScale: 18,
    cathedralStrength: 0.48,
    flecks: 95,
    roughness: 0.5
  },
  {
    key: 'cumaru',
    label: 'Cumaru Ferro',
    baseHex: '#984C24',
    darkHex: '#5D290E',
    lightHex: '#B96A3D',
    fleckHex: '#471E09',
    grainScale: 20,
    cathedralStrength: 0.55,
    flecks: 130,
    roughness: 0.48
  },
  {
    key: 'pinus',
    label: 'Pinus Tratado',
    baseHex: '#DFBE8A',
    darkHex: '#B5894D',
    lightHex: '#F0D7AE',
    fleckHex: '#8C622E',
    grainScale: 11,
    cathedralStrength: 0.85,
    flecks: 35,
    knots: 3,
    roughness: 0.68
  },
  {
    key: 'mdf_branco',
    label: 'MDF Branco TX',
    baseHex: '#F1F5F9',
    darkHex: '#E2E8F0',
    lightHex: '#FFFFFF',
    fleckHex: '#CBD5E1',
    isMdf: true,
    edgeHex: '#C29B6B',
    roughness: 0.35
  },
  {
    key: 'mdf_grafite',
    label: 'MDF Grafite Matt',
    baseHex: '#3F3F46',
    darkHex: '#27272A',
    lightHex: '#52525B',
    fleckHex: '#18181B',
    isMdf: true,
    edgeHex: '#B89162',
    roughness: 0.42
  }
];

const textureCache = new Map();

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
}

function seededNoise(x, y, seed = 1) {
  const s = Math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

function smoothNoise(x, y, seed = 1) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = seededNoise(ix, iy, seed);
  const b = seededNoise(ix + 1, iy, seed);
  const c = seededNoise(ix, iy + 1, seed);
  const d = seededNoise(ix + 1, iy + 1, seed);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x, y, seed = 1) {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    value += amp * smoothNoise(x * freq, y * freq, seed + i * 13);
    freq *= 2.02;
    amp *= 0.5;
  }
  return value;
}

export function getPresetConfig(presetKey) {
  return WOOD_PRESETS.find((p) => p.key === presetKey) || WOOD_PRESETS[0];
}

/**
 * Gera mapas proceduralmente (diffuseCanvas, bumpCanvas e dataUrl) e guarda em cache.
 */
export function getProceduralWoodAssets(presetKey = 'angelim', width = 512, height = 256) {
  const cacheKey = `${presetKey}_${width}x${height}`;
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey);
  }

  const preset = getPresetConfig(presetKey);
  const diffuseCanvas = document.createElement('canvas');
  diffuseCanvas.width = width;
  diffuseCanvas.height = height;
  const ctx = diffuseCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d');

  const base = hexToRgb(preset.baseHex);
  const dark = hexToRgb(preset.darkHex);
  const light = hexToRgb(preset.lightHex);

  const imgData = ctx.createImageData(width, height);
  const bumpData = bCtx.createImageData(width, height);
  const data = imgData.data;
  const bData = bumpData.data;

  const seed = preset.key.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 7);

  if (preset.isMdf) {
    // Micro-textura melamínica TX suave para MDF
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const micro = seededNoise(x * 0.7, y * 0.7, seed) * 0.5 + smoothNoise(x * 0.08, y * 0.08, seed) * 0.5;
        const t = (micro - 0.5) * 0.18;

        const r = Math.min(255, Math.max(0, Math.round(base.r + (light.r - dark.r) * t)));
        const g = Math.min(255, Math.max(0, Math.round(base.g + (light.g - dark.g) * t)));
        const b = Math.min(255, Math.max(0, Math.round(base.b + (light.b - dark.b) * t)));

        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;

        const bv = Math.round(128 + (micro - 0.5) * 45);
        bData[idx] = bv;
        bData[idx + 1] = bv;
        bData[idx + 2] = bv;
        bData[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    bCtx.putImageData(bumpData, 0, 0);
  } else {
    // Veios orgânicos de madeira natural ao longo do eixo horizontal (comprimento da prancha)
    for (let y = 0; y < height; y++) {
      const ny = y / height;
      for (let x = 0; x < width; x++) {
        const nx = x / width;
        const idx = (y * width + x) * 4;

        const warp = fbm(nx * 2.6, ny * 6.5, seed) * preset.cathedralStrength;
        const cathedral = Math.sin(nx * Math.PI * 2.2 + seed) * 0.14 * preset.cathedralStrength;
        const ringCoord = (ny + warp + cathedral) * preset.grainScale;
        const ringWave = Math.sin(ringCoord * Math.PI * 2);
        const sharpGrain = Math.pow(ringWave * 0.5 + 0.5, 1.85);
        const fineFiber = smoothNoise(nx * 95, ny * 260, seed + 5) * 0.18;

        const mix = Math.min(1, Math.max(0, sharpGrain * 0.84 + fineFiber));

        let r, g, b;
        if (mix < 0.5) {
          const k = mix * 2;
          r = dark.r + (base.r - dark.r) * k;
          g = dark.g + (base.g - dark.g) * k;
          b = dark.b + (base.b - dark.b) * k;
        } else {
          const k = (mix - 0.5) * 2;
          r = base.r + (light.r - base.r) * k;
          g = base.g + (light.g - base.g) * k;
          b = base.b + (light.b - base.b) * k;
        }

        data[idx] = Math.round(r);
        data[idx + 1] = Math.round(g);
        data[idx + 2] = Math.round(b);
        data[idx + 3] = 255;

        const bv = Math.round(80 + mix * 145);
        bData[idx] = bv;
        bData[idx + 1] = bv;
        bData[idx + 2] = bv;
        bData[idx + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);
    bCtx.putImageData(bumpData, 0, 0);

    // Poros característicos (ex: manchas alongadas do Angelim Pedra / poros naturais)
    if (preset.flecks) {
      ctx.save();
      bCtx.save();
      for (let i = 0; i < preset.flecks; i++) {
        const fx = seededNoise(i, 1, seed) * width;
        const fy = seededNoise(i, 2, seed) * height;
        const fw = 4 + seededNoise(i, 3, seed) * 18;
        const fh = 0.8 + seededNoise(i, 4, seed) * 1.9;

        ctx.fillStyle = preset.fleckHex;
        ctx.globalAlpha = 0.14 + seededNoise(i, 5, seed) * 0.22;
        ctx.beginPath();
        ctx.ellipse(fx, fy, fw, fh, 0, 0, Math.PI * 2);
        ctx.fill();

        bCtx.fillStyle = '#303030';
        bCtx.globalAlpha = 0.25;
        bCtx.beginPath();
        bCtx.ellipse(fx, fy, fw, fh, 0, 0, Math.PI * 2);
        bCtx.fill();
      }
      ctx.restore();
      bCtx.restore();
    }

    // Nós sutis para Pinus
    if (preset.knots) {
      ctx.save();
      for (let k = 0; k < preset.knots; k++) {
        const kx = (0.18 + k * 0.31) * width;
        const ky = (0.28 + seededNoise(k, 9, seed) * 0.45) * height;
        const rx = 14 + seededNoise(k, 10, seed) * 10;
        const ry = 6 + seededNoise(k, 11, seed) * 5;
        const grad = ctx.createRadialGradient(kx, ky, 1, kx, ky, rx);
        grad.addColorStop(0, 'rgba(92, 54, 20, 0.72)');
        grad.addColorStop(0.55, 'rgba(140, 92, 42, 0.32)');
        grad.addColorStop(1, 'rgba(223, 190, 138, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(kx, ky, rx, ry, 0.08, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Gera também textura realista de topo/corte da madeira (end-grain: anéis de crescimento e poros)
  const endWidth = 256;
  const endHeight = 128;
  const endDiffuseCanvas = document.createElement('canvas');
  endDiffuseCanvas.width = endWidth;
  endDiffuseCanvas.height = endHeight;
  const eCtx = endDiffuseCanvas.getContext('2d');

  const endBumpCanvas = document.createElement('canvas');
  endBumpCanvas.width = endWidth;
  endBumpCanvas.height = endHeight;
  const ebCtx = endBumpCanvas.getContext('2d');

  if (preset.isMdf) {
    // Topo de chapa de MDF prensado (fibras finas compactadas em tom kraft/madeira)
    const edgeRgb = hexToRgb(preset.edgeHex || '#B89162');
    const eImg = eCtx.createImageData(endWidth, endHeight);
    const ebImg = ebCtx.createImageData(endWidth, endHeight);
    for (let y = 0; y < endHeight; y++) {
      for (let x = 0; x < endWidth; x++) {
        const idx = (y * endWidth + x) * 4;
        const fiber = seededNoise(x * 0.9, y * 2.4, seed + 31) * 0.6 + smoothNoise(x * 0.25, y * 1.1, seed) * 0.4;
        const delta = (fiber - 0.5) * 38;
        eImg.data[idx] = Math.max(0, Math.min(255, Math.round(edgeRgb.r + delta)));
        eImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(edgeRgb.g + delta * 0.85)));
        eImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(edgeRgb.b + delta * 0.7)));
        eImg.data[idx + 3] = 255;

        const bv = Math.round(110 + fiber * 85);
        ebImg.data[idx] = bv;
        ebImg.data[idx + 1] = bv;
        ebImg.data[idx + 2] = bv;
        ebImg.data[idx + 3] = 255;
      }
    }
    eCtx.putImageData(eImg, 0, 0);
    ebCtx.putImageData(ebImg, 0, 0);
  } else {
    // Topo de madeira maciça: anéis de crescimento concêntricos + raios medulares + poros de corte
    const eImg = eCtx.createImageData(endWidth, endHeight);
    const ebImg = ebCtx.createImageData(endWidth, endHeight);
    const centerX = endWidth * (0.35 + seededNoise(1, 7, seed) * 0.3);
    const centerY = endHeight * 1.45;

    for (let y = 0; y < endHeight; y++) {
      for (let x = 0; x < endWidth; x++) {
        const idx = (y * endWidth + x) * 4;
        const dx = (x - centerX) / endWidth;
        const dy = (y - centerY) / endWidth;
        const dist = Math.hypot(dx, dy * 1.15);
        const angle = Math.atan2(dy, dx);

        const ringWarp = fbm(dx * 5.5, dy * 5.5, seed + 17) * 0.06;
        const rings = Math.pow(Math.sin((dist + ringWarp) * preset.grainScale * 5.2) * 0.5 + 0.5, 1.7);
        const rays = Math.sin(angle * 85 + smoothNoise(dx * 12, dy * 12, seed) * 2.0) * 0.08;
        const pores = seededNoise(x * 1.3, y * 1.3, seed + 43) * 0.16;

        // End-grain é naturalmente um pouco mais escuro e denso que a face aplainada
        const mix = Math.max(0, Math.min(1, rings * 0.72 + rays + pores));
        const darken = 0.84;
        const r = Math.round((dark.r + (base.r - dark.r) * mix) * darken);
        const g = Math.round((dark.g + (base.g - dark.g) * mix) * darken);
        const b = Math.round((dark.b + (base.b - dark.b) * mix) * darken);

        eImg.data[idx] = Math.max(0, Math.min(255, r));
        eImg.data[idx + 1] = Math.max(0, Math.min(255, g));
        eImg.data[idx + 2] = Math.max(0, Math.min(255, b));
        eImg.data[idx + 3] = 255;

        const bv = Math.round(70 + mix * 160);
        ebImg.data[idx] = bv;
        ebImg.data[idx + 1] = bv;
        ebImg.data[idx + 2] = bv;
        ebImg.data[idx + 3] = 255;
      }
    }
    eCtx.putImageData(eImg, 0, 0);
    ebCtx.putImageData(ebImg, 0, 0);
  }

  const assets = {
    diffuseCanvas,
    bumpCanvas,
    endDiffuseCanvas,
    endBumpCanvas,
    dataUrl: diffuseCanvas.toDataURL('image/jpeg', 0.88),
    roughness: preset.roughness ?? 0.55,
    isMdf: Boolean(preset.isMdf),
    edgeHex: preset.edgeHex || preset.darkHex
  };

  textureCache.set(cacheKey, assets);
  return assets;
}

export const PRESET_TO_SWATCH_SRC = {
  angelim: './assets/woods/wood-06.jpg',
  cedro: './assets/woods/wood-03.jpg',
  freijo: './assets/woods/wood-08.jpg',
  ipe: './assets/woods/wood-07.jpg',
  cumaru: './assets/woods/wood-11.jpg',
  pinus: './assets/woods/wood-04.jpg'
};

/**
 * Resolve apenas imagens explícitas cadastradas na madeira (foto da câmera ou amostra de assets/woods/).
 * Retorna null quando a madeira não possui imagem própria, ativando o fallback procedural generateWoodPBR.
 */
export function resolveRealWoodTextureUrl(wood) {
  if (!wood) return null;
  if (wood.customImage) return wood.customImage;
  if (wood.textureUrl) return wood.textureUrl;
  return null;
}

/**
 * Retorna a URL de miniatura de uma madeira para o carrossel/catálogo (foto, amostra escolhida ou preview procedural).
 */
export function resolveWoodPreviewUrl(wood) {
  if (!wood) return WOOD_SWATCHES[2].src;
  if (wood.customImage) return wood.customImage;
  if (wood.textureUrl) return wood.textureUrl;
  return getProceduralWoodAssets(wood.presetKey || 'freijo', 256, 128).dataUrl;
}

/**
 * Redimensiona e comprime fotos capturadas pela câmera do celular
 * para caber com folga no localStorage e carregar rápido no modelo 3D.
 * @param {File} file
 * @param {number} maxDimension
 * @param {number} quality
 * @returns {Promise<string>} DataURL JPEG otimizada
 */
export function compressCameraPhoto(file, maxDimension = 640, quality = 0.82) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Selecione um arquivo de imagem válido.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler a foto capturada.'));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Não foi possível processar esta imagem.'));
      img.onload = () => {
        let targetW = img.width;
        let targetH = img.height;

        if (targetW > maxDimension || targetH > maxDimension) {
          if (targetW >= targetH) {
            targetH = Math.round((targetH * maxDimension) / targetW);
            targetW = maxDimension;
          } else {
            targetW = Math.round((targetW * maxDimension) / targetH);
            targetH = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(compressedDataUrl);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

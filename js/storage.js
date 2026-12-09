/**
 * Camada de Persistência Offline (localStorage) — Marcenaria do Balbino
 */

const KEYS = {
  WOODS: 'balbino_woods_v1',
  DRAFT: 'balbino_draft_quote_v1',
  HISTORY: 'balbino_quotes_history_v1',
  GALLERY: 'balbino_projects_gallery_v1'
};

export const DEFAULT_WOODS = [
  {
    id: 'wood_angelim',
    name: 'Angelim Pedra',
    meterPrice: 240.0,
    presetKey: 'angelim',
    swatchId: null,
    textureUrl: null,
    customImage: null,
    badge: 'Estrutural & Mesas'
  },
  {
    id: 'wood_cedro',
    name: 'Cedro Rosa',
    meterPrice: 310.0,
    presetKey: 'cedro',
    swatchId: null,
    textureUrl: null,
    customImage: null,
    badge: 'Nobre Maciça'
  },
  {
    id: 'wood_freijo',
    name: 'Louro Freijó',
    meterPrice: 380.0,
    presetKey: 'freijo',
    swatchId: null,
    textureUrl: null,
    customImage: null,
    badge: 'Alto Padrão'
  },
  {
    id: 'wood_ipe',
    name: 'Ipê Tabaco',
    meterPrice: 440.0,
    presetKey: 'ipe',
    swatchId: null,
    textureUrl: null,
    customImage: null,
    badge: 'Alta Densidade'
  },
  {
    id: 'wood_cumaru',
    name: 'Cumaru Ferro',
    meterPrice: 395.0,
    presetKey: 'cumaru',
    swatchId: null,
    textureUrl: null,
    customImage: null,
    badge: 'Área Externa'
  },
  {
    id: 'wood_mdf_branco',
    name: 'MDF Branco TX',
    meterPrice: 125.0,
    presetKey: 'mdf_branco',
    swatchId: null,
    textureUrl: null,
    customImage: null,
    badge: 'Planejados'
  },
  {
    id: 'wood_pinus',
    name: 'Pinus Tratado',
    meterPrice: 95.0,
    presetKey: 'pinus',
    swatchId: null,
    textureUrl: null,
    customImage: null,
    badge: 'Custo-Benefício'
  }
];

function safeRead(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch (err) {
    console.warn(`Erro ao ler chave ${key} do localStorage:`, err);
    return fallback;
  }
}

function safeWrite(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return { ok: true };
  } catch (err) {
    console.error(`Erro ao salvar chave ${key} no localStorage:`, err);
    return {
      ok: false,
      error: 'Espaço de armazenamento local cheio. Remova fotos pesadas ou orçamentos antigos.'
    };
  }
}

export function generateId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/* ==================== CATÁLOGO DE MADEIRAS ==================== */

export function getWoods() {
  const stored = safeRead(KEYS.WOODS, null);
  if (!Array.isArray(stored) || stored.length === 0) {
    safeWrite(KEYS.WOODS, DEFAULT_WOODS);
    return [...DEFAULT_WOODS];
  }
  return stored;
}

export function saveWood(woodData) {
  const woods = getWoods();
  const cleanPrice = Math.max(0.01, Number(woodData.meterPrice) || 0);
  const cleanName = String(woodData.name || '').trim();

  if (woodData.id) {
    const idx = woods.findIndex((w) => w.id === woodData.id);
    if (idx >= 0) {
      const updated = {
        ...woods[idx],
        name: cleanName,
        meterPrice: cleanPrice,
        presetKey: woodData.presetKey || woods[idx].presetKey || 'angelim',
        swatchId: woodData.swatchId !== undefined ? woodData.swatchId : (woods[idx].swatchId || null),
        textureUrl: woodData.textureUrl !== undefined ? woodData.textureUrl : (woods[idx].textureUrl || null),
        customImage: woodData.customImage !== undefined ? woodData.customImage : woods[idx].customImage,
        badge: woodData.badge !== undefined ? woodData.badge : woods[idx].badge,
        updatedAt: new Date().toISOString()
      };
      woods[idx] = updated;
      const res = safeWrite(KEYS.WOODS, woods);
      return { ...res, wood: updated, woods };
    }
  }

  const newWood = {
    id: generateId('wood'),
    name: cleanName,
    meterPrice: cleanPrice,
    presetKey: woodData.presetKey || 'angelim',
    swatchId: woodData.swatchId || null,
    textureUrl: woodData.textureUrl || null,
    customImage: woodData.customImage || null,
    badge: woodData.badge || 'Personalizada',
    createdAt: new Date().toISOString()
  };

  woods.unshift(newWood);
  const res = safeWrite(KEYS.WOODS, woods);
  return { ...res, wood: newWood, woods };
}

export function deleteWood(woodId) {
  const woods = getWoods();
  if (woods.length <= 1) {
    return { ok: false, error: 'Mantenha pelo menos uma madeira cadastrada no catálogo.' };
  }
  const filtered = woods.filter((w) => w.id !== woodId);
  const res = safeWrite(KEYS.WOODS, filtered);
  return { ...res, woods: filtered };
}

/* ==================== RASCUNHO DO ORÇAMENTO ATUAL ==================== */

export function createEmptyDraft(defaultWoodId = 'wood_angelim') {
  return {
    editingQuoteId: null,
    selectedWoodId: defaultWoodId,
    items: [],
    labor: {
      type: 'fixed', // 'fixed' | 'percentage'
      value: 0
    },
    clientName: '',
    clientPhone: '',
    projectName: '',
    notes: '',
    discriminateLaborInPdf: true,
    updatedAt: new Date().toISOString()
  };
}

export function getDraftQuote() {
  const woods = getWoods();
  const fallbackWoodId = woods[0]?.id || 'wood_angelim';
  const stored = safeRead(KEYS.DRAFT, null);

  if (!stored || typeof stored !== 'object') {
    const fresh = createEmptyDraft(fallbackWoodId);
    safeWrite(KEYS.DRAFT, fresh);
    return fresh;
  }

  // Garante que a madeira selecionada ainda existe no catálogo
  const woodExists = woods.some((w) => w.id === stored.selectedWoodId);
  return {
    ...createEmptyDraft(fallbackWoodId),
    ...stored,
    selectedWoodId: woodExists ? stored.selectedWoodId : fallbackWoodId,
    discriminateLaborInPdf:
      typeof stored.discriminateLaborInPdf === 'boolean' ? stored.discriminateLaborInPdf : true,
    labor: {
      type: stored.labor?.type === 'percentage' ? 'percentage' : 'fixed',
      value: Number(stored.labor?.value) || 0
    },
    items: Array.isArray(stored.items)
      ? stored.items.map((it) => ({
          ...it,
          comprimento: Number(it.comprimento ?? it.metragem ?? 1),
          largura: Number(it.largura ?? 1)
        }))
      : []
  };
}

export function saveDraftQuote(draft) {
  const payload = {
    ...draft,
    updatedAt: new Date().toISOString()
  };
  return safeWrite(KEYS.DRAFT, payload);
}

/* ==================== HISTÓRICO DE ORÇAMENTOS ==================== */

export function getQuotesHistory() {
  const list = safeRead(KEYS.HISTORY, []);
  return Array.isArray(list) ? list : [];
}

export function saveQuoteToHistory(quotePayload) {
  const history = getQuotesHistory();
  const now = new Date().toISOString();

  if (quotePayload.id) {
    const existingIdx = history.findIndex((q) => q.id === quotePayload.id);
    if (existingIdx >= 0) {
      const updated = {
        ...history[existingIdx],
        ...quotePayload,
        updatedAt: now
      };
      history[existingIdx] = updated;
      const res = safeWrite(KEYS.HISTORY, history);
      return { ...res, quote: updated, history };
    }
  }

  const seqNumber = String(history.length + 101).padStart(4, '0');
  const record = {
    ...quotePayload,
    id: generateId('orc'),
    code: `MB-${seqNumber}`,
    status: quotePayload.status || 'pendente',
    createdAt: now,
    updatedAt: now
  };

  history.unshift(record);
  const res = safeWrite(KEYS.HISTORY, history);
  return { ...res, quote: record, history };
}

export function toggleHistoryStatus(quoteId) {
  const history = getQuotesHistory();
  const idx = history.findIndex((q) => q.id === quoteId);
  if (idx < 0) return { ok: false, history };

  history[idx].status = history[idx].status === 'aprovado' ? 'pendente' : 'aprovado';
  history[idx].updatedAt = new Date().toISOString();
  const res = safeWrite(KEYS.HISTORY, history);
  return { ...res, quote: history[idx], history };
}

export function deleteQuoteFromHistory(quoteId) {
  const history = getQuotesHistory().filter((q) => q.id !== quoteId);
  const res = safeWrite(KEYS.HISTORY, history);
  return { ...res, history };
}

/* ==================== GALERIA DE PROJETOS ==================== */

export function getGalleryPhotos() {
  const list = safeRead(KEYS.GALLERY, []);
  return Array.isArray(list) ? list : [];
}

export function saveGalleryPhoto({ title = '', imageDataUrl }) {
  if (!imageDataUrl) {
    return { ok: false, error: 'Selecione ou tire uma foto para salvar na galeria.' };
  }

  const gallery = getGalleryPhotos();
  const cleanTitle = String(title || '').trim();

  const newPhoto = {
    id: generateId('foto'),
    title: cleanTitle,
    imageDataUrl,
    createdAt: new Date().toISOString()
  };

  gallery.unshift(newPhoto);
  const res = safeWrite(KEYS.GALLERY, gallery);
  return { ...res, photo: newPhoto, gallery };
}

export function deleteGalleryPhoto(photoId) {
  const gallery = getGalleryPhotos().filter((item) => item.id !== photoId);
  const res = safeWrite(KEYS.GALLERY, gallery);
  return { ...res, gallery };
}

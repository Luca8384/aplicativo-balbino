/**
 * Módulo de Regras de Negócio e Cálculos — Marcenaria do Balbino
 * Base de preço das madeiras: Metro Quadrado (m²) na espessura padrão de 2.0 cm
 */

export const STANDARD_THICKNESS_CM = 2.0;

/**
 * Converte texto numérico aceitando vírgula ou ponto (padrão BR e internacional),
 * inclusive milhar (ex: "1.250,50", "240,00", "2.5", "R$ 180,00").
 * @param {string|number} val
 * @param {number} fallback
 * @returns {number}
 */
export function parseLocaleNumber(val, fallback = 0) {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : fallback;
  }
  if (val === null || val === undefined) return fallback;

  let cleaned = String(val)
    .replace(/[R$\s%]/gi, '')
    .trim();

  if (!cleaned) return fallback;

  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');

  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) {
      // Formato BR: 1.250,50
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // Formato US: 1,250.50
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (lastComma > -1) {
    cleaned = cleaned.replace(',', '.');
  }

  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Regra estrita de espessura sobre o valor do m² base (2.0 cm):
 * Preço Ajustado do m² = Preço da Madeira Base * (Espessura Informada / 2.0)
 * @param {number} baseM2Price Valor do m² na espessura padrão de 2.0 cm
 * @param {number} thicknessCm Espessura informada em cm
 * @returns {number}
 */
export function calculateProportionalM2Price(baseM2Price, thicknessCm = STANDARD_THICKNESS_CM) {
  const base = Math.max(0, parseLocaleNumber(baseM2Price, 0));
  const thickness = Math.max(0.1, parseLocaleNumber(thicknessCm, STANDARD_THICKNESS_CM));
  return base * (thickness / STANDARD_THICKNESS_CM);
}

// Mantém alias para retrocompatibilidade interna
export const calculateProportionalMeterPrice = calculateProportionalM2Price;

/**
 * Calcula valores detalhados de uma peça de madeira no orçamento:
 * Fórmula: (Comprimento * Largura) * (Preço da Madeira Base) * (Espessura Informada / 2.0) * Quantidade
 */
export function calculatePieceMetrics({
  baseMeterPrice,
  comprimento,
  largura,
  quantidade = 1,
  espessura = STANDARD_THICKNESS_CM
}) {
  const safeLength = Math.max(0, parseLocaleNumber(comprimento, 0));
  const safeWidth = Math.max(0, parseLocaleNumber(largura, 0));
  const safeQty = Math.max(1, Math.round(parseLocaleNumber(quantidade, 1)));
  const safeThickness = Math.max(0.1, parseLocaleNumber(espessura, STANDARD_THICKNESS_CM));
  const safeBasePrice = Math.max(0, parseLocaleNumber(baseMeterPrice, 0));

  const unitAreaM2 = safeLength * safeWidth;
  const totalAreaM2 = unitAreaM2 * safeQty;
  const thicknessFactor = safeThickness / STANDARD_THICKNESS_CM;
  const adjustedM2Price = safeBasePrice * thicknessFactor;

  // Fórmula oficial exigida:
  // (Comprimento * Largura) * (Preço da Madeira Base) * (Espessura Informada / 2.0) * Quantidade
  const unitPiecePrice = unitAreaM2 * safeBasePrice * thicknessFactor;
  const subtotal = unitPiecePrice * safeQty;

  return {
    comprimento: safeLength,
    largura: safeWidth,
    unitAreaM2,
    totalAreaM2,
    quantidade: safeQty,
    espessura: safeThickness,
    thicknessFactor,
    adjustedM2Price,
    adjustedMeterPrice: adjustedM2Price,
    unitPiecePrice,
    subtotal
  };
}

/**
 * Formata as medidas da peça no padrão oficial:
 * "C: 1,50m x L: 0,60m x E: 2,0cm"
 */
export function formatPieceDimensions(comprimento, largura, espessura) {
  const c = formatDecimalBR(comprimento, 2);
  const l = formatDecimalBR(largura, 2);
  const e = formatDecimalBR(espessura, 1);
  return `C: ${c}m x L: ${l}m x E: ${e}cm`;
}

/**
 * Calcula valor da Mão de Obra (Fixo em R$ ou Porcentagem % sobre subtotal das madeiras).
 * @param {number} woodSubtotal
 * @param {'fixed'|'percentage'} laborType
 * @param {number} laborValue
 * @returns {number}
 */
export function calculateLaborAmount(woodSubtotal, laborType = 'fixed', laborValue = 0) {
  const safeSubtotal = Math.max(0, parseLocaleNumber(woodSubtotal, 0));
  const safeVal = Math.max(0, parseLocaleNumber(laborValue, 0));

  if (laborType === 'percentage') {
    return safeSubtotal * (safeVal / 100);
  }
  return safeVal;
}

/**
 * Consolida todos os totais do orçamento atual.
 */
export function calculateQuoteSummary(items = [], laborConfig = { type: 'fixed', value: 0 }) {
  let woodSubtotal = 0;
  let totalPiecesCount = 0;
  let totalAreaM2 = 0;

  for (const item of items) {
    const itemSubtotal = parseLocaleNumber(item.subtotal, 0);
    const qty = Math.max(1, Math.round(parseLocaleNumber(item.quantidade, 1)));
    const comp = Math.max(0, parseLocaleNumber(item.comprimento ?? item.metragem, 0));
    const larg = Math.max(0, parseLocaleNumber(item.largura ?? 1, 0));

    woodSubtotal += itemSubtotal;
    totalPiecesCount += qty;
    totalAreaM2 += comp * larg * qty;
  }

  const laborType = laborConfig?.type === 'percentage' ? 'percentage' : 'fixed';
  const laborInput = Math.max(0, parseLocaleNumber(laborConfig?.value, 0));
  const laborAmount = calculateLaborAmount(woodSubtotal, laborType, laborInput);
  const grandTotal = woodSubtotal + laborAmount;

  return {
    woodSubtotal,
    laborType,
    laborInput,
    laborAmount,
    grandTotal,
    totalPiecesCount,
    totalAreaM2
  };
}

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

export function formatBRL(value) {
  return brlFormatter.format(parseLocaleNumber(value, 0));
}

export function formatDecimalBR(value, decimals = 2) {
  return parseLocaleNumber(value, 0).toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

/**
 * Aplica máscara de WhatsApp brasileiro: (11) 99999-9999
 */
export function formatPhoneBR(raw) {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 11);
  if (!digits) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function extractWhatsAppNumber(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('55') && digits.length >= 12) return digits;
  return `55${digits}`;
}

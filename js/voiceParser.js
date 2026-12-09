/**
 * Interpretador Inteligente de Fala para Marcenaria (pt-BR) — Marcenaria do Balbino
 * Converte ditados naturais em português ("Tampo da mesa dois e vinte por noventa por quatro",
 * "1,80 por 0,60 por 3", "Lateral do armário em freijó de um metro e meio por 60 cm")
 * em Descrição, Madeira, Comprimento (m), Largura (m) e Espessura (cm).
 */

const UNITS_MAP = {
  zero: 0,
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  meia_duzia: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
  onze: 11,
  doze: 12,
  treze: 13,
  quatorze: 14,
  catorze: 14,
  quinze: 15,
  dezesseis: 16,
  dezessete: 17,
  dezoito: 18,
  dezenove: 19
};

const TENS_MAP = {
  vinte: 20,
  trinta: 30,
  quarenta: 40,
  cinquenta: 50,
  sessenta: 60,
  setenta: 70,
  oitenta: 80,
  noventa: 90
};

const HUNDREDS_MAP = {
  cem: 100,
  cento: 100,
  duzentos: 200,
  duzentas: 200,
  trezentos: 300,
  trezentas: 300,
  quatrocentos: 400,
  quatrocentas: 400,
  quinhentos: 500,
  quinhentas: 500,
  seiscentos: 600,
  seiscentas: 600,
  setecentos: 700,
  setecentas: 700,
  oitocentos: 800,
  oitocentas: 800,
  novecentos: 900,
  novecentas: 900
};

const LOWERCASE_NAME_PARTICLES = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);

const WOOD_STOP_WORDS = new Set([
  'madeira',
  'chapa',
  'tabua',
  'prancha',
  'peca',
  'com',
  'sem',
  'para',
  'por',
  'tipo',
  'cor',
  'tratado',
  'tratada',
  'natural',
  'macica',
  'macico',
  'branco',
  'preto',
  'rosa',
  'pedra',
  'ferro',
  'tabaco',
  'matt'
]);

/**
 * Remove acentos e normaliza espaços para comparações fonéticas/lexicais.
 */
export function stripAccents(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Capitaliza nomes próprios de clientes ("joão da silva" -> "João da Silva").
 */
export function capitalizePersonName(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/[.!?]+$/g, '')
    .replace(/\s+/g, ' ');
  if (!cleaned) return '';

  return cleaned
    .split(' ')
    .map((word, idx) => {
      const lower = word.toLowerCase();
      if (idx > 0 && LOWERCASE_NAME_PARTICLES.has(lower)) {
        return lower;
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

/**
 * Formata texto de descrição ou projeto com inicial maiúscula e sem pontuação final solta.
 */
export function capitalizeSentence(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^[,.;:\-–—]+|[,.;:!?]+$/g, '')
    .replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/**
 * Converte valor de palavra numérica individual (sem acento, minúscula) ou retorna null.
 */
function wordToNumberValue(word) {
  if (Object.prototype.hasOwnProperty.call(UNITS_MAP, word)) return UNITS_MAP[word];
  if (Object.prototype.hasOwnProperty.call(TENS_MAP, word)) return TENS_MAP[word];
  if (Object.prototype.hasOwnProperty.call(HUNDREDS_MAP, word)) return HUNDREDS_MAP[word];
  if (word === 'mil') return 1000;
  return null;
}

/**
 * Converte sequências de numerais por extenso em português para dígitos no texto,
 * preservando a posição das palavras não numéricas e unidades.
 * Exemplos:
 * - "cento e vinte" -> "120"
 * - "vinte e cinco" -> "25"
 * - "dois" ... "vinte" em "dois e vinte" permanecem "2 e 20" para combinação decimal contextual!
 */
function replaceSpokenPortugueseNumbers(inputText) {
  // Separa formatos compactos como "150x45" ou "1,80×0,60×3" que o reconhecedor de voz pode juntar
  const preSeparated = inputText
    .replace(/(\d)\s*[x×*]\s*(?=\d)/gi, '$1 por ')
    .replace(/(\d)(mil[ií]metros?|mm|cent[ií]metros?|cm|metros?|m)\b/gi, '$1 $2');

  const tokens = preSeparated.split(/(\s+)/);

  // Extrai apenas índices de palavras (ignorando espaços) para agrupar compostos aditivos (100+20+5, 20+5)
  const wordIndices = [];
  for (let i = 0; i < tokens.length; i++) {
    if (!/^\s+$/.test(tokens[i]) && tokens[i].length > 0) {
      wordIndices.push(i);
    }
  }

  const cleanWord = (w) =>
    stripAccents(w)
      .toLowerCase()
      .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');

  let wi = 0;
  while (wi < wordIndices.length) {
    const tIdx = wordIndices[wi];
    const w0 = cleanWord(tokens[tIdx]);

    // Caso especial: "meio" / "meia" isolado antes de unidade ("meio metro" -> "0.5 metro")
    if (w0 === 'meio' || w0 === 'meia') {
      const prevW = wi > 0 ? cleanWord(tokens[wordIndices[wi - 1]]) : '';
      if (prevW !== 'e') {
        tokens[tIdx] = '0.5';
        wi++;
        continue;
      }
    }

    const val0 = wordToNumberValue(w0);
    if (val0 === null) {
      wi++;
      continue;
    }

    let total = val0;
    let lastAdded = val0;
    let endWi = wi;

    // Agrupa apenas somas gramaticais reais:
    // - mil + centena/dezena/unidade (ex: "mil e duzentos" -> 1200)
    // - centena + "e" + dezena/unidade (ex: "cento e vinte" -> 120, "duzentos e cinquenta" -> 250)
    // - dezena (20..90) + "e" + unidade (1..9) (ex: "vinte e cinco" -> 25)
    // NÃO soma unidade (1..9) + "e" + dezena ("dois e vinte"), pois em marcenaria significa "2,20"!
    while (endWi + 2 < wordIndices.length) {
      const connWord = cleanWord(tokens[wordIndices[endWi + 1]]);
      const nextWord = cleanWord(tokens[wordIndices[endWi + 2]]);
      const nextVal = wordToNumberValue(nextWord);

      if (connWord !== 'e' || nextVal === null) break;

      const canAdd =
        (lastAdded === 1000 && nextVal < 1000) ||
        (lastAdded >= 100 && lastAdded < 1000 && nextVal < 100) ||
        (lastAdded >= 20 && lastAdded <= 90 && nextVal >= 1 && nextVal <= 9);

      if (!canAdd) break;

      total += nextVal;
      lastAdded = nextVal;
      endWi += 2;
    }

    // Substitui o intervalo [wordIndices[wi] .. wordIndices[endWi]] pelo número convertido
    const firstTokenIdx = wordIndices[wi];
    const lastTokenIdx = wordIndices[endWi];
    const prefixPunct = (tokens[firstTokenIdx].match(/^[^a-zA-ZÀ-ÿ0-9]+/) || [''])[0];
    const suffixPunct = (tokens[lastTokenIdx].match(/[^a-zA-ZÀ-ÿ0-9]+$/) || [''])[0];

    tokens[firstTokenIdx] = `${prefixPunct}${total}${suffixPunct}`;
    for (let k = firstTokenIdx + 1; k <= lastTokenIdx; k++) {
      tokens[k] = '';
    }

    wi = endWi + 1;
  }

  let out = tokens.join('').replace(/\s+/g, ' ').trim();

  // 1. "um vírgula oitenta" / "2 virgula 5" / "0 ponto 60" -> decimal direto
  out = out.replace(
    /(\d+)\s+(?:virgula|vírgula|ponto)\s+(\d+)/gi,
    (_, intPart, decPart) => `${intPart}.${decPart}`
  );

  // 2. "zero sessenta" / "0 60" -> "0.60"
  out = out.replace(/\b0\s+(\d{1,2})\b/g, (_, decPart) => `0.${decPart}`);

  // 3. "<N> (metro|metros|m|cm|centimetro|centimetros)? e (meio|meia)" -> "<N + 0.5> <unidade>"
  out = out.replace(
    /(\d+(?:[.,]\d+)?)\s*(metros?|m|cent[ií]metros?|cm|mil[ií]metros?|mm)?\s+e\s+(?:meio|meia)\b/gi,
    (_, numStr, unitStr) => {
      const val = parseFloat(numStr.replace(',', '.')) + 0.5;
      return unitStr ? `${val} ${unitStr}` : `${val}`;
    }
  );

  // 4. "<1..9> (metros?|m)? e <1..99>" -> formato falado brasileiro "dois e vinte" = 2.20m, "um e oitenta" = 1.80m
  out = out.replace(
    /\b([1-9])\s*(metros?|m)?\s+e\s+(\d{1,2})\s*(cm|cent[ií]metros?)?\b/gi,
    (_, mPart, mUnit, cmPart, cmUnit) => {
      const hasExplicitUnit = Boolean(mUnit || cmUnit);
      const frac =
        cmPart.length === 1 && !hasExplicitUnit
          ? Number(cmPart) / 10
          : Number(cmPart) / 100;
      return (Number(mPart) + frac).toFixed(2);
    }
  );

  return out;
}

/**
 * Identifica se o texto menciona alguma madeira cadastrada no catálogo.
 * Retorna { matchedWood, cleanedText }.
 */
function extractCatalogWood(rawText, woods = []) {
  if (!Array.isArray(woods) || woods.length === 0) {
    return { matchedWood: null, cleanedText: rawText };
  }

  const normText = stripAccents(rawText).toLowerCase();

  // 1º: Tenta casar o nome completo da madeira (ordenado do maior nome para o menor)
  const sortedWoods = [...woods].sort((a, b) => (b.name?.length || 0) - (a.name?.length || 0));

  for (const wood of sortedWoods) {
    const fullNorm = stripAccents(wood.name || '').toLowerCase().trim();
    if (fullNorm.length < 3) continue;

    const escaped = fullNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regexFull = new RegExp(`(?:\\b(?:em|de|na|no|madeira)\\s+)?\\b${escaped}\\b`, 'i');
    const normMatch = normText.match(regexFull);
    if (normMatch) {
      const cleaned = removeSpanByNormalizedMatch(rawText, normMatch.index, normMatch[0].length);
      return { matchedWood: wood, cleanedText: cleaned };
    }
  }

  // 2º: Tenta casar palavra-chave distintiva da espécie (ex: "angelim", "freijo", "cedro", "cumaru", "pinus", "ipe")
  for (const wood of sortedWoods) {
    const words = stripAccents(wood.name || '')
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !WOOD_STOP_WORDS.has(w));

    for (const token of words) {
      const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regexToken = new RegExp(`(?:\\b(?:em|de|madeira)\\s+)?\\b${escaped}\\b`, 'i');
      const normMatch = normText.match(regexToken);
      if (normMatch) {
        const cleaned = removeSpanByNormalizedMatch(rawText, normMatch.index, normMatch[0].length);
        return { matchedWood: wood, cleanedText: cleaned };
      }
    }
  }

  return { matchedWood: null, cleanedText: rawText };
}

/**
 * Remove um trecho do texto original preservando acentos do restante (mapeamento 1:1 via NFD base chars).
 */
function removeSpanByNormalizedMatch(original, startIdx, length) {
  // Como stripAccents preserva 1 caractere base para cada letra acentuada em pt-BR:
  const before = original.slice(0, startIdx);
  const after = original.slice(startIdx + length);
  return `${before} ${after}`.replace(/\s+/g, ' ').trim();
}

/**
 * Converte um valor numérico extraído + unidade opcional para METROS (Comprimento / Largura).
 */
function convertLinearMeasureToMeters(value, unitRaw) {
  const unit = stripAccents(unitRaw || '').toLowerCase();
  if (unit.startsWith('mm') || unit.startsWith('milimetro')) {
    return value / 1000;
  }
  if (unit.startsWith('cm') || unit.startsWith('centimetro')) {
    return value / 100;
  }
  if (unit.startsWith('m')) {
    return value;
  }
  // Sem unidade explícita: valores >= 10 em marcenaria são centímetros (ex: "90" -> 0,90m; "150" -> 1,50m)
  if (value >= 10) {
    return value / 100;
  }
  return value;
}

/**
 * Converte um valor numérico extraído + unidade opcional para CENTÍMETROS (Espessura).
 */
function convertThicknessToCm(value, unitRaw) {
  const unit = stripAccents(unitRaw || '').toLowerCase();
  if (unit.startsWith('mm') || unit.startsWith('milimetro')) {
    return value / 10;
  }
  if (unit.startsWith('m') && !unit.startsWith('mm') && !unit.startsWith('milimetro')) {
    // Caso raro: "0,03 metros" -> 3,0 cm
    if (value < 0.5) return value * 100;
  }
  return value;
}

/**
 * Interpreta uma frase completa ditada pelo marceneiro.
 * @param {string} transcript Texto reconhecido pelo SpeechRecognition (pt-BR)
 * @param {Array} catalogWoods Lista de madeiras cadastradas no catálogo
 * @returns {{
 *   ok: boolean,
 *   rawTranscript: string,
 *   description: string | null,
 *   matchedWood: object | null,
 *   comprimentoM: number | null,
 *   larguraM: number | null,
 *   espessuraCm: number | null
 * }}
 */
export function parseCarpentryVoiceCommand(transcript, catalogWoods = []) {
  const rawTranscript = String(transcript || '').trim();
  if (!rawTranscript) {
    return {
      ok: false,
      rawTranscript: '',
      description: null,
      matchedWood: null,
      comprimentoM: null,
      larguraM: null,
      espessuraCm: null
    };
  }

  // 1. Extrai madeira do catálogo se mencionada na frase
  const { matchedWood, cleanedText: textWithoutWood } = extractCatalogWood(rawTranscript, catalogWoods);

  // 2. Converte numerais falados em português ("dois e vinte", "um metro e meio", "noventa", etc.)
  const normalizedNumbersText = replaceSpokenPortugueseNumbers(textWithoutWood);

  // 3. Verifica se há espessura explícita precedida por "espessura" ou "grossura"
  let explicitThicknessCm = null;
  let workingText = normalizedNumbersText;

  const explicitThickRegex =
    /(?:com\s+|de\s+|e\s+)?(?:espessura|grossura)\s*(?:de\s+)?(\d+(?:[.,]\d+)?)\s*(mil[ií]metros?|mm|cent[ií]metros?|cm|metros?|m)?/i;
  const thickMatch = workingText.match(explicitThickRegex);
  if (thickMatch) {
    const rawVal = parseFloat(thickMatch[1].replace(',', '.'));
    if (Number.isFinite(rawVal) && rawVal > 0) {
      explicitThicknessCm = Math.round(convertThicknessToCm(rawVal, thickMatch[2]) * 100) / 100;
    }
    workingText = `${workingText.slice(0, thickMatch.index)} ${workingText.slice(
      thickMatch.index + thickMatch[0].length
    )}`
      .replace(/\s+/g, ' ')
      .trim();
  }

  // 4. Localiza todas as medidas numéricas restantes na frase (com suas unidades opcionais)
  const measureRegex = /(\d+(?:[.,]\d+)?)\s*(mil[ií]metros?|mm|cent[ií]metros?|cm|metros?|m)?\b/gi;
  const tokens = [];
  let match;
  while ((match = measureRegex.exec(workingText)) !== null) {
    const num = parseFloat(match[1].replace(',', '.'));
    if (Number.isFinite(num) && num > 0) {
      tokens.push({
        value: num,
        unit: match[2] || '',
        index: match.index,
        endIndex: match.index + match[0].length
      });
    }
  }

  // 5. Extrai a descrição limpa da peça (texto falado antes da primeira medida)
  let description = null;
  const descEndIndex = tokens.length > 0 ? tokens[0].index : workingText.length;
  let rawDesc = workingText.slice(0, descEndIndex).trim();

  // Remove conectivos finais soltos antes das medidas ("de", "com", "medindo", "tamanho", "por", "em")
  rawDesc = rawDesc
    .replace(/\b(?:medindo|medida|medidas|tamanho|com|de|do|da|em|por|x|vezes)\s*$/i, '')
    .replace(/\b(?:com|de|em)\s*$/i, '')
    .trim();

  if (rawDesc && /[a-zA-ZÀ-ÿ]{2,}/.test(rawDesc)) {
    description = capitalizeSentence(rawDesc);
  }

  // 6. Atribui Comprimento (m), Largura (m) e Espessura (cm)
  let comprimentoM = null;
  let larguraM = null;
  let espessuraCm = explicitThicknessCm;

  if (tokens.length >= 1) {
    comprimentoM = Math.round(convertLinearMeasureToMeters(tokens[0].value, tokens[0].unit) * 1000) / 1000;
  }
  if (tokens.length >= 2) {
    larguraM = Math.round(convertLinearMeasureToMeters(tokens[1].value, tokens[1].unit) * 1000) / 1000;
  }
  if (tokens.length >= 3 && espessuraCm === null) {
    espessuraCm = Math.round(convertThicknessToCm(tokens[2].value, tokens[2].unit) * 100) / 100;
  }

  const hasAnyExtracted =
    Boolean(description) ||
    Boolean(matchedWood) ||
    comprimentoM !== null ||
    larguraM !== null ||
    espessuraCm !== null;

  return {
    ok: hasAnyExtracted,
    rawTranscript,
    description,
    matchedWood,
    comprimentoM,
    larguraM,
    espessuraCm
  };
}

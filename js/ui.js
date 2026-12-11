/**
 * Módulo de Interface do Usuário (UI) — Marcenaria do Balbino
 * Design System Dark Premium de Marcenaria Artesanal (#120B07, #1C130E, #E6C280, #FFF8F0).
 */

import {
  formatBRL,
  formatDecimalBR,
  formatPieceDimensions,
  calculateQuoteSummary,
  STANDARD_THICKNESS_CM
} from './calculations.js';
import {
  WOOD_SWATCHES,
  getProceduralWoodAssets,
  resolveWoodPreviewUrl
} from './textures.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function refreshIcons(root = document) {
  try {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      const icons = window.lucide.icons;
      if (icons) {
        window.lucide.createIcons({
          icons,
          attrs: { 'stroke-width': 2.1 },
          nameAttr: 'data-lucide',
          root
        });
      } else {
        window.lucide.createIcons();
      }
    }
  } catch (err) {
    console.warn('Aviso ao renderizar ícones Lucide:', err);
  }
}

export function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const colors =
    type === 'error'
      ? 'bg-[#3A1212]/90 backdrop-blur-md text-[#F5ECE1] border-red-400/50'
      : type === 'info'
        ? 'bg-[#180F0A]/88 backdrop-blur-md text-[#F5ECE1] border-[#D9A050]/45'
        : 'bg-[#180F0A]/88 backdrop-blur-md text-[#F5ECE1] border-[#E8C688]/65';

  const icon =
    type === 'error' ? 'alert-circle' : type === 'info' ? 'info' : 'check-circle-2';

  const el = document.createElement('div');
  el.className = `pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-2xl border ${colors} text-xs font-semibold transition-all duration-200 opacity-0 -translate-y-2`;
  el.innerHTML = `
    <i data-lucide="${icon}" class="w-4 h-4 text-[#E8C688] shrink-0"></i>
    <span class="leading-snug">${escapeHtml(message)}</span>
  `;

  container.appendChild(el);
  refreshIcons(el);

  requestAnimationFrame(() => {
    el.classList.remove('opacity-0', '-translate-y-2');
  });

  setTimeout(() => {
    el.classList.add('opacity-0', '-translate-y-2');
    setTimeout(() => el.remove(), 220);
  }, 2800);
}

export function toggleSheet(sheetId, open) {
  const el = document.getElementById(sheetId);
  if (!el) return;
  if (open) {
    el.classList.add('open');
    document.body.style.overflow = 'hidden';
  } else {
    el.classList.remove('open');
    const anyOpen = document.querySelector('.sheet-backdrop.open');
    if (!anyOpen) {
      document.body.style.overflow = '';
    }
  }
}

/**
 * Renderiza o carrossel horizontal de seleção de madeira na tela de Novo Orçamento.
 */
export function renderWoodCarousel(woods, selectedWoodId) {
  const container = document.getElementById('wood-carousel');
  if (!container) return;

  container.innerHTML = woods
    .map((wood) => {
      const isSelected = wood.id === selectedWoodId;
      const imgSrc = resolveWoodPreviewUrl(wood);
      return `
        <button
          type="button"
          data-select-wood="${escapeHtml(wood.id)}"
          class="wood-card tap-scale shrink-0 w-36 rounded-2xl overflow-hidden text-left transition-all ${isSelected
          ? 'lux-card border-[#E8C688] ring-2 ring-[#E8C688]/45 shadow-[0_6px_20px_rgba(232,198,136,0.24)]'
          : 'lux-card opacity-88 hover:opacity-100'
        }"
        >
          <div class="relative h-14 w-full bg-[#120B07]/60 overflow-hidden">
            <img src="${imgSrc}" alt="${escapeHtml(wood.name)}" class="w-full h-full object-cover" loading="lazy" />
            ${isSelected
          ? `<span class="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#E8C688] text-[#1A1008] flex items-center justify-center shadow">
                     <i data-lucide="check" class="w-3.5 h-3.5"></i>
                   </span>`
          : ''
        }
          </div>
          <div class="p-2.5">
            <p class="text-xs font-bold text-[#F5ECE1] truncate">${escapeHtml(wood.name)}</p>
            <p class="text-[11px] tabular-nums font-semibold text-[#E8C688] mt-0.5">
              ${formatBRL(wood.meterPrice)}<span class="text-[10px] font-normal text-[#D6C6B6]">/m²</span>
            </p>
          </div>
        </button>
      `;
    })
    .join('');

  refreshIcons(container);
}

/**
 * Atualiza os indicadores ao vivo do palco 3D e do formulário conforme madeira / C x L x E.
 */
export function renderLivePiecePreview({ wood, metrics, previewLength, previewWidth }) {
  if (!wood) return;

  const hudWoodName = document.getElementById('hud-wood-name');
  const hudDimensions = document.getElementById('hud-dimensions');
  const hudFactor = document.getElementById('hud-factor-badge');
  const hudMeterPrice = document.getElementById('hud-meter-price');
  const ruleCaption = document.getElementById('thickness-rule-caption');
  const previewPrice = document.getElementById('live-piece-preview');
  const areaBadge = document.getElementById('live-area-badge');

  if (hudWoodName) hudWoodName.textContent = wood.name;
  if (hudDimensions) {
    hudDimensions.textContent = formatPieceDimensions(
      previewLength,
      previewWidth,
      metrics.espessura
    );
  }
  if (hudFactor) hudFactor.textContent = `${formatDecimalBR(metrics.thicknessFactor, 2)}×`;
  if (hudMeterPrice) hudMeterPrice.textContent = `${formatBRL(metrics.adjustedM2Price)}/m²`;

  if (areaBadge) {
    areaBadge.textContent = `${formatDecimalBR(metrics.totalAreaM2, 2)} m²`;
  }

  if (ruleCaption) {
    if (Math.abs(metrics.espessura - STANDARD_THICKNESS_CM) < 0.01) {
      ruleCaption.textContent = `Padrão 2,0 cm • ${formatBRL(metrics.adjustedM2Price)}/m²`;
    } else {
      ruleCaption.textContent = `${formatDecimalBR(metrics.thicknessFactor, 2)}× do padrão 2cm → ${formatBRL(metrics.adjustedM2Price)}/m²`;
    }
  }

  if (previewPrice) {
    previewPrice.textContent = formatBRL(metrics.subtotal);
  }

  // Destaca chip ativo de espessura em ouro metálico escovado vs vidro fumê
  document.querySelectorAll('[data-thick-chip]').forEach((btn) => {
    const chipVal = Number(btn.getAttribute('data-thick-chip'));
    const active = Math.abs(chipVal - metrics.espessura) < 0.02;
    btn.className = active
      ? 'tap-scale lux-gold-btn py-1.5 rounded-lg text-xs tabular-nums font-bold'
      : 'tap-scale lux-glass-btn py-1.5 rounded-lg text-xs tabular-nums font-semibold text-[#D6C6B6]';
  });
}

/**
 * Sincroniza os campos inline de Cliente do Orçamento com o rascunho atual.
 */
export function renderInlineClientFields(draft) {
  const clientInput = document.getElementById('input-inline-client-name');
  const projectInput = document.getElementById('input-inline-project-name');
  const phoneInput = document.getElementById('input-inline-client-phone');

  if (clientInput && document.activeElement !== clientInput) {
    clientInput.value = draft.clientName || '';
  }
  if (projectInput && document.activeElement !== projectInput) {
    projectInput.value = draft.projectName || '';
  }
  if (phoneInput && document.activeElement !== phoneInput) {
    phoneInput.value = draft.clientPhone || '';
  }
}

/**
 * Renderiza a lista de peças adicionadas ao orçamento atual + totais e badges.
 */
export function renderQuoteItemsAndTotals(draft, woods) {
  const listEl = document.getElementById('quote-items-list');
  const countLabel = document.getElementById('pieces-count-label');
  const woodSubtotalInline = document.getElementById('wood-subtotal-inline');
  const laborBadge = document.getElementById('labor-calculated-badge');
  const stickyTotal = document.getElementById('sticky-grand-total');
  const navItemsBadge = document.getElementById('badge-nav-items');

  const summary = calculateQuoteSummary(draft.items, draft.labor);

  if (countLabel) countLabel.textContent = String(draft.items.length);
  if (woodSubtotalInline) woodSubtotalInline.textContent = `Madeiras: ${formatBRL(summary.woodSubtotal)}`;
  if (laborBadge) {
    const pctSuffix =
      draft.labor?.type === 'percentage' && Number(draft.labor?.value) > 0
        ? ` (${formatDecimalBR(draft.labor.value, 0)}%)`
        : '';
    laborBadge.textContent = `+ ${formatBRL(summary.laborAmount)}${pctSuffix}`;
  }
  if (stickyTotal) stickyTotal.textContent = formatBRL(summary.grandTotal);

  // Card de Total Estimado + Fechar & PDF: só aparece no fim do formulário quando houver peças
  const checkoutCard = document.getElementById('checkout-summary-card');
  if (checkoutCard) checkoutCard.classList.toggle('hidden', draft.items.length === 0);

  if (navItemsBadge) {
    if (draft.items.length > 0) {
      navItemsBadge.textContent = String(draft.items.length);
      navItemsBadge.classList.remove('hidden');
      navItemsBadge.classList.add('inline-flex');
    } else {
      navItemsBadge.classList.add('hidden');
      navItemsBadge.classList.remove('inline-flex');
    }
  }

  // Estado dos botões de Mão de Obra
  const btnFixed = document.getElementById('btn-labor-fixed');
  const btnPct = document.getElementById('btn-labor-percent');
  const prefixEl = document.getElementById('labor-prefix');
  const suffixEl = document.getElementById('labor-suffix');
  const pctChips = document.getElementById('labor-percent-chips');
  const inputLabor = document.getElementById('input-labor-value');

  const isPct = draft.labor?.type === 'percentage';
  if (btnFixed && btnPct) {
    btnFixed.setAttribute('aria-pressed', String(!isPct));
    btnPct.setAttribute('aria-pressed', String(isPct));
    btnFixed.className = !isPct
      ? 'tap-scale lux-gold-btn py-2.5 px-3 rounded-lg text-xs font-bold transition-all truncate'
      : 'tap-scale py-2.5 px-3 rounded-lg text-xs font-semibold transition-all text-[#D6C6B6] hover:text-[#F5ECE1] truncate';
    btnPct.className = isPct
      ? 'tap-scale lux-gold-btn py-2.5 px-3 rounded-lg text-xs font-bold transition-all truncate'
      : 'tap-scale py-2.5 px-3 rounded-lg text-xs font-semibold transition-all text-[#D6C6B6] hover:text-[#F5ECE1] truncate';
  }
  if (prefixEl) prefixEl.classList.toggle('hidden', isPct);
  if (suffixEl) suffixEl.classList.toggle('hidden', !isPct);
  if (pctChips) {
    pctChips.classList.toggle('hidden', !isPct);
    pctChips.classList.toggle('grid', isPct);
  }
  if (inputLabor) {
    inputLabor.style.paddingLeft = isPct ? '0.875rem' : '2.5rem';
    inputLabor.placeholder = isPct ? 'Ex: 30' : '0,00';
    if (document.activeElement !== inputLabor) {
      inputLabor.value = draft.labor?.value ? String(draft.labor.value).replace('.', ',') : '';
    }
  }

  // Banner de edição de orçamento existente
  const editBanner = document.getElementById('editing-banner');
  const editBannerText = document.getElementById('editing-banner-text');
  if (editBanner) {
    if (draft.editingQuoteId) {
      editBanner.classList.remove('hidden');
      editBanner.classList.add('flex');
      if (editBannerText) {
        editBannerText.textContent = `Editando: ${draft.clientName || draft.projectName || 'Orçamento salvo'}`;
      }
    } else {
      editBanner.classList.add('hidden');
      editBanner.classList.remove('flex');
    }
  }

  if (!listEl) return summary;

  if (draft.items.length === 0) {
    listEl.innerHTML = `
      <div class="lux-card rounded-2xl border-dashed p-6 text-center">
        <div class="w-10 h-10 rounded-full lux-glass-btn text-[#E8C688] flex items-center justify-center mx-auto mb-2">
          <i data-lucide="layers" class="w-5 h-5"></i>
        </div>
        <p class="text-xs font-semibold text-[#F5ECE1]">Nenhuma peça adicionada ainda</p>
        <p class="text-[11px] text-[#D6C6B6] mt-0.5">
          Escolha a madeira acima, informe Comprimento × Largura e toque em <strong class="text-[#E8C688]">Adicionar Peça</strong>.
        </p>
      </div>
    `;
    refreshIcons(listEl);
    return summary;
  }

  const woodMap = new Map(woods.map((w) => [w.id, w]));

  listEl.innerHTML = draft.items
    .map((item) => {
      const woodObj = woodMap.get(item.woodId);
      const thumb = woodObj
        ? resolveWoodPreviewUrl(woodObj)
        : item.woodThumb || getProceduralWoodAssets('angelim', 128, 64).dataUrl;

      const comp = item.comprimento ?? item.metragem ?? 0;
      const larg = item.largura ?? 1;
      const dimsLabel = formatPieceDimensions(comp, larg, item.espessura);
      const totalArea = comp * larg * (item.quantidade || 1);

      return `
        <div class="lux-card rounded-2xl p-3 flex items-center gap-3">
          <img
            src="${thumb}"
            alt="${escapeHtml(item.woodName)}"
            class="w-12 h-12 rounded-xl object-cover shrink-0 border border-[#D9A050]/35"
          />

          <div class="min-w-0 flex-1">
            <div class="flex items-start justify-between gap-2">
              <p class="text-xs font-bold text-[#F5ECE1] truncate">
                ${escapeHtml(item.description)}
              </p>
              <strong class="tabular-nums text-xs font-bold text-[#E8C688] shrink-0 whitespace-nowrap">
                ${formatBRL(item.subtotal)}
              </strong>
            </div>

            <p class="text-[11px] text-[#E8C688] font-medium truncate mt-0.5">
              ${escapeHtml(item.woodName)} • <span class="tabular-nums text-[#D6C6B6]">${dimsLabel}</span>
            </p>

            <div class="flex items-center justify-between mt-1.5 gap-1">
              <span class="text-[11px] tabular-nums text-[#D6C6B6]/80 truncate">
                ${item.quantidade} un • ${formatDecimalBR(totalArea, 2)}m² (${formatBRL(item.adjustedM2Price ?? item.adjustedMeterPrice)}/m²)
              </span>

              <div class="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  data-item-qty-delta="-1"
                  data-item-id="${escapeHtml(item.id)}"
                  class="tap-scale lux-glass-btn w-7 h-7 rounded-lg text-[#E8C688] flex items-center justify-center"
                  aria-label="Diminuir quantidade da peça"
                >
                  <i data-lucide="minus" class="w-3 h-3"></i>
                </button>
                <button
                  type="button"
                  data-item-qty-delta="1"
                  data-item-id="${escapeHtml(item.id)}"
                  class="tap-scale lux-glass-btn w-7 h-7 rounded-lg text-[#E8C688] flex items-center justify-center"
                  aria-label="Aumentar quantidade da peça"
                >
                  <i data-lucide="plus" class="w-3 h-3"></i>
                </button>
                <button
                  type="button"
                  data-remove-item="${escapeHtml(item.id)}"
                  class="tap-scale w-7 h-7 rounded-lg bg-red-950/60 border border-red-500/35 text-red-200 flex items-center justify-center ml-0.5"
                  aria-label="Remover peça"
                >
                  <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                </button>
              </div>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  refreshIcons(listEl);
  return summary;
}

/**
 * Atualiza prévia do modal de fechamento (incluindo estado do interruptor "Discriminar mão de obra no PDF").
 */
export function renderCheckoutSummaryPreview(draft) {
  const summary = calculateQuoteSummary(draft.items, draft.labor);
  const discriminate = draft.discriminateLaborInPdf !== false;

  const toggleEl = document.getElementById('toggle-discriminate-labor');
  const hintEl = document.getElementById('pdf-labor-mode-hint');
  const breakdownEl = document.getElementById('checkout-preview-breakdown');
  const woodSubEl = document.getElementById('checkout-wood-subtotal');
  const laborEl = document.getElementById('checkout-labor-total');
  const grandEl = document.getElementById('checkout-grand-total');

  if (toggleEl) toggleEl.checked = discriminate;
  if (woodSubEl) woodSubEl.textContent = formatBRL(summary.woodSubtotal);
  if (laborEl) laborEl.textContent = formatBRL(summary.laborAmount);
  if (grandEl) grandEl.textContent = formatBRL(summary.grandTotal);

  if (breakdownEl) {
    breakdownEl.classList.toggle('hidden', !discriminate);
  }
  if (hintEl) {
    hintEl.textContent = discriminate
      ? 'Ativado: PDF mostra Subtotal Madeiras, Mão de Obra e Total Geral.'
      : 'Desativado: PDF oculta a mão de obra e exibe apenas o Total Geral já somado.';
  }
}

/**
 * Renderiza a Aba Madeiras (catálogo completo com edição e exclusão).
 */
export function renderWoodsCatalog(woods) {
  const listEl = document.getElementById('woods-catalog-list');
  if (!listEl) return;

  listEl.innerHTML = woods
    .map((wood) => {
      const imgUrl = resolveWoodPreviewUrl(wood);
      const isCamera = Boolean(wood.customImage);
      return `
        <article class="lux-card rounded-2xl p-3.5 flex items-center gap-3.5">
          <div class="relative w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-[#D9A050]/35 bg-[#120B07]/60">
            <img src="${imgUrl}" alt="${escapeHtml(wood.name)}" class="w-full h-full object-cover" />
            ${isCamera
          ? `<span class="absolute bottom-1 right-1 w-5 h-5 rounded-full bg-black/75 text-[#E8C688] flex items-center justify-center" title="Foto da câmera">
                     <i data-lucide="camera" class="w-3 h-3"></i>
                   </span>`
          : ''
        }
          </div>

          <div class="min-w-0 flex-1">
            <h3 class="text-sm font-bold text-[#F5ECE1] truncate">${escapeHtml(wood.name)}</h3>
            <p class="text-[11px] text-[#D6C6B6] mt-0.5">Espessura padrão: 2,0 cm</p>
            <p class="tabular-nums text-sm font-bold text-[#E8C688] mt-1">
              ${formatBRL(wood.meterPrice)} <span class="text-[11px] font-medium text-[#D6C6B6]">/ m²</span>
            </p>
          </div>

          <div class="flex flex-col gap-1.5 shrink-0">
            <button
              type="button"
              data-edit-wood="${escapeHtml(wood.id)}"
              class="tap-scale lux-glass-btn h-9 px-3 rounded-xl text-[#E8C688] text-xs font-semibold flex items-center gap-1"
            >
              <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
              <span>Editar</span>
            </button>
            <button
              type="button"
              data-delete-wood="${escapeHtml(wood.id)}"
              class="tap-scale h-8 px-3 rounded-xl bg-red-950/55 hover:bg-red-900/60 border border-red-500/30 text-red-200 text-[11px] font-semibold flex items-center justify-center gap-1"
            >
              <i data-lucide="trash-2" class="w-3 h-3"></i>
              <span>Excluir</span>
            </button>
          </div>
        </article>
      `;
    })
    .join('');

  refreshIcons(listEl);
}

/**
 * Renderiza a grade 2x6 com as 12 amostras quadradas reais de madeira sem nomes predefinidos.
 */
export function renderWoodPresetSelector(selectedSwatchId, hasCustomPhoto) {
  const grid = document.getElementById('wood-presets-grid');
  if (!grid) return;

  grid.innerHTML = WOOD_SWATCHES.map((swatch) => {
    const isActive = !hasCustomPhoto && swatch.id === selectedSwatchId;
    return `
      <button
        type="button"
        data-swatch-choice="${swatch.id}"
        data-swatch-src="${swatch.src}"
        aria-label="Amostra de madeira ${swatch.index}"
        aria-pressed="${isActive ? 'true' : 'false'}"
        class="wood-swatch-btn tap-scale ${isActive ? 'is-selected' : 'opacity-90 hover:opacity-100'}"
      >
        <img src="${swatch.src}" alt="" loading="lazy" draggable="false" />
        ${isActive
        ? `<span class="wood-swatch-check" aria-hidden="true">
             <svg viewBox="0 0 16 16" class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
               <path d="M3.5 8.3 6.6 11.4 12.6 4.8" />
             </svg>
           </span>`
        : ''
      }
      </button>
    `;
  }).join('');
}

/**
 * Renderiza a Aba Histórico de Orçamentos salvos no localStorage
 * destacando o Nome do Cliente como título principal do orçamento.
 */
export function renderQuotesHistory(history, searchQuery = '') {
  const listEl = document.getElementById('history-list');
  const totalKpi = document.getElementById('kpi-history-total');
  const countKpi = document.getElementById('kpi-history-count');
  const navBadge = document.getElementById('badge-nav-history');

  const grandSum = history.reduce((acc, q) => {
    const s = calculateQuoteSummary(q.items, q.labor);
    return acc + s.grandTotal;
  }, 0);

  if (totalKpi) totalKpi.textContent = formatBRL(grandSum);
  if (countKpi) countKpi.textContent = String(history.length);

  if (navBadge) {
    if (history.length > 0) {
      navBadge.textContent = String(history.length);
      navBadge.classList.remove('hidden');
      navBadge.classList.add('inline-flex');
    } else {
      navBadge.classList.add('hidden');
      navBadge.classList.remove('inline-flex');
    }
  }

  if (!listEl) return;

  const qNorm = searchQuery.trim().toLowerCase();
  const filtered = qNorm
    ? history.filter(
      (q) =>
        String(q.clientName || '').toLowerCase().includes(qNorm) ||
        String(q.projectName || '').toLowerCase().includes(qNorm) ||
        String(q.code || '').toLowerCase().includes(qNorm)
    )
    : history;

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="col-span-full lux-card rounded-2xl p-8 text-center">
        <div class="w-12 h-12 rounded-2xl lux-glass-btn text-[#E8C688] flex items-center justify-center mx-auto mb-3">
          <i data-lucide="clipboard-list" class="w-6 h-6"></i>
        </div>
        <p class="font-editorial text-base font-semibold text-[#E8C688]">
          ${history.length === 0 ? 'Nenhum orçamento salvo ainda' : 'Nenhum resultado encontrado'}
        </p>
        <p class="text-xs text-[#D6C6B6] mt-1">
          ${history.length === 0
        ? 'Monte um orçamento na tela principal e feche para gerar o PDF e salvar aqui automaticamente.'
        : 'Tente buscar por outro nome de cliente ou projeto.'
      }
        </p>
      </div>
    `;
    refreshIcons(listEl);
    return;
  }

  listEl.innerHTML = filtered
    .map((quote) => {
      const summary = calculateQuoteSummary(quote.items, quote.labor);
      const dateStr = quote.createdAt
        ? new Date(quote.createdAt).toLocaleDateString('pt-BR', {
          day: '2-digit',
          month: '2-digit',
          year: '2-digit'
        })
        : 'Hoje';
      const isApproved = quote.status === 'aprovado';
      const laborModeText =
        quote.discriminateLaborInPdf !== false ? 'Mão de obra discriminada' : 'Mão de obra oculta no PDF';

      const primaryClientTitle = (quote.clientName || '').trim() || 'Cliente sem nome';
      const secondaryProject = (quote.projectName || '').trim() || 'Móvel Sob Medida';

      return `
        <article class="lux-card rounded-2xl p-4 space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="tabular-nums text-[10px] font-bold px-2 py-0.5 rounded lux-glass-btn text-[#E8C688]">
                  ${escapeHtml(quote.code || 'ORÇ')}
                </span>
                <span class="text-[11px] text-[#D6C6B6] font-medium tabular-nums">${dateStr}</span>
              </div>
              <h3 class="text-sm font-bold text-[#F5ECE1] mt-1 truncate">
                ${escapeHtml(primaryClientTitle)}
              </h3>
              <p class="text-xs text-[#D6C6B6] truncate">
                ${escapeHtml(secondaryProject)}
                ${quote.clientPhone ? ` • <span class="tabular-nums">${escapeHtml(quote.clientPhone)}</span>` : ''}
              </p>
            </div>

            <button
              type="button"
              data-toggle-status="${escapeHtml(quote.id)}"
              class="tap-scale shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap ${isApproved
          ? 'bg-emerald-950/70 text-emerald-300 border-emerald-500/40'
          : 'lux-glass-btn text-[#E8C688]'
        }"
              title="Toque para alternar status"
            >
              ${isApproved ? '✓ Aprovado' : 'Pendente'}
            </button>
          </div>

          <div class="flex items-center justify-between py-2 px-3 rounded-xl lux-subcard">
            <div class="text-[11px] text-[#D6C6B6] truncate pr-2">
              <span class="tabular-nums">${summary.totalPiecesCount} peça(s)</span>
              <span class="mx-1">•</span>
              <span>${laborModeText}</span>
            </div>
            <strong class="tabular-nums text-sm font-bold text-[#E8C688] whitespace-nowrap shrink-0">
              ${formatBRL(summary.grandTotal)}
            </strong>
          </div>

          <div class="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              data-history-whatsapp="${escapeHtml(quote.id)}"
              class="tap-scale col-span-2 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <i data-lucide="share-2" class="w-3.5 h-3.5"></i>
              <span>WhatsApp PDF</span>
            </button>

            <button
              type="button"
              data-history-pdf="${escapeHtml(quote.id)}"
              class="tap-scale lux-gold-btn h-10 rounded-xl text-xs font-bold flex items-center justify-center gap-1"
              title="Baixar PDF"
            >
              <i data-lucide="file-down" class="w-3.5 h-3.5"></i>
              <span>PDF</span>
            </button>

            <div class="grid grid-cols-2 gap-1">
              <button
                type="button"
                data-history-load="${escapeHtml(quote.id)}"
                class="tap-scale lux-glass-btn h-10 rounded-xl text-[#E8C688] flex items-center justify-center"
                title="Abrir no editor"
                aria-label="Editar orçamento"
              >
                <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
              </button>
              <button
                type="button"
                data-history-delete="${escapeHtml(quote.id)}"
                class="tap-scale h-10 rounded-xl bg-red-950/55 border border-red-500/30 text-red-200 flex items-center justify-center"
                title="Excluir do histórico"
                aria-label="Excluir orçamento"
              >
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  refreshIcons(listEl);
}

/**
 * Renderiza a Aba Galeria de Projetos da Marcenaria.
 */
export function renderProjectsGallery(photos = []) {
  const gridEl = document.getElementById('gallery-grid');
  const countEl = document.getElementById('gallery-count-label');

  if (countEl) {
    countEl.textContent =
      photos.length === 1 ? '1 projeto cadastrado' : `${photos.length} projetos cadastrados`;
  }

  if (!gridEl) return;

  if (photos.length === 0) {
    gridEl.innerHTML = `
      <div class="col-span-full lux-card rounded-2xl p-8 text-center">
        <div class="w-14 h-14 rounded-2xl lux-glass-btn text-[#E8C688] flex items-center justify-center mx-auto mb-3">
          <i data-lucide="images" class="w-7 h-7"></i>
        </div>
        <h3 class="font-editorial text-base font-semibold text-[#E8C688]">Sua Galeria de Móveis está vazia</h3>
        <p class="text-xs text-[#D6C6B6] mt-1 max-w-xs mx-auto leading-relaxed">
          Fotografe seus móveis prontos ou escolha fotos do celular para apresentar seu portfólio aos clientes em tela cheia.
        </p>
        <button
          type="button"
          data-open-gallery-add="true"
          class="tap-scale lux-gold-btn mt-4 h-11 px-4 rounded-xl font-bold text-xs inline-flex items-center gap-2"
        >
          <i data-lucide="camera" class="w-4 h-4"></i>
          <span>Adicionar Primeira Foto</span>
        </button>
      </div>
    `;
    refreshIcons(gridEl);
    return;
  }

  gridEl.innerHTML = photos
    .map((photo, index) => {
      const titleText = photo.title ? escapeHtml(photo.title) : 'Projeto Sob Medida';
      const dateStr = photo.createdAt
        ? new Date(photo.createdAt).toLocaleDateString('pt-BR', {
          day: '2-digit',
          month: '2-digit',
          year: '2-digit'
        })
        : '';

      return `
        <article class="group lux-card rounded-2xl overflow-hidden flex flex-col">
          <div class="relative aspect-4/3 bg-[#120B07]/60 overflow-hidden">
            <button
              type="button"
              data-gallery-view="${escapeHtml(photo.id)}"
              data-gallery-index="${index}"
              class="w-full h-full block text-left focus:outline-none"
              aria-label="Ampliar foto ${titleText}"
            >
              <img
                src="${photo.imageDataUrl}"
                alt="${titleText}"
                class="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                loading="lazy"
              />
              <span class="absolute top-2 left-2 px-2 py-1 rounded-lg bg-black/65 backdrop-blur-xs text-[#F5ECE1] text-[10px] font-semibold inline-flex items-center gap-1 border border-[#D9A050]/30">
                <i data-lucide="maximize-2" class="w-3 h-3 text-[#E8C688]"></i>
                <span>Tela cheia</span>
              </span>
            </button>

            <button
              type="button"
              data-gallery-delete="${escapeHtml(photo.id)}"
              class="tap-scale absolute top-2 right-2 w-8 h-8 rounded-full bg-black/65 hover:bg-red-600 text-white flex items-center justify-center backdrop-blur-xs shadow"
              title="Excluir foto"
              aria-label="Excluir foto"
            >
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>
          </div>

          <div class="p-2.5 flex items-center justify-between gap-2">
            <p class="text-xs font-bold text-[#F5ECE1] truncate" title="${titleText}">
              ${titleText}
            </p>
            ${dateStr ? `<span class="text-[10px] text-[#D6C6B6] tabular-nums font-medium shrink-0">${dateStr}</span>` : ''}
          </div>
        </article>
      `;
    })
    .join('');

  refreshIcons(gridEl);
}

/**
 * Controlador Principal da Aplicação (PWA) — Marcenaria do Balbino
 * Conecta UI One-Handed, Palco 3D (Three.js), Regras de Negócio, Storage Offline e PDF/WhatsApp.
 */

import {
  STANDARD_THICKNESS_CM,
  parseLocaleNumber,
  calculatePieceMetrics,
  formatDecimalBR,
  formatPhoneBR
} from './js/calculations.js';
import {
  WOOD_SWATCHES,
  getWoodSwatchById,
  resolveWoodPreviewUrl,
  resolveRealWoodTextureUrl,
  compressCameraPhoto
} from './js/textures.js';
import {
  generateId,
  getWoods,
  saveWood,
  deleteWood,
  getDraftQuote,
  saveDraftQuote,
  createEmptyDraft,
  getQuotesHistory,
  saveQuoteToHistory,
  toggleHistoryStatus,
  deleteQuoteFromHistory,
  getGalleryPhotos,
  saveGalleryPhoto,
  deleteGalleryPhoto
} from './js/storage.js';
import { WoodPlankViewer3D } from './js/viewer3d.js';
import {
  downloadQuotePdf,
  shareQuotePdfOnWhatsApp
} from './js/pdfGenerator.js';
import {
  refreshIcons,
  showToast,
  toggleSheet,
  renderWoodCarousel,
  renderLivePiecePreview,
  renderInlineClientFields,
  renderQuoteItemsAndTotals,
  renderCheckoutSummaryPreview,
  renderWoodsCatalog,
  renderWoodPresetSelector,
  renderQuotesHistory,
  renderProjectsGallery
} from './js/ui.js';
import {
  parseCarpentryVoiceCommand,
  capitalizePersonName,
  capitalizeSentence
} from './js/voiceParser.js';

class BalbinoApp {
  constructor() {
    this.activeTab = 'menu';
    this.woods = getWoods();
    this.draft = getDraftQuote();
    this.history = getQuotesHistory();
    this.gallery = getGalleryPhotos();
    this.viewer3d = null;
    this.deferredInstallPrompt = null;

    // Estado explícito da espessura atual no formulário (padrão 2.0 cm)
    this.currentThicknessCm = STANDARD_THICKNESS_CM;

    // Estado temporário da tela de cadastro/edição de madeira (12 amostras reais sem nomes predefinidos)
    this.woodFormState = {
      id: null,
      presetKey: 'angelim',
      swatchId: 'wood-03',
      textureUrl: './assets/woods/wood-03.jpg',
      customImage: null
    };

    // Estado temporário da Galeria de Projetos e Tela Cheia
    this.galleryFormImage = null;
    this.fullscreenIndex = 0;

    // Sessão única de microfone inteligente (Web Speech API pt-BR)
    this.voiceSession = {
      recognition: null,
      activeTarget: null, // 'measures' | 'client' | 'project' | null
      latestTranscript: '',
      processed: false,
      manualCancel: false
    };
  }

  init() {
    this._bindZoomGuards();
    this._bindNavigation();
    this._bindQuoteBuilderEvents();
    this._bindVoiceDictationEvents();
    this._bindCheckoutEvents();
    this._bindWoodsCatalogEvents();
    this._bindHistoryEvents();
    this._bindGalleryEvents();
    this._bindPwaAndNetworkEvents();
    this._initViewer3D();

    refreshIcons();

    const params = new URLSearchParams(window.location.search);
    const requestedTab = params.get('tab');
    const validTabs = ['menu', 'orcamento', 'madeiras', 'historico', 'galeria'];
    if (requestedTab && validTabs.includes(requestedTab)) {
      this.switchTab(requestedTab, { pushHistory: false });
    } else {
      this.switchTab('menu', { pushHistory: false });
    }

    this.syncAllViews();
  }

  /**
   * Bloqueio defensivo de zoom por pinça (2+ dedos) e gestos de zoom do Safari/WebView.
   * Toques com 1 dedo não são afetados: rolagem vertical e giro 360° da madeira 3D continuam normais.
   */
  _bindZoomGuards() {
    document.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches && e.touches.length > 1) e.preventDefault();
      },
      { passive: false }
    );

    ['gesturestart', 'gesturechange', 'gestureend'].forEach((evtName) => {
      document.addEventListener(evtName, (e) => e.preventDefault(), { passive: false });
    });
  }

  _initViewer3D() {
    const stageContainer = document.getElementById('three-stage-container');
    this.viewer3d = new WoodPlankViewer3D(stageContainer);

    const btnReset3D = document.getElementById('btn-reset-3d');
    btnReset3D?.addEventListener('click', () => {
      this.viewer3d?.resetCameraAngle();
    });
  }

  getSelectedWood() {
    return (
      this.woods.find((w) => w.id === this.draft.selectedWoodId) ||
      this.woods[0]
    );
  }

  /**
   * Atualiza de forma centralizada o estado da espessura (input numérico, slider range, cálculo e 3D).
   */
  setThickness(nextValueCm, { source = 'programmatic' } = {}) {
    const numeric = parseLocaleNumber(nextValueCm, STANDARD_THICKNESS_CM);
    const safeCm = Math.max(0.2, Math.min(30, Math.round(numeric * 100) / 100));
    this.currentThicknessCm = safeCm;

    const thickInput = document.getElementById('input-piece-thickness');
    const thickSlider = document.getElementById('slider-thickness');

    if (thickInput && source !== 'text-typing') {
      thickInput.value = formatDecimalBR(safeCm, 1);
    }

    if (thickSlider && source !== 'slider') {
      thickSlider.value = String(Math.min(8.0, Math.max(0.5, safeCm)));
    }

    this.syncLiveStageAndPreview();
  }

  getCurrentPieceFormMetrics() {
    const wood = this.getSelectedWood();
    const lengthInput = document.getElementById('input-piece-length');
    const widthInput = document.getElementById('input-piece-width');
    const qtyInput = document.getElementById('input-piece-qty');

    const rawLength = parseLocaleNumber(lengthInput?.value, 0);
    const rawWidth = parseLocaleNumber(widthInput?.value, 0);
    const qty = Math.max(1, Math.round(parseLocaleNumber(qtyInput?.value, 1)));
    const espessura = Math.max(0.2, this.currentThicknessCm || STANDARD_THICKNESS_CM);

    const metrics = calculatePieceMetrics({
      baseMeterPrice: wood?.meterPrice || 0,
      comprimento: rawLength,
      largura: rawWidth,
      quantidade: qty,
      espessura
    });

    return { wood, metrics, rawLength, rawWidth };
  }

  syncLiveStageAndPreview() {
    const { wood, metrics, rawLength, rawWidth } = this.getCurrentPieceFormMetrics();
    if (!wood) return;

    const previewLength = rawLength > 0 ? rawLength : 1.5;
    const previewWidth = rawWidth > 0 ? rawWidth : 0.6;

    this.viewer3d?.updateWood(wood);
    this.viewer3d?.updateDimensions({
      comprimento: previewLength,
      largura: previewWidth,
      thicknessCm: metrics.espessura
    });

    renderLivePiecePreview({
      wood,
      metrics,
      previewLength,
      previewWidth
    });
  }

  syncAllViews() {
    renderInlineClientFields(this.draft);
    renderWoodCarousel(this.woods, this.draft.selectedWoodId);
    this.syncLiveStageAndPreview();
    renderQuoteItemsAndTotals(this.draft, this.woods);
    renderWoodsCatalog(this.woods);
    const searchVal = document.getElementById('input-history-search')?.value || '';
    renderQuotesHistory(this.history, searchVal);
    renderProjectsGallery(this.gallery);
  }

  /* ==================== NAVEGAÇÃO: TELA INICIAL & ABAS INTERNAS ==================== */

  _bindNavigation() {
    // Clique nas 4 placas douradas da Tela Inicial (Menu Principal) com animação tátil suave
    document.querySelectorAll('[data-menu-target]').forEach((plaqueBtn) => {
      plaqueBtn.addEventListener('click', () => {
        const targetTab = plaqueBtn.getAttribute('data-menu-target');
        if (!targetTab) return;
        plaqueBtn.classList.add('is-pressed');
        setTimeout(() => {
          plaqueBtn.classList.remove('is-pressed');
          this.switchTab(targetTab);
        }, 135);
      });
    });

    // Botão "Voltar ao Menu" no cabeçalho superior das telas internas
    document.getElementById('btn-back-to-menu')?.addEventListener('click', () => {
      this.switchTab('menu');
    });

    // Navegação inferior rápida entre as 4 telas internas
    document.querySelectorAll('[data-nav-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-nav-tab');
        if (tab) this.switchTab(tab);
      });
    });

    // Suporte ao gesto/botão "Voltar" nativo do Android para retornar ao Catálogo ou ao Menu Principal
    window.addEventListener('popstate', (e) => {
      const fullscreenModal = document.getElementById('modal-gallery-fullscreen');
      if (fullscreenModal && !fullscreenModal.classList.contains('hidden')) {
        this.closeFullscreenPhoto();
        return;
      }
      const woodFormPanel = document.getElementById('sheet-wood-form');
      if (this.activeTab === 'madeiras' && woodFormPanel && !woodFormPanel.classList.contains('hidden')) {
        this.toggleWoodFormPanel(false);
        return;
      }
      const nextTab = e.state?.tab || 'menu';
      this.switchTab(nextTab, { pushHistory: false });
    });
  }

  switchTab(tabName, { pushHistory = true } = {}) {
    const prevTab = this.activeTab;
    this.activeTab = tabName;
    const isHomeMenu = tabName === 'menu';

    if (pushHistory && prevTab !== tabName && window.history?.pushState) {
      window.history.pushState({ tab: tabName }, '', window.location.pathname);
    }

    // Alterna entre Tela Inicial (#view-menu 100vw x 100dvh) e Shell Interno (#app-shell)
    const appShell = document.getElementById('app-shell');
    const menuView = document.getElementById('view-menu');
    const internalHeader = document.getElementById('internal-header');
    const internalAccent = document.getElementById('internal-header-accent');
    const internalMain = document.getElementById('internal-main');
    const bottomNav = document.getElementById('internal-bottom-nav');

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', isHomeMenu ? '#140b06' : '#160E09');
    }

    document.body.classList.toggle('internal-screen-active', !isHomeMenu);

    if (tabName !== 'madeiras') {
      this.toggleWoodFormPanel(false, { scrollTop: false });
    }

    if (menuView) {
      menuView.classList.toggle('hidden', !isHomeMenu);
    }
    if (appShell) {
      appShell.classList.toggle('hidden', isHomeMenu);
      appShell.classList.toggle('flex', !isHomeMenu);
    }
    if (internalHeader) internalHeader.classList.toggle('hidden', isHomeMenu);
    if (internalAccent) internalAccent.classList.toggle('hidden', isHomeMenu);
    if (internalMain) internalMain.classList.toggle('hidden', isHomeMenu);
    if (bottomNav) {
      bottomNav.classList.toggle('hidden', isHomeMenu);
      bottomNav.classList.toggle('grid', !isHomeMenu);
    }

    const views = {
      orcamento: document.getElementById('view-orcamento'),
      madeiras: document.getElementById('view-madeiras'),
      historico: document.getElementById('view-historico'),
      galeria: document.getElementById('view-galeria')
    };

    Object.entries(views).forEach(([key, el]) => {
      if (!el) return;
      el.classList.toggle('hidden', isHomeMenu || key !== tabName);
    });

    // Atualiza título central limpo (sem truncamento) e botão "Limpar" no cabeçalho superior
    const screenTitleEl = document.getElementById('header-screen-title');
    const resetDraftBtn = document.getElementById('btn-reset-draft');
    if (resetDraftBtn) {
      resetDraftBtn.classList.toggle('hidden', tabName !== 'orcamento');
      resetDraftBtn.classList.toggle('inline-flex', tabName === 'orcamento');
    }
    if (screenTitleEl) {
      const titles = {
        orcamento: 'Novo Orçamento',
        madeiras: 'Madeira',
        historico: 'Histórico',
        galeria: 'Galeria'
      };
      screenTitleEl.textContent = titles[tabName] || 'Novo Orçamento';
    }


    // Encerra automaticamente qualquer sessão ativa de microfone ao sair da tela de orçamento
    if (tabName !== 'orcamento') {
      this.stopVoiceDictation({ abort: true });
    }

    this.viewer3d?.setPaused(tabName !== 'orcamento');
    if (tabName === 'orcamento') {
      requestAnimationFrame(() => {
        this.viewer3d?.resize();
        this.syncLiveStageAndPreview();
      });
    }

    document.querySelectorAll('[data-nav-tab]').forEach((btn) => {
      const isCurrent = btn.getAttribute('data-nav-tab') === tabName;
      btn.classList.toggle('is-active', isCurrent);
      btn.setAttribute('aria-current', isCurrent ? 'page' : 'false');
    });

    // Garante que nenhuma trava residual de modal impeça a rolagem vertical nas telas internas
    const anyOpenModal =
      document.querySelector('.sheet-backdrop.open') ||
      (document.getElementById('modal-gallery-fullscreen') &&
        !document.getElementById('modal-gallery-fullscreen').classList.contains('hidden'));
    if (!anyOpenModal) {
      document.body.style.overflow = '';
    }

    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  /* ==================== FLUXO DE ORÇAMENTO E MEDIDAS ==================== */

  _bindQuoteBuilderEvents() {
    // Sincronização automática do card "Cliente do Orçamento" na tela principal
    const inlineClientInput = document.getElementById('input-inline-client-name');
    const inlineProjectInput = document.getElementById('input-inline-project-name');
    const inlinePhoneInput = document.getElementById('input-inline-client-phone');

    inlineClientInput?.addEventListener('input', () => {
      this.draft.clientName = inlineClientInput.value;
      saveDraftQuote(this.draft);
    });

    inlineProjectInput?.addEventListener('input', () => {
      this.draft.projectName = inlineProjectInput.value;
      saveDraftQuote(this.draft);
    });

    inlinePhoneInput?.addEventListener('input', () => {
      inlinePhoneInput.value = formatPhoneBR(inlinePhoneInput.value);
      this.draft.clientPhone = inlinePhoneInput.value;
      saveDraftQuote(this.draft);
    });

    // Seleção de madeira no carrossel visual
    const carousel = document.getElementById('wood-carousel');
    carousel?.addEventListener('click', (e) => {
      const card = e.target.closest('[data-select-wood]');
      if (!card) return;
      const woodId = card.getAttribute('data-select-wood');
      this.selectWood(woodId);
    });

    const formAddPiece = document.getElementById('form-add-piece');
    const lengthInput = document.getElementById('input-piece-length');
    const widthInput = document.getElementById('input-piece-width');
    const qtyInput = document.getElementById('input-piece-qty');
    const thickInput = document.getElementById('input-piece-thickness');
    const thickSlider = document.getElementById('slider-thickness');

    // Delegação no formulário para chips de descrição e botões pré-definidos de espessura
    formAddPiece?.addEventListener('click', (e) => {
      const descChip = e.target.closest('[data-desc-chip]');
      if (descChip) {
        e.preventDefault();
        const descInput = document.getElementById('input-piece-desc');
        if (descInput) {
          descInput.value = descChip.getAttribute('data-desc-chip') || '';
          lengthInput?.focus();
        }
        return;
      }

      const thickChip = e.target.closest('[data-thick-chip]');
      if (thickChip) {
        e.preventDefault();
        const val = parseLocaleNumber(thickChip.getAttribute('data-thick-chip'), STANDARD_THICKNESS_CM);
        this.setThickness(val, { source: 'chip' });
      }
    });

    // Comprimento, Largura e Quantidade em tempo real
    ['input', 'change'].forEach((evtName) => {
      lengthInput?.addEventListener(evtName, () => this.syncLiveStageAndPreview());
      widthInput?.addEventListener(evtName, () => this.syncLiveStageAndPreview());
      qtyInput?.addEventListener(evtName, () => this.syncLiveStageAndPreview());
    });

    // Stepper Quantidade (- / +)
    document.getElementById('btn-qty-minus')?.addEventListener('click', () => {
      const current = Math.max(1, Math.round(parseLocaleNumber(qtyInput?.value, 1)));
      if (qtyInput) qtyInput.value = String(Math.max(1, current - 1));
      this.syncLiveStageAndPreview();
    });
    document.getElementById('btn-qty-plus')?.addEventListener('click', () => {
      const current = Math.max(1, Math.round(parseLocaleNumber(qtyInput?.value, 1)));
      if (qtyInput) qtyInput.value = String(current + 1);
      this.syncLiveStageAndPreview();
    });

    // 2. Slider de Espessura (input[type="range"]) em tempo real
    const onSliderChange = () => {
      if (!thickSlider) return;
      const val = parseLocaleNumber(thickSlider.value, STANDARD_THICKNESS_CM);
      this.setThickness(val, { source: 'slider' });
    };
    thickSlider?.addEventListener('input', onSliderChange);
    thickSlider?.addEventListener('change', onSliderChange);

    // 3. Digitação direta no campo numérico de Espessura + Botões -/+
    thickInput?.addEventListener('input', () => {
      const raw = thickInput.value.trim();
      if (!raw || raw.endsWith(',') || raw.endsWith('.')) return;
      const parsed = parseLocaleNumber(raw, NaN);
      if (Number.isFinite(parsed) && parsed >= 0.2) {
        this.setThickness(parsed, { source: 'text-typing' });
      }
    });

    const commitThicknessText = () => {
      if (!thickInput) return;
      const parsed = parseLocaleNumber(thickInput.value, this.currentThicknessCm || STANDARD_THICKNESS_CM);
      this.setThickness(parsed > 0 ? parsed : STANDARD_THICKNESS_CM, { source: 'text-commit' });
    };
    thickInput?.addEventListener('change', commitThicknessText);
    thickInput?.addEventListener('blur', commitThicknessText);

    document.getElementById('btn-thick-minus')?.addEventListener('click', () => {
      const next = Math.max(0.5, Math.round((this.currentThicknessCm - 0.5) * 10) / 10);
      this.setThickness(next, { source: 'stepper' });
    });

    document.getElementById('btn-thick-plus')?.addEventListener('click', () => {
      const next = Math.min(30, Math.round((this.currentThicknessCm + 0.5) * 10) / 10);
      this.setThickness(next, { source: 'stepper' });
    });

    // Submissão de nova peça (Mantém a madeira selecionada para a próxima inserção!)
    formAddPiece?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.handleAddPiece();
    });

    // Ações nas peças já lançadas (+ / - / remover)
    const itemsList = document.getElementById('quote-items-list');
    itemsList?.addEventListener('click', (e) => {
      const removeBtn = e.target.closest('[data-remove-item]');
      if (removeBtn) {
        const itemId = removeBtn.getAttribute('data-remove-item');
        this.removePiece(itemId);
        return;
      }

      const deltaBtn = e.target.closest('[data-item-qty-delta]');
      if (deltaBtn) {
        const itemId = deltaBtn.getAttribute('data-item-id');
        const delta = Number(deltaBtn.getAttribute('data-item-qty-delta'));
        this.adjustPieceQuantity(itemId, delta);
      }
    });

    // 4. Mão de Obra: Alternador "Valor Fixo (R$)" vs "Porcentagem (%)"
    document.getElementById('btn-labor-fixed')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.setLaborType('fixed');
    });

    document.getElementById('btn-labor-percent')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.setLaborType('percentage');
    });

    const laborInput = document.getElementById('input-labor-value');
    const onLaborValueUpdate = () => {
      if (!laborInput) return;
      this.draft.labor.value = Math.max(0, parseLocaleNumber(laborInput.value, 0));
      saveDraftQuote(this.draft);
      renderQuoteItemsAndTotals(this.draft, this.woods);
      renderCheckoutSummaryPreview(this.draft);
    };
    laborInput?.addEventListener('input', onLaborValueUpdate);
    laborInput?.addEventListener('change', onLaborValueUpdate);

    document.getElementById('labor-percent-chips')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-labor-pct]');
      if (!btn) return;
      e.preventDefault();
      const pct = parseLocaleNumber(btn.getAttribute('data-labor-pct'), 0);
      this.draft.labor.type = 'percentage';
      this.draft.labor.value = pct;
      if (laborInput) laborInput.value = String(pct);
      saveDraftQuote(this.draft);
      renderQuoteItemsAndTotals(this.draft, this.woods);
      renderCheckoutSummaryPreview(this.draft);
    });

    // Botão "Novo" (limpar rascunho) e cancelar vínculo de edição
    document.getElementById('btn-reset-draft')?.addEventListener('click', () => {
      if (this.draft.items.length > 0 && !window.confirm('Iniciar um novo orçamento limpo?')) {
        return;
      }
      const keepWood = this.draft.selectedWoodId;
      this.draft = createEmptyDraft(keepWood);
      this.currentThicknessCm = STANDARD_THICKNESS_CM;
      saveDraftQuote(this.draft);
      this.setThickness(STANDARD_THICKNESS_CM, { source: 'reset' });
      this.syncAllViews();
      this.switchTab('orcamento');
      showToast('Novo orçamento iniciado.', 'info');
    });

    document.getElementById('btn-cancel-edit')?.addEventListener('click', () => {
      this.draft.editingQuoteId = null;
      this.draft.code = undefined;
      saveDraftQuote(this.draft);
      renderQuoteItemsAndTotals(this.draft, this.woods);
      showToast('Orçamento desvinculado — será salvo como cópia nova.', 'info');
    });
  }

  selectWood(woodId) {
    if (!this.woods.some((w) => w.id === woodId)) return;
    this.draft.selectedWoodId = woodId;
    saveDraftQuote(this.draft);
    renderWoodCarousel(this.woods, this.draft.selectedWoodId);
    this.syncLiveStageAndPreview();
  }

  /* ==================== DITADO POR VOZ INTELIGENTE (WEB SPEECH API PT-BR) ==================== */

  _bindVoiceDictationEvents() {
    document.getElementById('btn-voice-measures')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.toggleVoiceDictation('measures');
    });

    document.getElementById('btn-voice-client')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.toggleVoiceDictation('client');
    });

    document.getElementById('btn-voice-project')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.toggleVoiceDictation('project');
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.stopVoiceDictation({ abort: true });
      }
    });
  }

  toggleVoiceDictation(target) {
    const SpeechRecognitionCtor =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      showToast(
        'Reconhecimento de voz não disponível neste navegador. Funciona melhor no Google Chrome do celular.',
        'info'
      );
      return;
    }

    // Se tocar novamente no mesmo botão já ativo, encerra a escuta atual
    if (this.voiceSession.recognition && this.voiceSession.activeTarget === target) {
      const hasSpoken = Boolean(this.voiceSession.latestTranscript.trim());
      this.stopVoiceDictation({ abort: !hasSpoken });
      return;
    }

    // Garante que apenas uma sessão de microfone fique ativa por vez
    if (this.voiceSession.recognition) {
      this.stopVoiceDictation({ abort: true });
    }

    let recognition;
    try {
      recognition = new SpeechRecognitionCtor();
    } catch (_) {
      showToast(
        'Não foi possível iniciar o microfone neste navegador. Tente no Google Chrome.',
        'error'
      );
      return;
    }

    recognition.lang = 'pt-BR';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    this.voiceSession = {
      recognition,
      activeTarget: target,
      latestTranscript: '',
      processed: false,
      manualCancel: false
    };

    try {
      navigator.vibrate?.(35);
    } catch (_) {
      // Ignora em dispositivos sem suporte a vibração
    }

    this._updateVoiceUiState(target, '');

    recognition.onresult = (event) => {
      if (this.voiceSession.recognition !== recognition) return;

      let combined = '';
      let hasFinal = false;
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        combined += res[0]?.transcript || '';
        if (res.isFinal) hasFinal = true;
      }

      const cleanText = combined.trim();
      this.voiceSession.latestTranscript = cleanText;
      this._updateVoiceInterimPreview(target, cleanText);

      if (hasFinal && cleanText && !this.voiceSession.processed) {
        this.voiceSession.processed = true;
        this._commitVoiceResult(target, cleanText);
      }
    };

    recognition.onerror = (event) => {
      if (this.voiceSession.recognition !== recognition) return;
      const errCode = event?.error || '';

      if (this.voiceSession.manualCancel || errCode === 'aborted') {
        this._resetVoiceSession(recognition);
        return;
      }

      this.voiceSession.processed = true;
      if (
        errCode === 'network' ||
        (!navigator.onLine && errCode !== 'not-allowed' && errCode !== 'audio-capture')
      ) {
        showToast(
          'Ditado indisponível sem internet. Digite as medidas ou baixe o idioma Português offline no aparelho.',
          'info'
        );
      } else if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
        showToast(
          'Permissão do microfone negada. Libere o acesso ao microfone no navegador.',
          'error'
        );
      } else if (errCode === 'no-speech') {
        showToast('Nenhuma fala detectada. Fale próximo ao microfone.', 'info');
      } else if (errCode === 'audio-capture') {
        showToast('Microfone não encontrado ou em uso por outro app.', 'error');
      } else {
        showToast('Não foi possível concluir o ditado por voz. Tente novamente.', 'info');
      }

      this._resetVoiceSession(recognition);
    };

    recognition.onend = () => {
      if (this.voiceSession.recognition !== recognition) return;
      const leftover = this.voiceSession.latestTranscript.trim();
      if (!this.voiceSession.manualCancel && !this.voiceSession.processed && leftover) {
        this.voiceSession.processed = true;
        this._commitVoiceResult(target, leftover);
      }
      this._resetVoiceSession(recognition);
    };

    try {
      recognition.start();
    } catch (_) {
      this._resetVoiceSession(recognition);
      if (!navigator.onLine) {
        showToast(
          'Ditado indisponível sem internet. Digite as medidas ou baixe o idioma Português offline no aparelho.',
          'info'
        );
      } else {
        showToast('Microfone ocupado no momento. Toque novamente para ditar.', 'info');
      }
    }
  }

  stopVoiceDictation({ abort = false } = {}) {
    const rec = this.voiceSession.recognition;
    if (!rec) {
      this._updateVoiceUiState(null, '');
      return;
    }

    if (abort) {
      this.voiceSession.manualCancel = true;
      try {
        rec.abort();
      } catch (_) {
        // Ignora erro caso já encerrado
      }
      this._resetVoiceSession(rec);
    } else {
      try {
        rec.stop();
      } catch (_) {
        this._resetVoiceSession(rec);
      }
    }
  }

  _resetVoiceSession(recInstance) {
    if (recInstance && this.voiceSession.recognition && this.voiceSession.recognition !== recInstance) {
      return;
    }
    this.voiceSession = {
      recognition: null,
      activeTarget: null,
      latestTranscript: '',
      processed: false,
      manualCancel: false
    };
    this._updateVoiceUiState(null, '');
  }

  _updateVoiceUiState(activeTarget, transcriptText = '') {
    const btnMeasures = document.getElementById('btn-voice-measures');
    const lblMeasures = document.getElementById('voice-measures-label');
    const liveBanner = document.getElementById('voice-live-banner');
    const liveText = document.getElementById('voice-live-transcript');
    const btnClient = document.getElementById('btn-voice-client');
    const btnProject = document.getElementById('btn-voice-project');

    const isMeasures = activeTarget === 'measures';
    const isClient = activeTarget === 'client';
    const isProject = activeTarget === 'project';

    if (btnMeasures) {
      btnMeasures.classList.toggle('voice-btn-listening', isMeasures);
      btnMeasures.setAttribute('aria-pressed', isMeasures ? 'true' : 'false');
    }
    if (lblMeasures) {
      lblMeasures.textContent = isMeasures ? 'Ouvindo...' : 'Ditar medidas';
    }
    if (liveBanner) {
      liveBanner.classList.toggle('hidden', !isMeasures);
      liveBanner.classList.toggle('flex', isMeasures);
    }
    if (liveText && isMeasures) {
      liveText.textContent = transcriptText
        ? `“${transcriptText}”`
        : 'Ouvindo... fale ex: “Tampo da mesa 2,20 por 90 por 4”';
    }

    if (btnClient) {
      btnClient.classList.toggle('voice-btn-listening', isClient);
      btnClient.setAttribute('aria-pressed', isClient ? 'true' : 'false');
    }
    if (btnProject) {
      btnProject.classList.toggle('voice-btn-listening', isProject);
      btnProject.setAttribute('aria-pressed', isProject ? 'true' : 'false');
    }
  }

  _updateVoiceInterimPreview(target, interimText) {
    if (!interimText) return;
    if (target === 'measures') {
      const liveText = document.getElementById('voice-live-transcript');
      if (liveText) {
        liveText.textContent = `“${interimText}”`;
      }
      return;
    }

    if (target === 'client') {
      const input = document.getElementById('input-inline-client-name');
      if (input) input.value = capitalizePersonName(interimText);
    } else if (target === 'project') {
      const input = document.getElementById('input-inline-project-name');
      if (input) input.value = capitalizeSentence(interimText);
    }
  }

  _flashVoiceElement(el) {
    if (!el) return;
    el.classList.remove('voice-filled-flash');
    void el.offsetWidth; // Reinicia a animação CSS caso já aplicada
    el.classList.add('voice-filled-flash');
    setTimeout(() => {
      el.classList.remove('voice-filled-flash');
    }, 1150);
  }

  _commitVoiceResult(target, finalText) {
    if (target === 'client') {
      const input = document.getElementById('input-inline-client-name');
      const formatted = capitalizePersonName(finalText);
      if (input && formatted) {
        input.value = formatted;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        this._flashVoiceElement(input);
        showToast(`Cliente: ${formatted}`);
      }
      return;
    }

    if (target === 'project') {
      const input = document.getElementById('input-inline-project-name');
      const formatted = capitalizeSentence(finalText);
      if (input && formatted) {
        input.value = formatted;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        this._flashVoiceElement(input);
        showToast(`Projeto: ${formatted}`);
      }
      return;
    }

    if (target === 'measures') {
      const parsed = parseCarpentryVoiceCommand(finalText, this.woods);
      this._applyParsedVoiceMeasures(parsed);
    }
  }

  _applyParsedVoiceMeasures(parsed) {
    if (!parsed.ok) {
      showToast(
        'Não identifiquei medidas na fala. Tente ex: "Tampo da mesa 2,20 por 90 por 4".',
        'info'
      );
      return;
    }

    const descInput = document.getElementById('input-piece-desc');
    const lengthInput = document.getElementById('input-piece-length');
    const widthInput = document.getElementById('input-piece-width');
    const thickInput = document.getElementById('input-piece-thickness');

    const summaryParts = [];

    if (parsed.matchedWood) {
      this.selectWood(parsed.matchedWood.id);
      summaryParts.push(parsed.matchedWood.name);
      requestAnimationFrame(() => {
        const card = document.querySelector(
          `[data-select-wood="${CSS.escape ? CSS.escape(parsed.matchedWood.id) : parsed.matchedWood.id}"]`
        );
        card?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
        this._flashVoiceElement(card);
      });
    }

    if (parsed.description && descInput) {
      descInput.value = parsed.description;
      this._flashVoiceElement(descInput);
      summaryParts.unshift(parsed.description);
    }

    if (parsed.comprimentoM !== null && lengthInput) {
      lengthInput.value = formatDecimalBR(parsed.comprimentoM, 2);
      lengthInput.dispatchEvent(new Event('input', { bubbles: true }));
      this._flashVoiceElement(lengthInput);
    }

    if (parsed.larguraM !== null && widthInput) {
      widthInput.value = formatDecimalBR(parsed.larguraM, 2);
      widthInput.dispatchEvent(new Event('input', { bubbles: true }));
      this._flashVoiceElement(widthInput);
    }

    if (parsed.espessuraCm !== null) {
      this.setThickness(parsed.espessuraCm, { source: 'voice' });
      this._flashVoiceElement(thickInput);
    }

    // Atualiza imediatamente o palco 3D e o cálculo do valor da peça (sem adicionar automaticamente à lista)
    this.syncLiveStageAndPreview();

    const finalComp =
      parsed.comprimentoM !== null
        ? parsed.comprimentoM
        : parseLocaleNumber(lengthInput?.value, 0);
    const finalLarg =
      parsed.larguraM !== null
        ? parsed.larguraM
        : parseLocaleNumber(widthInput?.value, 0);
    const finalEsp = this.currentThicknessCm || STANDARD_THICKNESS_CM;

    if (finalComp > 0 && finalLarg > 0) {
      summaryParts.push(
        `${formatDecimalBR(finalComp, 2)}m × ${formatDecimalBR(finalLarg, 2)}m × ${formatDecimalBR(finalEsp, 1)}cm`
      );
    } else if (finalComp > 0) {
      summaryParts.push(`C: ${formatDecimalBR(finalComp, 2)}m`);
    }

    showToast(`Preenchido: ${summaryParts.join(' • ')}`);
  }

  handleAddPiece() {
    const descInput = document.getElementById('input-piece-desc');
    const lengthInput = document.getElementById('input-piece-length');
    const widthInput = document.getElementById('input-piece-width');
    const qtyInput = document.getElementById('input-piece-qty');
    const thickInput = document.getElementById('input-piece-thickness');

    if (thickInput && thickInput.value.trim()) {
      const typedThick = parseLocaleNumber(thickInput.value, this.currentThicknessCm);
      if (typedThick > 0) this.currentThicknessCm = typedThick;
    }

    const { wood, metrics, rawLength, rawWidth } = this.getCurrentPieceFormMetrics();
    if (!wood) {
      showToast('Cadastre ou escolha uma madeira primeiro.', 'error');
      return;
    }

    if (rawLength <= 0) {
      showToast('Informe o Comprimento maior que zero (ex: 1,50).', 'error');
      lengthInput?.focus();
      return;
    }

    if (rawWidth <= 0) {
      showToast('Informe a Largura maior que zero (ex: 0,60).', 'error');
      widthInput?.focus();
      return;
    }

    const description = (descInput?.value || '').trim() || `Peça em ${wood.name}`;

    const pieceRecord = {
      id: generateId('item'),
      woodId: wood.id,
      woodName: wood.name,
      baseMeterPrice: wood.meterPrice,
      description,
      comprimento: metrics.comprimento,
      largura: metrics.largura,
      unitAreaM2: metrics.unitAreaM2,
      quantidade: metrics.quantidade,
      espessura: metrics.espessura,
      adjustedM2Price: metrics.adjustedM2Price,
      adjustedMeterPrice: metrics.adjustedM2Price,
      unitPiecePrice: metrics.unitPiecePrice,
      subtotal: metrics.subtotal
    };

    this.draft.items.push(pieceRecord);
    // REGRA DE PERSISTÊNCIA DA MADEIRA:
    // this.draft.selectedWoodId permanece selecionada automaticamente!
    saveDraftQuote(this.draft);

    if (descInput) descInput.value = '';
    if (lengthInput) lengthInput.value = '';
    if (widthInput) widthInput.value = '';
    if (qtyInput) qtyInput.value = '1';

    this.setThickness(STANDARD_THICKNESS_CM, { source: 'reset-after-add' });
    renderQuoteItemsAndTotals(this.draft, this.woods);
    showToast(`Peça adicionada! ${wood.name} mantida.`);
  }

  adjustPieceQuantity(itemId, delta) {
    const item = this.draft.items.find((i) => i.id === itemId);
    if (!item) return;

    const nextQty = item.quantidade + delta;
    if (nextQty <= 0) {
      this.removePiece(itemId);
      return;
    }

    const updatedMetrics = calculatePieceMetrics({
      baseMeterPrice: item.baseMeterPrice,
      comprimento: item.comprimento ?? item.metragem ?? 1,
      largura: item.largura ?? 1,
      quantidade: nextQty,
      espessura: item.espessura
    });

    item.quantidade = updatedMetrics.quantidade;
    item.subtotal = updatedMetrics.subtotal;

    saveDraftQuote(this.draft);
    renderQuoteItemsAndTotals(this.draft, this.woods);
  }

  removePiece(itemId) {
    this.draft.items = this.draft.items.filter((i) => i.id !== itemId);
    saveDraftQuote(this.draft);
    renderQuoteItemsAndTotals(this.draft, this.woods);
    showToast('Peça removida do orçamento.', 'info');
  }

  setLaborType(type) {
    const nextType = type === 'percentage' ? 'percentage' : 'fixed';
    this.draft.labor.type = nextType;

    const laborInput = document.getElementById('input-labor-value');
    if (laborInput && laborInput.value.trim() !== '') {
      this.draft.labor.value = Math.max(0, parseLocaleNumber(laborInput.value, 0));
    }

    saveDraftQuote(this.draft);
    renderQuoteItemsAndTotals(this.draft, this.woods);
    renderCheckoutSummaryPreview(this.draft);
  }

  /* ==================== FECHAMENTO, PDF E WHATSAPP ==================== */

  _bindCheckoutEvents() {
    const openBtn = document.getElementById('btn-open-checkout');
    const closeBtn = document.getElementById('btn-close-checkout');
    const sheet = document.getElementById('sheet-checkout');
    const phoneInput = document.getElementById('input-client-phone');
    const toggleLabor = document.getElementById('toggle-discriminate-labor');
    const formCheckout = document.getElementById('form-checkout');
    const btnDownloadPdf = document.getElementById('btn-download-pdf');
    const btnSaveOnly = document.getElementById('btn-save-only');

    openBtn?.addEventListener('click', () => {
      if (this.draft.items.length === 0) {
        showToast('Adicione pelo menos 1 peça antes de fechar o orçamento.', 'error');
        document.getElementById('input-piece-length')?.focus();
        return;
      }
      this._populateCheckoutForm();
      toggleSheet('sheet-checkout', true);
    });

    closeBtn?.addEventListener('click', () => toggleSheet('sheet-checkout', false));
    sheet?.addEventListener('click', (e) => {
      if (e.target === sheet) toggleSheet('sheet-checkout', false);
    });

    phoneInput?.addEventListener('input', () => {
      phoneInput.value = formatPhoneBR(phoneInput.value);
      this.draft.clientPhone = phoneInput.value;
      saveDraftQuote(this.draft);
      renderInlineClientFields(this.draft);
    });

    ['input-project-name', 'input-client-name', 'input-quote-notes'].forEach((id) => {
      document.getElementById(id)?.addEventListener('input', () => {
        this._syncCheckoutInputsToDraft();
        renderInlineClientFields(this.draft);
      });
    });

    toggleLabor?.addEventListener('change', () => {
      this.draft.discriminateLaborInPdf = toggleLabor.checked;
      saveDraftQuote(this.draft);
      renderCheckoutSummaryPreview(this.draft);
    });

    formCheckout?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const savedQuote = this._persistCheckoutQuote();
      if (!savedQuote) return;

      try {
        // Chamada direta no mesmo clique (sem setTimeout) para o Android aceitar o gesto de compartilhamento
        const res = await shareQuotePdfOnWhatsApp(savedQuote);
        if (res.cancelled) {
          showToast('Envio cancelado. Orçamento salvo no histórico.', 'info');
        } else if (res.failed) {
          showToast('Não foi possível abrir o compartilhamento. Use "Baixar PDF" e anexe no WhatsApp.', 'error');
        } else if (res.method === 'web-share') {
          toggleSheet('sheet-checkout', false);
          showToast('PDF enviado para o compartilhamento!');
        } else {
          toggleSheet('sheet-checkout', false);
          showToast('PDF salvo no aparelho. Anexe-o manualmente na conversa do WhatsApp que foi aberta.', 'info');
        }
      } catch (err) {
        console.error(err);
        showToast(err.message || 'Erro ao gerar o PDF.', 'error');
      }
    });

    btnDownloadPdf?.addEventListener('click', () => {
      if (!this._validateCheckoutRequiredFields()) return;
      const savedQuote = this._persistCheckoutQuote();
      if (!savedQuote) return;

      try {
        downloadQuotePdf(savedQuote);
        toggleSheet('sheet-checkout', false);
        showToast('PDF baixado e orçamento salvo no histórico!');
      } catch (err) {
        showToast(err.message || 'Falha ao baixar PDF.', 'error');
      }
    });

    btnSaveOnly?.addEventListener('click', () => {
      if (!this._validateCheckoutRequiredFields()) return;
      const savedQuote = this._persistCheckoutQuote();
      if (!savedQuote) return;

      toggleSheet('sheet-checkout', false);
      this.switchTab('historico');
      showToast('Orçamento salvo no Histórico!');
    });
  }

  _populateCheckoutForm() {
    const proj = document.getElementById('input-project-name');
    const cli = document.getElementById('input-client-name');
    const pho = document.getElementById('input-client-phone');
    const not = document.getElementById('input-quote-notes');

    if (proj) proj.value = this.draft.projectName || '';
    if (cli) cli.value = this.draft.clientName || '';
    if (pho) pho.value = this.draft.clientPhone || '';
    if (not) not.value = this.draft.notes || '';
    renderCheckoutSummaryPreview(this.draft);
  }

  _syncCheckoutInputsToDraft() {
    this.draft.projectName = document.getElementById('input-project-name')?.value || '';
    this.draft.clientName = document.getElementById('input-client-name')?.value || '';
    this.draft.clientPhone = document.getElementById('input-client-phone')?.value || '';
    this.draft.notes = document.getElementById('input-quote-notes')?.value || '';
    this.draft.discriminateLaborInPdf =
      document.getElementById('toggle-discriminate-labor')?.checked !== false;
    saveDraftQuote(this.draft);
  }

  _validateCheckoutRequiredFields() {
    const form = document.getElementById('form-checkout');
    if (form && !form.reportValidity()) {
      return false;
    }
    return true;
  }

  _persistCheckoutQuote() {
    this._syncCheckoutInputsToDraft();

    const quotePayload = {
      id: this.draft.editingQuoteId || null,
      code: this.draft.code,
      projectName: (this.draft.projectName || '').trim() || 'Móvel Sob Medida',
      clientName: (this.draft.clientName || '').trim() || 'Cliente',
      clientPhone: (this.draft.clientPhone || '').trim(),
      notes: (this.draft.notes || '').trim(),
      discriminateLaborInPdf: this.draft.discriminateLaborInPdf !== false,
      labor: { ...this.draft.labor },
      items: this.draft.items.map((item) => ({ ...item }))
    };

    const res = saveQuoteToHistory(quotePayload);
    if (!res.ok) {
      showToast(res.error || 'Erro ao salvar no armazenamento local.', 'error');
      return null;
    }

    this.history = res.history;
    this.draft.editingQuoteId = res.quote.id;
    this.draft.code = res.quote.code;
    saveDraftQuote(this.draft);

    renderQuoteItemsAndTotals(this.draft, this.woods);
    renderQuotesHistory(this.history, document.getElementById('input-history-search')?.value || '');
    return res.quote;
  }

  /* ==================== 1. CATÁLOGO DE MADEIRAS + CÂMERA ==================== */

  _bindWoodsCatalogEvents() {
    document.getElementById('btn-open-new-wood')?.addEventListener('click', () => {
      this.openWoodModal(null);
    });

    const closeBtn = document.getElementById('btn-close-wood-modal');
    closeBtn?.addEventListener('click', () => this.toggleWoodFormPanel(false));

    document.getElementById('wood-presets-grid')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-swatch-choice]');
      if (!btn) return;
      e.preventDefault();
      const swatchId = btn.getAttribute('data-swatch-choice') || 'wood-03';
      const swatch = getWoodSwatchById(swatchId);
      this.woodFormState.swatchId = swatch.id;
      this.woodFormState.textureUrl = swatch.src;
      this.woodFormState.customImage = null;
      this._refreshWoodModalPreview();
    });

    const handlePhotoInput = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const compressedUrl = await compressCameraPhoto(file, 800, 0.75);
        this.woodFormState.customImage = compressedUrl;
        this._refreshWoodModalPreview();
        showToast('Foto da madeira carregada com sucesso!');
      } catch (err) {
        showToast(err.message || 'Erro ao processar foto.', 'error');
      } finally {
        e.target.value = '';
      }
    };

    document.getElementById('input-wood-camera')?.addEventListener('change', handlePhotoInput);
    document.getElementById('input-wood-gallery')?.addEventListener('change', handlePhotoInput);

    document.getElementById('btn-clear-custom-photo')?.addEventListener('click', () => {
      this.woodFormState.customImage = null;
      if (!this.woodFormState.textureUrl) {
        const fallbackSwatch = getWoodSwatchById(this.woodFormState.swatchId || 'wood-03');
        this.woodFormState.swatchId = fallbackSwatch.id;
        this.woodFormState.textureUrl = fallbackSwatch.src;
      }
      this._refreshWoodModalPreview();
    });

    // Submissão do formulário de Cadastro / Edição de Madeira
    const formWood = document.getElementById('form-wood');
    formWood?.addEventListener('submit', (e) => {
      e.preventDefault();
      e.stopPropagation();

      const isEditing = Boolean(this.woodFormState.id);
      const nameInput = document.getElementById('input-wood-name');
      const priceInput = document.getElementById('input-wood-price');

      const name = (nameInput?.value || '').trim();
      const price = parseLocaleNumber(priceInput?.value, 0);

      if (!name) {
        showToast('Informe o nome da madeira.', 'error');
        nameInput?.focus();
        return;
      }

      if (price <= 0) {
        showToast('Informe um valor por m² maior que zero.', 'error');
        priceInput?.focus();
        return;
      }

      const res = saveWood({
        id: this.woodFormState.id,
        name,
        meterPrice: price,
        presetKey: this.woodFormState.presetKey,
        swatchId: this.woodFormState.swatchId,
        textureUrl: this.woodFormState.textureUrl,
        customImage: this.woodFormState.customImage
      });

      if (!res.ok) {
        showToast(res.error || 'Erro ao salvar madeira no localStorage.', 'error');
        return;
      }

      // Atualiza estado em memória + persiste madeira selecionada no localStorage
      this.woods = getWoods();
      this.draft.selectedWoodId = res.wood.id;
      saveDraftQuote(this.draft);

      // Força re-aplicação imediata da textura real no visualizador 3D
      if (this.viewer3d) {
        this.viewer3d.currentWoodKey = null;
      }

      // Re-renderiza carrossel, catálogo completo e cálculos dependentes imediatamente
      this.syncAllViews();
      this.toggleWoodFormPanel(false);

      // Rola o carrossel suavemente até a madeira recém-cadastrada/editada
      requestAnimationFrame(() => {
        const activeCard = document.querySelector(
          `[data-select-wood="${CSS.escape ? CSS.escape(res.wood.id) : res.wood.id}"]`
        );
        activeCard?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
      });

      showToast(isEditing ? 'Madeira atualizada com sucesso!' : `${res.wood.name} cadastrada no catálogo!`);
    });

    // Editar ou excluir madeira na Aba Madeiras
    document.getElementById('woods-catalog-list')?.addEventListener('click', (e) => {
      const editBtn = e.target.closest('[data-edit-wood]');
      if (editBtn) {
        const wood = this.woods.find((w) => w.id === editBtn.getAttribute('data-edit-wood'));
        if (wood) this.openWoodModal(wood);
        return;
      }

      const delBtn = e.target.closest('[data-delete-wood]');
      if (delBtn) {
        const woodId = delBtn.getAttribute('data-delete-wood');
        const wood = this.woods.find((w) => w.id === woodId);
        if (!wood) return;
        if (!window.confirm(`Excluir "${wood.name}" do catálogo?`)) return;

        const res = deleteWood(woodId);
        if (!res.ok) {
          showToast(res.error, 'error');
          return;
        }
        this.woods = getWoods();
        if (this.draft.selectedWoodId === woodId) {
          this.draft.selectedWoodId = this.woods[0]?.id;
          saveDraftQuote(this.draft);
        }
        this.syncAllViews();
        showToast('Madeira removida do catálogo.', 'info');
      }
    });
  }

  toggleWoodFormPanel(open, { scrollTop = true } = {}) {
    const catalogPanel = document.getElementById('woods-catalog-panel');
    const formPanel = document.getElementById('sheet-wood-form');
    if (catalogPanel) catalogPanel.classList.toggle('hidden', Boolean(open));
    if (formPanel) formPanel.classList.toggle('hidden', !open);
    if (scrollTop) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  openWoodModal(wood = null) {
    const defaultSwatch = getWoodSwatchById('wood-03');

    if (wood) {
      const resolvedRealUrl = resolveRealWoodTextureUrl(wood);
      const matchedSwatch = resolvedRealUrl
        ? WOOD_SWATCHES.find((s) => s.src === resolvedRealUrl)
        : null;
      this.woodFormState = {
        id: wood.id,
        presetKey: wood.presetKey || 'angelim',
        swatchId: wood.swatchId || matchedSwatch?.id || null,
        textureUrl: wood.textureUrl || resolvedRealUrl || null,
        customImage: wood.customImage || null
      };
    } else {
      this.woodFormState = {
        id: null,
        presetKey: 'angelim',
        swatchId: defaultSwatch.id,
        textureUrl: defaultSwatch.src,
        customImage: null
      };
    }

    const idInput = document.getElementById('input-wood-id');
    const titleEl = document.getElementById('wood-modal-title');
    const nameInput = document.getElementById('input-wood-name');
    const priceInput = document.getElementById('input-wood-price');

    if (idInput) idInput.value = wood?.id || '';
    if (titleEl) titleEl.textContent = wood ? 'Editar Madeira' : 'Cadastrar Nova Madeira';
    if (nameInput) nameInput.value = wood ? wood.name : '';
    if (priceInput) priceInput.value = wood ? formatDecimalBR(wood.meterPrice, 2) : '';

    this._refreshWoodModalPreview();
    if (this.activeTab !== 'madeiras') {
      this.switchTab('madeiras');
    }
    this.toggleWoodFormPanel(true);
  }

  _refreshWoodModalPreview() {
    const imgEl = document.getElementById('wood-form-preview-img');
    const badgeEl = document.getElementById('wood-form-source-badge');
    const clearBtn = document.getElementById('btn-clear-custom-photo');

    const hasCustom = Boolean(this.woodFormState.customImage);
    const previewUrl = resolveWoodPreviewUrl(this.woodFormState);

    if (imgEl) imgEl.src = previewUrl;
    if (badgeEl) {
      badgeEl.textContent = hasCustom ? 'Foto Real da Câmera' : 'Textura Procedural 3D';
    }
    if (clearBtn) {
      clearBtn.classList.toggle('hidden', !hasCustom);
    }

    renderWoodPresetSelector(this.woodFormState.swatchId, hasCustom);
  }

  /* ==================== HISTÓRICO DE ORÇAMENTOS ==================== */

  _bindHistoryEvents() {
    const searchInput = document.getElementById('input-history-search');
    searchInput?.addEventListener('input', () => {
      renderQuotesHistory(this.history, searchInput.value);
    });

    const listEl = document.getElementById('history-list');
    listEl?.addEventListener('click', async (e) => {
      const statusBtn = e.target.closest('[data-toggle-status]');
      if (statusBtn) {
        const res = toggleHistoryStatus(statusBtn.getAttribute('data-toggle-status'));
        if (res.ok) {
          this.history = res.history;
          renderQuotesHistory(this.history, searchInput?.value || '');
        }
        return;
      }

      const waBtn = e.target.closest('[data-history-whatsapp]');
      if (waBtn) {
        const quote = this.history.find((q) => q.id === waBtn.getAttribute('data-history-whatsapp'));
        if (!quote) return;
        try {
          await shareQuotePdfOnWhatsApp(quote);
        } catch (err) {
          showToast(err.message || 'Falha ao compartilhar PDF.', 'error');
        }
        return;
      }

      const pdfBtn = e.target.closest('[data-history-pdf]');
      if (pdfBtn) {
        const quote = this.history.find((q) => q.id === pdfBtn.getAttribute('data-history-pdf'));
        if (!quote) return;
        try {
          downloadQuotePdf(quote);
          showToast('PDF gerado com sucesso!');
        } catch (err) {
          showToast(err.message || 'Falha ao gerar PDF.', 'error');
        }
        return;
      }

      const loadBtn = e.target.closest('[data-history-load]');
      if (loadBtn) {
        const quote = this.history.find((q) => q.id === loadBtn.getAttribute('data-history-load'));
        if (!quote) return;

        this.draft = {
          editingQuoteId: quote.id,
          code: quote.code,
          selectedWoodId: quote.items?.[0]?.woodId || this.woods[0]?.id,
          items: (quote.items || []).map((i) => ({ ...i })),
          labor: { ...(quote.labor || { type: 'fixed', value: 0 }) },
          clientName: quote.clientName || '',
          clientPhone: quote.clientPhone || '',
          projectName: quote.projectName || '',
          notes: quote.notes || '',
          discriminateLaborInPdf: quote.discriminateLaborInPdf !== false
        };
        saveDraftQuote(this.draft);
        this.syncAllViews();
        this.switchTab('orcamento');
        showToast(`Orçamento ${quote.code || ''} carregado para edição.`);
        return;
      }

      const delBtn = e.target.closest('[data-history-delete]');
      if (delBtn) {
        const quoteId = delBtn.getAttribute('data-history-delete');
        if (!window.confirm('Excluir este orçamento permanentemente do histórico?')) return;
        const res = deleteQuoteFromHistory(quoteId);
        this.history = res.history;
        if (this.draft.editingQuoteId === quoteId) {
          this.draft.editingQuoteId = null;
          this.draft.code = undefined;
          saveDraftQuote(this.draft);
        }
        this.syncAllViews();
        showToast('Orçamento excluído.', 'info');
      }
    });
  }

  /* ==================== GALERIA DE PROJETOS & TELA CHEIA ==================== */

  _bindGalleryEvents() {
    const openAddBtn = document.getElementById('btn-open-gallery-add');
    const closeAddBtn = document.getElementById('btn-close-gallery-modal');
    const addSheet = document.getElementById('sheet-gallery-form');
    const formGallery = document.getElementById('form-gallery');
    const galleryGrid = document.getElementById('gallery-grid');

    openAddBtn?.addEventListener('click', () => this.openGalleryAddModal());
    closeAddBtn?.addEventListener('click', () => toggleSheet('sheet-gallery-form', false));
    addSheet?.addEventListener('click', (e) => {
      if (e.target === addSheet) toggleSheet('sheet-gallery-form', false);
    });

    const handleGalleryPhotoSelect = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        // Compressão segura via canvas (máximo ~800px, JPEG 0.75) para preservar o armazenamento offline
        const dataUrl = await compressCameraPhoto(file, 800, 0.75);
        this.galleryFormImage = dataUrl;
        this._refreshGalleryFormPreview();
        showToast('Foto carregada! Adicione um título opcional e salve.');
      } catch (err) {
        showToast(err.message || 'Não foi possível processar a imagem.', 'error');
      } finally {
        e.target.value = '';
      }
    };

    document.getElementById('input-gallery-camera')?.addEventListener('change', handleGalleryPhotoSelect);
    document.getElementById('input-gallery-file')?.addEventListener('change', handleGalleryPhotoSelect);

    formGallery?.addEventListener('submit', (e) => {
      e.preventDefault();
      e.stopPropagation();

      if (!this.galleryFormImage) {
        showToast('Tire uma foto ou escolha uma imagem da galeria primeiro.', 'error');
        return;
      }

      const titleInput = document.getElementById('input-gallery-title');
      const res = saveGalleryPhoto({
        title: titleInput?.value || '',
        imageDataUrl: this.galleryFormImage
      });

      if (!res.ok) {
        showToast(res.error || 'Falha ao salvar foto localmente.', 'error');
        return;
      }

      this.gallery = getGalleryPhotos();
      renderProjectsGallery(this.gallery);
      toggleSheet('sheet-gallery-form', false);
      showToast('Projeto salvo na Galeria!');
    });

    galleryGrid?.addEventListener('click', (e) => {
      const emptyAddBtn = e.target.closest('[data-open-gallery-add]');
      if (emptyAddBtn) {
        this.openGalleryAddModal();
        return;
      }

      const delBtn = e.target.closest('[data-gallery-delete]');
      if (delBtn) {
        e.stopPropagation();
        const photoId = delBtn.getAttribute('data-gallery-delete');
        this.handleDeleteGalleryPhoto(photoId);
        return;
      }

      const viewBtn = e.target.closest('[data-gallery-view]');
      if (viewBtn) {
        const idx = Number(viewBtn.getAttribute('data-gallery-index')) || 0;
        this.openFullscreenPhoto(idx);
      }
    });

    // Controles do Visualizador em Tela Cheia (Apresentação para Clientes)
    document.getElementById('btn-fullscreen-close')?.addEventListener('click', () => {
      this.closeFullscreenPhoto();
    });
    document.getElementById('btn-fullscreen-prev')?.addEventListener('click', () => {
      this.stepFullscreenPhoto(-1);
    });
    document.getElementById('btn-fullscreen-next')?.addEventListener('click', () => {
      this.stepFullscreenPhoto(1);
    });
    document.getElementById('btn-fullscreen-delete')?.addEventListener('click', () => {
      const current = this.gallery[this.fullscreenIndex];
      if (!current) return;
      if (this.handleDeleteGalleryPhoto(current.id)) {
        if (this.gallery.length === 0) {
          this.closeFullscreenPhoto();
        } else {
          this.fullscreenIndex = Math.min(this.fullscreenIndex, this.gallery.length - 1);
          this._renderFullscreenSlide();
        }
      }
    });

    // Gesto swipe lateral com o polegar na tela cheia + Teclado
    const stageEl = document.getElementById('fullscreen-stage');
    let touchStartX = 0;
    stageEl?.addEventListener(
      'touchstart',
      (e) => {
        touchStartX = e.changedTouches?.[0]?.clientX || 0;
      },
      { passive: true }
    );
    stageEl?.addEventListener(
      'touchend',
      (e) => {
        const deltaX = (e.changedTouches?.[0]?.clientX || 0) - touchStartX;
        if (Math.abs(deltaX) > 45) {
          this.stepFullscreenPhoto(deltaX < 0 ? 1 : -1);
        }
      },
      { passive: true }
    );

    window.addEventListener('keydown', (e) => {
      const modal = document.getElementById('modal-gallery-fullscreen');
      if (!modal || modal.classList.contains('hidden')) return;
      if (e.key === 'Escape') this.closeFullscreenPhoto();
      if (e.key === 'ArrowLeft') this.stepFullscreenPhoto(-1);
      if (e.key === 'ArrowRight') this.stepFullscreenPhoto(1);
    });
  }

  openGalleryAddModal() {
    this.galleryFormImage = null;
    const titleInput = document.getElementById('input-gallery-title');
    if (titleInput) titleInput.value = '';
    this._refreshGalleryFormPreview();
    toggleSheet('sheet-gallery-form', true);
  }

  _refreshGalleryFormPreview() {
    const imgEl = document.getElementById('gallery-form-preview-img');
    const placeholderEl = document.getElementById('gallery-form-placeholder');
    const hasImg = Boolean(this.galleryFormImage);

    if (imgEl) {
      imgEl.src = hasImg ? this.galleryFormImage : '';
      imgEl.classList.toggle('hidden', !hasImg);
    }
    if (placeholderEl) {
      placeholderEl.classList.toggle('hidden', hasImg);
    }
  }

  handleDeleteGalleryPhoto(photoId) {
    if (!photoId) return false;
    if (!window.confirm('Excluir esta foto da Galeria de Projetos?')) return false;

    deleteGalleryPhoto(photoId);
    this.gallery = getGalleryPhotos();
    renderProjectsGallery(this.gallery);
    showToast('Foto removida da galeria.', 'info');
    return true;
  }

  openFullscreenPhoto(index = 0) {
    if (!this.gallery.length) return;
    this.fullscreenIndex = Math.max(0, Math.min(this.gallery.length - 1, index));
    const modal = document.getElementById('modal-gallery-fullscreen');
    if (!modal) return;

    this._renderFullscreenSlide();
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    document.body.style.overflow = 'hidden';
  }

  closeFullscreenPhoto() {
    const modal = document.getElementById('modal-gallery-fullscreen');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    const anySheetOpen = document.querySelector('.sheet-backdrop.open');
    if (!anySheetOpen) {
      document.body.style.overflow = '';
    }
  }

  stepFullscreenPhoto(delta) {
    if (this.gallery.length <= 1) return;
    this.fullscreenIndex =
      (this.fullscreenIndex + delta + this.gallery.length) % this.gallery.length;
    this._renderFullscreenSlide();
  }

  _renderFullscreenSlide() {
    const item = this.gallery[this.fullscreenIndex];
    if (!item) return;

    const imgEl = document.getElementById('fullscreen-photo-img');
    const titleEl = document.getElementById('fullscreen-photo-title');
    const dateEl = document.getElementById('fullscreen-photo-date');
    const counterEl = document.getElementById('fullscreen-photo-counter');
    const prevBtn = document.getElementById('btn-fullscreen-prev');
    const nextBtn = document.getElementById('btn-fullscreen-next');

    if (imgEl) {
      imgEl.src = item.imageDataUrl;
      imgEl.alt = item.title || 'Foto ampliada do móvel';
    }
    if (titleEl) titleEl.textContent = item.title || 'Projeto Sob Medida';
    if (dateEl) {
      dateEl.textContent = item.createdAt
        ? `Cadastrado em ${new Date(item.createdAt).toLocaleDateString('pt-BR')}`
        : '';
    }
    if (counterEl) {
      counterEl.textContent = `${this.fullscreenIndex + 1} / ${this.gallery.length}`;
    }

    const multi = this.gallery.length > 1;
    if (prevBtn) prevBtn.classList.toggle('hidden', !multi);
    if (nextBtn) nextBtn.classList.toggle('hidden', !multi);
  }

  /* ==================== PWA SERVICE WORKER & OFFLINE ==================== */

  _bindPwaAndNetworkEvents() {
    const updateNetworkBadge = () => {
      const subtitle = document.getElementById('header-subtitle');
      const online = navigator.onLine;
      if (subtitle) {
        subtitle.classList.toggle('hidden', online);
        subtitle.textContent = 'Modo Offline Ativo';
      }
    };

    window.addEventListener('online', updateNetworkBadge);
    window.addEventListener('offline', updateNetworkBadge);
    updateNetworkBadge();

    if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
      let swReloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (swReloading) return;
        swReloading = true;
        window.location.reload();
      });

      const registerSw = async () => {
        try {
          const reg = await navigator.serviceWorker.register('./sw.js', {
            scope: './',
            updateViaCache: 'none'
          });
          await reg.update();
        } catch (err) {
          console.warn('Falha ao registrar Service Worker:', err);
        }
      };

      if (document.readyState === 'complete') {
        registerSw();
      } else {
        window.addEventListener('load', registerSw);
      }
    }
  }
}

const bootApp = () => {
  const app = new BalbinoApp();
  app.init();
  window.__balbinoApp = app;
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootApp);
} else {
  bootApp();
}

/**
 * Gerador Profissional de Orçamento em PDF (jsPDF + AutoTable) + Compartilhamento Web Share API
 * Marcenaria do Balbino — Orçamentos
 */

import {
  calculateQuoteSummary,
  formatBRL,
  formatDecimalBR,
  formatPieceDimensions,
  extractWhatsAppNumber
} from './calculations.js';

function sanitizeFileName(text) {
  return String(text || 'orcamento')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 42) || 'orcamento';
}

/**
 * Constrói o documento jsPDF completo a partir dos dados do orçamento.
 */
export function buildQuotePdfDocument(quoteData) {
  const jspdfNs = window.jspdf;
  if (!jspdfNs || !jspdfNs.jsPDF) {
    throw new Error('Biblioteca jsPDF ainda não carregada. Verifique sua conexão no primeiro acesso.');
  }

  const { jsPDF } = jspdfNs;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const items = Array.isArray(quoteData.items) ? quoteData.items : [];
  const laborConfig = quoteData.labor || { type: 'fixed', value: 0 };
  const summary = calculateQuoteSummary(items, laborConfig);
  const discriminateLabor = quoteData.discriminateLaborInPdf !== false;

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;

  // ==================== CABEÇALHO EXECUTIVO MARCENARIA DO BALBINO ====================
  doc.setFillColor(24, 15, 10); // Nogueira/Ébano escuro #180F0A
  doc.rect(0, 0, pageWidth, 34, 'F');

  // Filete metálico dourado
  doc.setFillColor(212, 154, 69);
  doc.rect(0, 34, pageWidth, 1.8, 'F');

  // Emblema geométrico dourado
  doc.setFillColor(217, 160, 80);
  doc.roundedRect(margin, 8, 11.5, 11.5, 2, 2, 'F');
  doc.setDrawColor(26, 15, 9);
  doc.setLineWidth(0.55);
  doc.line(margin + 2.4, 13.5, margin + 9.1, 13.5);
  doc.line(margin + 2.4, 16.2, margin + 7.2, 16.2);

  // Marca da Marcenaria
  doc.setTextColor(230, 194, 128);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15.5);
  doc.text('MARCENARIA DO BALBINO', margin + 15, 14);

  doc.setTextColor(214, 200, 186);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.text('Móveis Sob Medida & Madeiras Nobres • Documento de Orçamento', margin + 15, 19.5);

  // Número e data estilo Nota Fiscal à direita
  const codeLabel = quoteData.code || 'ORÇ-0101';
  const createdDate = quoteData.createdAt ? new Date(quoteData.createdAt) : new Date();
  const dateStr = createdDate.toLocaleDateString('pt-BR');

  doc.setTextColor(255, 248, 240);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(`Nº ${codeLabel}`, pageWidth - margin, 13.5, { align: 'right' });

  doc.setTextColor(214, 200, 186);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.text(`Emissão: ${dateStr}`, pageWidth - margin, 19, { align: 'right' });
  doc.text('Validade: 10 dias', pageWidth - margin, 23.6, { align: 'right' });

  // ==================== QUADRO DO CLIENTE (ESTILO NOTA FISCAL EM DESTAQUE) ====================
  let cursorY = 41;
  const boxW = pageWidth - margin * 2;
  const clientName = (quoteData.clientName || 'Cliente não informado').trim();
  const clientPhone = (quoteData.clientPhone || 'Não informado').trim();
  const projectName = (quoteData.projectName || 'Móvel Sob Medida').trim();

  // Faixa título do quadro destinatário
  doc.setFillColor(36, 23, 15);
  doc.roundedRect(margin, cursorY, boxW, 6.8, 1.5, 1.5, 'F');
  doc.setTextColor(230, 194, 128);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('IDENTIFICAÇÃO DO CLIENTE / DESTINATÁRIO', margin + 3.5, cursorY + 4.6);
  doc.text('ORÇAMENTO TÉCNICO', pageWidth - margin - 3.5, cursorY + 4.6, { align: 'right' });

  cursorY += 6.8;

  // Corpo quadriculado estilo nota fiscal
  doc.setFillColor(252, 250, 247);
  doc.setDrawColor(212, 196, 178);
  doc.setLineWidth(0.35);
  doc.rect(margin, cursorY, boxW, 22, 'FD');

  // Linha divisória horizontal e vertical entre células
  doc.line(margin, cursorY + 11.5, margin + boxW, cursorY + 11.5);
  const splitX = margin + boxW * 0.62;
  doc.line(splitX, cursorY, splitX, cursorY + 22);

  // Célula 1 (Destaque Principal): NOME DO CLIENTE
  doc.setTextColor(120, 98, 78);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.text('CLIENTE / DESTINATÁRIO', margin + 3.5, cursorY + 4);

  doc.setTextColor(24, 15, 10);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.8);
  doc.text(clientName.slice(0, 42), margin + 3.5, cursorY + 9.4);

  // Célula 2: WHATSAPP / TELEFONE
  doc.setTextColor(120, 98, 78);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.text('WHATSAPP / CONTATO', splitX + 3.5, cursorY + 4);

  doc.setTextColor(24, 15, 10);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.8);
  doc.text(clientPhone, splitX + 3.5, cursorY + 9.2);

  // Célula 3: MÓVEL / PROJETO
  doc.setTextColor(120, 98, 78);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.text('MÓVEL / REFERÊNCIA DO PROJETO', margin + 3.5, cursorY + 15.3);

  doc.setTextColor(39, 27, 19);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.6);
  doc.text(projectName.slice(0, 48), margin + 3.5, cursorY + 20);

  // Célula 4: DATA DE EMISSÃO
  doc.setTextColor(120, 98, 78);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.text('DATA DE EMISSÃO', splitX + 3.5, cursorY + 15.3);

  doc.setTextColor(39, 27, 19);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.6);
  doc.text(dateStr, splitX + 3.5, cursorY + 20);

  cursorY += 27.5;

  // ==================== TABELA DISCRIMINADA DE PEÇAS ====================
  // Se "Discriminar mão de obra no PDF" estiver DESATIVADO, diluímos proporcionalmente a fabricação
  // nas peças para que a tabela feche exatamente com o Total Geral sem expor o valor da mão de obra.
  const embedFactor =
    !discriminateLabor && summary.woodSubtotal > 0
      ? summary.grandTotal / summary.woodSubtotal
      : 1;

  const tableHead = discriminateLabor
    ? [['#', 'Descrição da Peça', 'Madeira', 'Medidas (C x L x E)', 'Qtd', 'R$/m² Ajust.', 'Subtotal']]
    : [['#', 'Descrição da Peça', 'Madeira', 'Medidas (C x L x E)', 'Qtd', 'Valor Peça', 'Total Item']];

  const tableBody = items.map((item, idx) => {
    const comp = item.comprimento ?? item.metragem ?? 0;
    const larg = item.largura ?? 1;
    const dimensionsStr = formatPieceDimensions(comp, larg, item.espessura);

    const unitM2OrPiece = discriminateLabor
      ? formatBRL(item.adjustedM2Price ?? item.adjustedMeterPrice)
      : formatBRL((item.unitPiecePrice || 0) * embedFactor);

    const rowTotal = formatBRL((item.subtotal || 0) * embedFactor);

    return [
      String(idx + 1).padStart(2, '0'),
      item.description || 'Peça sob medida',
      item.woodName || 'Madeira',
      dimensionsStr,
      String(item.quantidade),
      unitM2OrPiece,
      rowTotal
    ];
  });

  doc.autoTable({
    startY: cursorY,
    margin: { left: margin, right: margin },
    head: tableHead,
    body: tableBody,
    theme: 'grid',
    headStyles: {
      fillColor: [24, 24, 27],
      textColor: [250, 250, 250],
      fontStyle: 'bold',
      fontSize: 8.2,
      halign: 'left',
      cellPadding: 3
    },
    bodyStyles: {
      textColor: [39, 39, 42],
      fontSize: 8.2,
      cellPadding: 2.8
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { cellWidth: 'auto', fontStyle: 'bold' },
      2: { cellWidth: 27 },
      3: { halign: 'center', cellWidth: 49 },
      4: { halign: 'center', cellWidth: 11 },
      5: { halign: 'right', cellWidth: 23 },
      6: { halign: 'right', cellWidth: 26, fontStyle: 'bold' }
    }
  });

  cursorY = (doc.lastAutoTable?.finalY || cursorY + 20) + 8;

  // Verifica quebra de página antes do bloco de fechamento
  if (cursorY > pageHeight - 62) {
    doc.addPage();
    cursorY = 20;
  }

  // ==================== OBSERVAÇÕES E QUADRO DE TOTAIS ====================
  const summaryWidth = 86;
  const summaryX = pageWidth - margin - summaryWidth;

  // Resumo físico à esquerda (total de peças e área total em m²)
  doc.setTextColor(82, 82, 91);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Volume: ${summary.totalPiecesCount} peça(s) • Área total: ${formatDecimalBR(summary.totalAreaM2, 2)} m²`,
    margin,
    cursorY + 5
  );

  if (quoteData.notes && String(quoteData.notes).trim()) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(39, 39, 42);
    doc.text('Observações / Condições:', margin, cursorY + 13);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(82, 82, 91);
    const wrappedNotes = doc.splitTextToSize(String(quoteData.notes).trim(), pageWidth - margin * 2 - summaryWidth - 8);
    doc.text(wrappedNotes.slice(0, 5), margin, cursorY + 18);
  }

  if (discriminateLabor) {
    // MODO ATIVADO (Padrão): Mostra Subtotal Madeiras, Mão de Obra e Total Geral
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(summaryX, cursorY, summaryWidth, 20, 2, 2, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(82, 82, 91);
    doc.text('Subtotal Madeiras:', summaryX + 4, cursorY + 7);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(24, 24, 27);
    doc.text(formatBRL(summary.woodSubtotal), summaryX + summaryWidth - 4, cursorY + 7, { align: 'right' });

    const laborLabel =
      summary.laborType === 'percentage'
        ? `Mão de Obra (${formatDecimalBR(summary.laborInput, 0)}%):`
        : 'Mão de Obra:';

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(82, 82, 91);
    doc.text(laborLabel, summaryX + 4, cursorY + 15);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(24, 24, 27);
    doc.text(formatBRL(summary.laborAmount), summaryX + summaryWidth - 4, cursorY + 15, { align: 'right' });

    // Caixa Total Geral Destacada
    doc.setFillColor(24, 24, 27);
    doc.roundedRect(summaryX, cursorY + 22.5, summaryWidth, 13.5, 2, 2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(245, 158, 11);
    doc.text('TOTAL GERAL', summaryX + 4, cursorY + 31);

    doc.setFontSize(12);
    doc.setTextColor(255, 255, 255);
    doc.text(formatBRL(summary.grandTotal), summaryX + summaryWidth - 4, cursorY + 31, { align: 'right' });
  } else {
    // MODO DESATIVADO: Oculta a mão de obra e exibe apenas o Total Geral com o valor já somado
    doc.setFillColor(24, 24, 27);
    doc.roundedRect(summaryX, cursorY, summaryWidth, 16, 2.2, 2.2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(245, 158, 11);
    doc.text('TOTAL GERAL', summaryX + 4, cursorY + 10);

    doc.setFontSize(12.5);
    doc.setTextColor(255, 255, 255);
    doc.text(formatBRL(summary.grandTotal), summaryX + summaryWidth - 4, cursorY + 10, { align: 'right' });
  }

  // ==================== RODAPÉ PROFISSIONAL ====================
  const footerY = pageHeight - 12;
  doc.setDrawColor(228, 228, 231);
  doc.setLineWidth(0.3);
  doc.line(margin, footerY - 5, pageWidth - margin, footerY - 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(113, 113, 122);
  doc.text(
    'Marcenaria do Balbino — Orçamento gerado digitalmente. Medidas de espessura calculadas sob medida.',
    margin,
    footerY
  );
  doc.text('Página 1', pageWidth - margin, footerY, { align: 'right' });

  const fileSlug = sanitizeFileName(`${quoteData.projectName || 'Projeto'}_${quoteData.clientName || 'Cliente'}`);
  const fileName = `Orcamento_Balbino_${fileSlug}.pdf`;

  return { doc, fileName, summary };
}

/**
 * Faz o download direto do PDF no dispositivo.
 */
export function downloadQuotePdf(quoteData) {
  const { doc, fileName } = buildQuotePdfDocument(quoteData);
  doc.save(fileName);
  return { fileName };
}

/**
 * Verifica se o dispositivo consegue compartilhar arquivos PDF pela Web Share API (Android/iOS).
 */
export function canShareFiles() {
  try {
    if (!navigator.share || !navigator.canShare) return false;
    const probe = new File([new Blob(['%PDF-1.4'], { type: 'application/pdf' })], 'teste.pdf', {
      type: 'application/pdf'
    });
    return navigator.canShare({ files: [probe] });
  } catch (_) {
    return false;
  }
}

/**
 * Gera o PDF e envia o ARQUIVO pela Web Share API (folha nativa do Android → WhatsApp),
 * independentemente do campo WhatsApp do Cliente estar preenchido.
 * O fallback (baixar + abrir wa.me) só é usado quando o navegador não suporta compartilhar arquivos (ex.: PC).
 * IMPORTANTE: tudo até navigator.share() roda de forma síncrona dentro do mesmo clique (sem setTimeout).
 */
export async function shareQuotePdfOnWhatsApp(quoteData) {
  const { doc, fileName, summary } = buildQuotePdfDocument(quoteData);
  const pdfBlob = doc.output('blob');
  const pdfFile = new File([pdfBlob], fileName, { type: 'application/pdf' });

  const clientFirstName = (quoteData.clientName || 'cliente').trim().split(' ')[0];
  const projectTitle = (quoteData.projectName || 'seu projeto sob medida').trim();
  const messageText =
    `Olá, ${clientFirstName}! Tudo bem?\n` +
    `Segue em anexo o orçamento da *Marcenaria do Balbino* referente ao projeto *${projectTitle}* ` +
    `(Total: *${formatBRL(summary.grandTotal)}*).\n` +
    `Qualquer dúvida fico à disposição!`;

  const payloadWithText = { files: [pdfFile], text: messageText };
  const payloadFileOnly = { files: [pdfFile] };

  if (navigator.share) {
    // 1. Tenta PDF + mensagem juntos (sem "title", que falha no Android/WhatsApp)
    let canShareWithText = false;
    try {
      canShareWithText = !navigator.canShare || navigator.canShare(payloadWithText);
    } catch (_) {
      canShareWithText = false;
    }

    if (canShareWithText) {
      try {
        await navigator.share(payloadWithText);
        return { method: 'web-share', shared: true, fileName };
      } catch (err) {
        if (err && err.name === 'AbortError') {
          return { method: 'web-share', shared: false, cancelled: true, fileName };
        }
        console.warn('Falha ao compartilhar PDF + texto:', err);
      }
    }

    // 2. Se o aparelho rejeitou arquivo + texto juntos, envia o PDF e copia a mensagem
    let canShareFileOnly = false;
    try {
      canShareFileOnly = !navigator.canShare || navigator.canShare(payloadFileOnly);
    } catch (_) {
      canShareFileOnly = false;
    }

    if (canShareFileOnly) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(messageText).catch(() => { });
        }
        await navigator.share(payloadFileOnly);
        return { method: 'web-share', shared: true, fileName };
      } catch (err) {
        if (err && err.name === 'AbortError') {
          return { method: 'web-share', shared: false, cancelled: true, fileName };
        }
        console.warn('Falha ao compartilhar apenas o PDF:', err);
      }
    }
  }

  // 3. Fallback: baixa o PDF e abre o WhatsApp com a mensagem pronta para anexar
  doc.save(fileName);

  const waPhone = extractWhatsAppNumber(quoteData.clientPhone);
  const encodedMsg = encodeURIComponent(messageText);
  const waUrl = waPhone
    ? `https://wa.me/${waPhone}?text=${encodedMsg}`
    : `https://wa.me/?text=${encodedMsg}`;

  window.open(waUrl, '_blank', 'noopener,noreferrer');
  return { method: 'fallback-wa', shared: true, fileName };
}

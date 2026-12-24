export type PdfFontKey = 'F1' | 'F2' | 'F3' | 'F4';

export type RgbColor = readonly [number, number, number];

export interface ReceiptPdfItem {
  title: string;
  quantity: number;
  unit: string;
  unitPriceLabel: string;
  lineTotalLabel: string;
}

export interface ReceiptPdfInput {
  receiptNumber: string;
  checkCode: string;
  orderCode: string;
  formattedDate: string;
  isConfirmedDelivered: boolean;
  farmName: string;
  buyerName: string;
  channelLabel: string;
  deliveryMode: string;
  deliveryLandmark: string;
  riderLine?: string;
  deliveryNote?: string;
  items: ReceiptPdfItem[];
  deliveryFeeLine?: {
    label: string;
    distanceLabel: string;
    amountLabel: string;
  };
  paymentMethod: string;
  paymentStatusLabel: string;
  paymentReference?: string;
  payerHint?: string;
  totalLabel: string;
  altTotalLabel: string;
  rateLabel: string;
  agreementCode: string;
  qrMatrix?: {
    size: number;
    isDark: (row: number, col: number) => boolean;
  } | null;
}

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 44;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

export function pdfSafeText(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00B7/g, ' | ')
    .replace(/\u2248/g, '~')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E]/g, '');
}

function escapePdfLiteral(text: string): string {
  return pdfSafeText(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function estimateCharWidth(ch: string, font: PdfFontKey, fontSize: number): number {
  if (font === 'F3' || font === 'F4') {
    return fontSize * 0.6;
  }
  const boldScale = font === 'F2' ? 1.06 : 1;
  let w = 0.54;
  if ('ijlI.,:;|!`\''.includes(ch)) w = 0.25;
  else if ('ftr()[]{} '.includes(ch)) w = 0.31;
  else if ('mwMW@'.includes(ch)) w = 0.84;
  else if (ch >= 'A' && ch <= 'Z') w = 0.67;
  else if (ch >= '0' && ch <= '9') w = 0.55;
  else if ('-_"^~'.includes(ch)) w = 0.42;
  else if ('%&+$#'.includes(ch)) w = 0.68;
  return w * boldScale * fontSize;
}

function measureTextWidth(text: string, font: PdfFontKey, fontSize: number): number {
  const safe = pdfSafeText(text);
  let width = 0;
  for (let i = 0; i < safe.length; i += 1) {
    width += estimateCharWidth(safe[i], font, fontSize);
  }
  return width;
}

function wrapText(text: string, maxWidth: number, font: PdfFontKey, fontSize: number): string[] {
  const safe = pdfSafeText(text).trim();
  if (!safe) return [];
  const words = safe.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (measureTextWidth(candidate, font, fontSize) <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) {
      lines.push(current);
      current = '';
    }
    // Break overly long tokens so they never overflow the column
    if (measureTextWidth(word, font, fontSize) > maxWidth) {
      let chunk = '';
      for (const ch of word) {
        if (measureTextWidth(chunk + ch, font, fontSize) > maxWidth && chunk) {
          lines.push(chunk);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      current = chunk;
    } else {
      current = word;
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines;
}

function fmtNum(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2) : '0.00';
}

function rgbFill(color: RgbColor): string {
  return `${(color[0] / 255).toFixed(3)} ${(color[1] / 255).toFixed(3)} ${(color[2] / 255).toFixed(3)} rg`;
}

function rgbStroke(color: RgbColor): string {
  return `${(color[0] / 255).toFixed(3)} ${(color[1] / 255).toFixed(3)} ${(color[2] / 255).toFixed(3)} RG`;
}

class PdfCanvas {
  private pages: string[][] = [[]];

  private get ops(): string[] {
    return this.pages[this.pages.length - 1];
  }

  private y(topY: number): number {
    return PAGE_HEIGHT - topY;
  }

  addPage(): void {
    this.pages.push([]);
  }

  fillRect(x: number, topY: number, w: number, h: number, color: RgbColor): void {
    this.ops.push(
      `q ${rgbFill(color)} ${fmtNum(x)} ${fmtNum(this.y(topY + h))} ${fmtNum(w)} ${fmtNum(h)} re f Q`
    );
  }

  roundedRect(
    x: number,
    topY: number,
    w: number,
    h: number,
    radius: number,
    fill: RgbColor,
    stroke: RgbColor,
    lineWidth = 1
  ): void {
    const r = Math.min(radius, w / 2, h / 2);
    const k = 0.55228475 * r;
    const x0 = x;
    const x1 = x + w;
    const yTop = this.y(topY);
    const yBot = this.y(topY + h);

    const path = [
      `${fmtNum(x0 + r)} ${fmtNum(yTop)} m`,
      `${fmtNum(x1 - r)} ${fmtNum(yTop)} l`,
      `${fmtNum(x1 - r + k)} ${fmtNum(yTop)} ${fmtNum(x1)} ${fmtNum(yTop - r + k)} ${fmtNum(x1)} ${fmtNum(yTop - r)} c`,
      `${fmtNum(x1)} ${fmtNum(yBot + r)} l`,
      `${fmtNum(x1)} ${fmtNum(yBot + r - k)} ${fmtNum(x1 - r + k)} ${fmtNum(yBot)} ${fmtNum(x1 - r)} ${fmtNum(yBot)} c`,
      `${fmtNum(x0 + r)} ${fmtNum(yBot)} l`,
      `${fmtNum(x0 + r - k)} ${fmtNum(yBot)} ${fmtNum(x0)} ${fmtNum(yBot + r - k)} ${fmtNum(x0)} ${fmtNum(yBot + r)} c`,
      `${fmtNum(x0)} ${fmtNum(yTop - r)} l`,
      `${fmtNum(x0)} ${fmtNum(yTop - r + k)} ${fmtNum(x0 + r - k)} ${fmtNum(yTop)} ${fmtNum(x0 + r)} ${fmtNum(yTop)} c`,
      'h',
      'B',
    ].join(' ');

    this.ops.push(
      `q ${fmtNum(lineWidth)} w ${rgbFill(fill)} ${rgbStroke(stroke)} ${path} Q`
    );
  }

  line(
    x1: number,
    topY1: number,
    x2: number,
    topY2: number,
    color: RgbColor,
    lineWidth = 1
  ): void {
    this.ops.push(
      `q ${fmtNum(lineWidth)} w ${rgbStroke(color)} ${fmtNum(x1)} ${fmtNum(this.y(topY1))} m ${fmtNum(x2)} ${fmtNum(this.y(topY2))} l S Q`
    );
  }

  strokeRect(
    x: number,
    topY: number,
    w: number,
    h: number,
    color: RgbColor,
    lineWidth = 0.85,
    fill?: RgbColor
  ): void {
    if (fill) {
      this.ops.push(
        `q ${fmtNum(lineWidth)} w ${rgbFill(fill)} ${rgbStroke(color)} ${fmtNum(x)} ${fmtNum(this.y(topY + h))} ${fmtNum(w)} ${fmtNum(h)} re B Q`
      );
    } else {
      this.ops.push(
        `q ${fmtNum(lineWidth)} w ${rgbStroke(color)} ${fmtNum(x)} ${fmtNum(this.y(topY + h))} ${fmtNum(w)} ${fmtNum(h)} re S Q`
      );
    }
  }

  checkbox(x: number, topY: number, size: number, checked: boolean, accent: RgbColor = BRAND_GREEN): void {
    if (checked) {
      this.strokeRect(x, topY, size, size, accent, 1, accent);
      this.line(x + size * 0.2, topY + size * 0.52, x + size * 0.42, topY + size * 0.76, WHITE, 1.35);
      this.line(x + size * 0.42, topY + size * 0.76, x + size * 0.82, topY + size * 0.24, WHITE, 1.35);
    } else {
      this.strokeRect(x, topY, size, size, BORDER, 1, WHITE);
    }
  }

  text(
    rawText: string,
    x: number,
    baselineTopY: number,
    font: PdfFontKey,
    fontSize: number,
    color: RgbColor,
    align: 'left' | 'right' | 'center' = 'left'
  ): void {
    const safe = pdfSafeText(rawText);
    if (!safe) return;
    let drawX = x;
    if (align === 'right') {
      drawX = x - measureTextWidth(safe, font, fontSize);
    } else if (align === 'center') {
      drawX = x - measureTextWidth(safe, font, fontSize) / 2;
    }
    this.ops.push(
      `BT /${font} ${fmtNum(fontSize)} Tf ${rgbFill(color)} 1 0 0 1 ${fmtNum(drawX)} ${fmtNum(this.y(baselineTopY))} Tm (${escapePdfLiteral(safe)}) Tj ET`
    );
  }

  toPdfBytes(): Uint8Array {
    const encoder = new TextEncoder();
    const parts: Uint8Array[] = [];
    const offsets: number[] = [0]; // index 0 is unused free object
    let byteOffset = 0;

    const pushAscii = (str: string) => {
      const bytes = encoder.encode(str);
      parts.push(bytes);
      byteOffset += bytes.byteLength;
    };

    const addObj = (id: number, body: string) => {
      offsets[id] = byteOffset;
      pushAscii(`${id} 0 obj\n${body}\nendobj\n`);
    };

    // Binary header comment ensures tools treat file as binary PDF 1.4
    const header = new Uint8Array([
      0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a,
      0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a,
    ]);
    parts.push(header);
    byteOffset += header.byteLength;

    const pageCount = this.pages.length;
    const firstPageObjId = 7;
    const pageIds: number[] = [];
    for (let i = 0; i < pageCount; i += 1) {
      pageIds.push(firstPageObjId + i * 2);
    }

    addObj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    addObj(
      2,
      `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageCount} >>`
    );
    addObj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    addObj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    addObj(5, '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>');
    addObj(6, '<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>');

    for (let i = 0; i < pageCount; i += 1) {
      const pageObjId = firstPageObjId + i * 2;
      const contentObjId = pageObjId + 1;
      const stream = this.pages[i].join('\n');
      const streamBytes = encoder.encode(stream);

      addObj(
        pageObjId,
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmtNum(PAGE_WIDTH)} ${fmtNum(PAGE_HEIGHT)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >> >> /Contents ${contentObjId} 0 R >>`
      );
      offsets[contentObjId] = byteOffset;
      pushAscii(`${contentObjId} 0 obj\n<< /Length ${streamBytes.byteLength} >>\nstream\n`);
      parts.push(streamBytes);
      byteOffset += streamBytes.byteLength;
      pushAscii('\nendstream\nendobj\n');
    }

    const totalObjects = offsets.length;
    const xrefOffset = byteOffset;
    pushAscii(`xref\n0 ${totalObjects}\n`);
    pushAscii('0000000000 65535 f \n');
    for (let id = 1; id < totalObjects; id += 1) {
      const padded = String(offsets[id] ?? 0).padStart(10, '0');
      pushAscii(`${padded} 00000 n \n`);
    }
    pushAscii(`trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

    const output = new Uint8Array(byteOffset);
    let cursor = 0;
    for (const chunk of parts) {
      output.set(chunk, cursor);
      cursor += chunk.byteLength;
    }
    return output;
  }
}

const DARK_GREEN: RgbColor = [20, 40, 29];
const BRAND_GREEN: RgbColor = [27, 107, 58];
const DEEP_GREEN: RgbColor = [20, 83, 45];
const WHITE: RgbColor = [255, 255, 255];
const SURFACE: RgbColor = [248, 250, 247];
const MINT_BG: RgbColor = [237, 245, 240];
const MINT_BORDER: RgbColor = [199, 222, 201];
const BORDER: RgbColor = [220, 227, 218];
const ROW_DIVIDER: RgbColor = [237, 242, 236];
const MUTED: RgbColor = [82, 96, 88];
const BODY: RgbColor = [53, 71, 61];
const SUBTLE: RgbColor = [75, 91, 81];

export function buildReceiptPdfBytes(input: ReceiptPdfInput): Uint8Array {
  const pdf = new PdfCanvas();
  let y = 52;

  // Header band
  pdf.fillRect(MARGIN, y - 16, CONTENT_WIDTH, 58, DARK_GREEN);
  pdf.text('HarvestLine', MARGIN + 16, y + 8, 'F2', 18, WHITE, 'left');
  pdf.text(
    input.isConfirmedDelivered
      ? 'Official Farm Produce Delivery & Payment Receipt'
      : 'Dispatched Farm Produce Delivery Note',
    MARGIN + 16,
    y + 26,
    'F1',
    10,
    WHITE,
    'left'
  );
  pdf.text(input.receiptNumber, PAGE_WIDTH - MARGIN - 16, y + 6, 'F4', 11, WHITE, 'right');
  pdf.text(`Verify: ${input.checkCode}`, PAGE_WIDTH - MARGIN - 16, y + 20, 'F1', 9, WHITE, 'right');
  pdf.text(input.formattedDate, PAGE_WIDTH - MARGIN - 16, y + 32, 'F1', 9, WHITE, 'right');

  y += 66;

  // Metadata card
  const rightColWidth = CONTENT_WIDTH / 2 - 22;
  const deliveryLines = wrapText(
    `${input.deliveryMode} - ${input.deliveryLandmark}`,
    rightColWidth,
    'F1',
    9.5
  );
  const riderLines = input.riderLine ? wrapText(input.riderLine, rightColWidth, 'F1', 9.5) : [];
  const noteLines = input.deliveryNote
    ? wrapText(`Note: ${input.deliveryNote}`, rightColWidth, 'F1', 9.5)
    : [];
  const metaHeight = Math.max(
    78,
    54 + (deliveryLines.length + riderLines.length + noteLines.length) * 12
  );

  pdf.roundedRect(MARGIN, y, CONTENT_WIDTH, metaHeight, 6, SURFACE, BORDER, 1);
  pdf.text('SUPPLIER / FARM', MARGIN + 14, y + 18, 'F2', 8.5, MUTED);
  pdf.text('BUYER & DELIVERY POINT', MARGIN + CONTENT_WIDTH / 2 + 8, y + 18, 'F2', 8.5, MUTED);

  const farmLine = wrapText(input.farmName, rightColWidth, 'F2', 11)[0] || input.farmName;
  const buyerLine = wrapText(input.buyerName, rightColWidth, 'F2', 11)[0] || input.buyerName;
  pdf.text(farmLine, MARGIN + 14, y + 34, 'F2', 11, DARK_GREEN);
  pdf.text(buyerLine, MARGIN + CONTENT_WIDTH / 2 + 8, y + 34, 'F2', 11, DARK_GREEN);
  pdf.text(
    `Order: ${input.orderCode} (${input.channelLabel})`,
    MARGIN + 14,
    y + 50,
    'F1',
    9.5,
    SUBTLE
  );

  let rightY = y + 50;
  for (const line of [...deliveryLines, ...riderLines, ...noteLines]) {
    pdf.text(line, MARGIN + CONTENT_WIDTH / 2 + 8, rightY, 'F1', 9.5, SUBTLE);
    rightY += 12;
  }

  y += metaHeight + 24;

  // Table header
  const drawTableHeader = () => {
    pdf.text('PRODUCE ITEM', MARGIN, y, 'F2', 9, MUTED);
    pdf.text('QUANTITY', MARGIN + 260, y, 'F2', 9, MUTED);
    pdf.text('UNIT PRICE', MARGIN + 405, y, 'F2', 9, MUTED, 'right');
    pdf.text('LINE TOTAL', PAGE_WIDTH - MARGIN, y, 'F2', 9, MUTED, 'right');
    y += 8;
    pdf.line(MARGIN, y, PAGE_WIDTH - MARGIN, y, BORDER, 1);
    y += 18;
  };
  drawTableHeader();

  // Items
  for (const item of input.items) {
    if (y > PAGE_HEIGHT - 110) {
      pdf.addPage();
      y = 52;
      drawTableHeader();
    }
    const titleLines = wrapText(item.title || 'Produce item', 245, 'F1', 10);
    const displayLines = titleLines.length > 0 ? titleLines : ['Produce item'];
    displayLines.forEach((line, idx) => {
      pdf.text(line, MARGIN, y + idx * 13, 'F1', 10, DARK_GREEN);
    });
    pdf.text(`${item.quantity} ${item.unit}`, MARGIN + 260, y, 'F3', 9.5, BODY);
    pdf.text(item.unitPriceLabel, MARGIN + 405, y, 'F3', 9.5, BODY, 'right');
    pdf.text(item.lineTotalLabel, PAGE_WIDTH - MARGIN, y, 'F4', 9.5, DARK_GREEN, 'right');

    y += Math.max(18, displayLines.length * 13 + 6);
    pdf.line(MARGIN, y - 6, PAGE_WIDTH - MARGIN, y - 6, ROW_DIVIDER, 0.75);
    y += 6;
  }

  if (input.deliveryFeeLine) {
    if (y > PAGE_HEIGHT - 110) {
      pdf.addPage();
      y = 52;
      drawTableHeader();
    }
    const feeLines = wrapText(input.deliveryFeeLine.label, 245, 'F1', 10);
    feeLines.forEach((line, idx) => {
      pdf.text(line, MARGIN, y + idx * 13, 'F1', 10, DARK_GREEN);
    });
    pdf.text(input.deliveryFeeLine.distanceLabel, MARGIN + 260, y, 'F3', 9.5, BODY);
    pdf.text(input.deliveryFeeLine.amountLabel, MARGIN + 405, y, 'F3', 9.5, BODY, 'right');
    pdf.text(input.deliveryFeeLine.amountLabel, PAGE_WIDTH - MARGIN, y, 'F4', 9.5, DARK_GREEN, 'right');
    y += Math.max(18, feeLines.length * 13 + 6);
  }

  y += 10;
  if (y + 160 > PAGE_HEIGHT - 36) {
    pdf.addPage();
    y = 52;
  }
  pdf.line(MARGIN, y, PAGE_WIDTH - MARGIN, y, BORDER, 1);
  y += 24;

  // Payment & Totals
  const payMethodLines = wrapText(
    `Payment Method: ${input.paymentMethod} (${input.paymentStatusLabel})`,
    310,
    'F2',
    10
  );
  payMethodLines.forEach((line, idx) => {
    pdf.text(line, MARGIN, y + idx * 13, 'F2', 10, DARK_GREEN);
  });

  pdf.text('TOTAL SETTLED', PAGE_WIDTH - MARGIN, y - 6, 'F1', 9, MUTED, 'right');
  pdf.text(input.totalLabel, PAGE_WIDTH - MARGIN, y + 14, 'F4', 15, DARK_GREEN, 'right');
  pdf.text(
    `Approx. ${input.altTotalLabel} (${input.rateLabel})`,
    PAGE_WIDTH - MARGIN,
    y + 27,
    'F1',
    8.5,
    MUTED,
    'right'
  );

  let payY = y + Math.max(16, payMethodLines.length * 13 + 4);
  if (input.paymentReference) {
    pdf.text(`Transaction Ref: ${input.paymentReference}`, MARGIN, payY, 'F4', 9.5, BRAND_GREEN);
    payY += 14;
  }
  if (input.payerHint) {
    pdf.text(`Payer Phone: ${input.payerHint}`, MARGIN, payY, 'F1', 9.5, MUTED);
    payY += 14;
  }

  y = Math.max(y + 42, payY + 14);
  if (y + 96 > PAGE_HEIGHT - 36) {
    pdf.addPage();
    y = 52;
  }

  // Verification QR Card
  pdf.roundedRect(MARGIN, y, CONTENT_WIDTH, 92, 6, MINT_BG, MINT_BORDER, 1);
  const qrBoxSize = 72;
  const qrBoxX = MARGIN + 12;
  const qrBoxY = y + 10;
  pdf.fillRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, WHITE);

  if (input.qrMatrix && input.qrMatrix.size > 0) {
    const quietZone = 2;
    const totalModules = input.qrMatrix.size + quietZone * 2;
    const moduleSize = qrBoxSize / totalModules;
    for (let row = 0; row < input.qrMatrix.size; row += 1) {
      let col = 0;
      while (col < input.qrMatrix.size) {
        if (input.qrMatrix.isDark(row, col)) {
          const startCol = col;
          while (col < input.qrMatrix.size && input.qrMatrix.isDark(row, col)) {
            col += 1;
          }
          pdf.fillRect(
            qrBoxX + (startCol + quietZone) * moduleSize,
            qrBoxY + (row + quietZone) * moduleSize,
            (col - startCol) * moduleSize + 0.08,
            moduleSize + 0.08,
            DARK_GREEN
          );
        } else {
          col += 1;
        }
      }
    }
  } else {
    pdf.text(input.checkCode, qrBoxX + qrBoxSize / 2, qrBoxY + qrBoxSize / 2 + 3, 'F4', 8, MUTED, 'center');
  }

  pdf.text(
    `Status: ${
      input.isConfirmedDelivered
        ? 'Delivery Sent Out & Confirmed'
        : 'Delivery Dispatched (In Transit)'
    }`,
    MARGIN + 98,
    y + 30,
    'F2',
    9.5,
    DEEP_GREEN
  );
  pdf.text(
    `Scan QR to verify receipt ${input.receiptNumber} (Check: ${input.checkCode})`,
    MARGIN + 98,
    y + 48,
    'F1',
    8.5,
    BODY
  );
  pdf.text(
    `Agreement: ${input.agreementCode} | Generated via HarvestLine`,
    MARGIN + 98,
    y + 64,
    'F1',
    8.5,
    BODY
  );

  return pdf.toPdfBytes();
}

export function buildReceiptPdfBlob(input: ReceiptPdfInput): Blob {
  const bytes = buildReceiptPdfBytes(input);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: 'application/pdf' });
}

export interface AgreementPdfInput {
  agreementCode: string;
  version: string;
  isBulkBinding: boolean;
  farmName: string;
  buyerName: string;
  orderCode: string;
  inspectionLabel: string;
  items: { quantity: number; unit: string; title: string; lineTotalLabel: string }[];
  totalLabel: string;
  clauses: { number: string | number; title: string; body: string }[];
  buyerSigned: boolean;
  sellerSigned: boolean;
}

export function buildAgreementPdfBytes(input: AgreementPdfInput): Uint8Array {
  const pdf = new PdfCanvas();
  let y = 48;

  pdf.fillRect(MARGIN, y - 14, CONTENT_WIDTH, 56, DARK_GREEN);
  pdf.text('HarvestLine Trade Agreement', MARGIN + 16, y + 8, 'F2', 16, WHITE);
  pdf.text(
    input.isBulkBinding
      ? 'Bulk Supply Binding Agreement & Return/Reject Terms'
      : 'Standard Produce Protection & Return/Reject Terms',
    MARGIN + 16,
    y + 25,
    'F1',
    9.5,
    WHITE
  );
  pdf.text(input.agreementCode, PAGE_WIDTH - MARGIN - 16, y + 8, 'F4', 11, WHITE, 'right');
  pdf.text(`v${input.version}`, PAGE_WIDTH - MARGIN - 16, y + 24, 'F1', 9, WHITE, 'right');

  y += 62;
  pdf.roundedRect(MARGIN, y, CONTENT_WIDTH, 72, 6, SURFACE, BORDER, 1);
  pdf.text('SELLER / SUPPLIER', MARGIN + 14, y + 18, 'F2', 8.5, MUTED);
  pdf.text('BUYER & DELIVERY POINT', MARGIN + CONTENT_WIDTH / 2 + 8, y + 18, 'F2', 8.5, MUTED);

  const colW = CONTENT_WIDTH / 2 - 22;
  pdf.text(wrapText(input.farmName, colW, 'F2', 10.5)[0] || input.farmName, MARGIN + 14, y + 34, 'F2', 10.5, DARK_GREEN);
  pdf.text(wrapText(input.buyerName, colW, 'F2', 10.5)[0] || input.buyerName, MARGIN + CONTENT_WIDTH / 2 + 8, y + 34, 'F2', 10.5, DARK_GREEN);
  pdf.text(`Order: ${input.orderCode}`, MARGIN + 14, y + 50, 'F1', 9, SUBTLE);
  pdf.text(`Inspection: ${input.inspectionLabel}`, MARGIN + CONTENT_WIDTH / 2 + 8, y + 50, 'F1', 9, SUBTLE);

  y += 94;
  pdf.text('Contracted Items & Quantities', MARGIN, y, 'F2', 10, DARK_GREEN);
  y += 14;
  pdf.line(MARGIN, y, PAGE_WIDTH - MARGIN, y, BORDER, 1);
  y += 14;

  for (const item of input.items) {
    if (y > PAGE_HEIGHT - 80) {
      pdf.addPage();
      y = 52;
    }
    const itemLines = wrapText(`${item.quantity} ${item.unit}  ${item.title}`, CONTENT_WIDTH - 120, 'F1', 9.5);
    itemLines.forEach((line, idx) => {
      pdf.text(line, MARGIN, y + idx * 12, 'F1', 9.5, DARK_GREEN);
    });
    pdf.text(item.lineTotalLabel, PAGE_WIDTH - MARGIN, y, 'F4', 9.5, DARK_GREEN, 'right');
    y += Math.max(16, itemLines.length * 12 + 4);
  }

  y += 6;
  pdf.text('TOTAL ORDER VALUE', MARGIN, y, 'F2', 9.5, DARK_GREEN);
  pdf.text(input.totalLabel, PAGE_WIDTH - MARGIN, y, 'F4', 9.5, DARK_GREEN, 'right');

  y += 28;
  pdf.text('Terms & Anti-Manipulation Clauses', MARGIN, y, 'F2', 10, DARK_GREEN);
  y += 16;

  for (const clause of input.clauses) {
    const bodyLines = wrapText(clause.body, CONTENT_WIDTH, 'F1', 9);
    const blockH = 13 + bodyLines.length * 12 + 10;
    if (y + blockH > PAGE_HEIGHT - 50) {
      pdf.addPage();
      y = 52;
    }
    pdf.text(`${clause.number}. ${clause.title}`, MARGIN, y, 'F2', 9.5, DARK_GREEN);
    y += 13;
    for (const line of bodyLines) {
      pdf.text(line, MARGIN, y, 'F1', 9, SUBTLE);
      y += 12;
    }
    y += 10;
  }

  y += 12;
  if (y + 62 > PAGE_HEIGHT - 36) {
    pdf.addPage();
    y = 52;
  }
  pdf.roundedRect(MARGIN, y, CONTENT_WIDTH, 56, 6, SURFACE, MINT_BORDER, 1);
  pdf.text(
    `Buyer Accepted: ${input.buyerSigned ? 'YES (Signed at Checkout)' : 'Pending'}`,
    MARGIN + 14,
    y + 22,
    'F2',
    9,
    DARK_GREEN
  );
  pdf.text(
    `Seller Co-Signed: ${input.sellerSigned ? 'YES (Co-signed by Supplier)' : 'Pending Seller Co-Signature'}`,
    MARGIN + CONTENT_WIDTH / 2 + 8,
    y + 22,
    'F2',
    9,
    DARK_GREEN
  );
  pdf.text(
    'Withhold your 4-digit Handover PIN if items are wrong, stale, short-weighted, or tampered with.',
    MARGIN + 14,
    y + 42,
    'F1',
    8.5,
    MUTED
  );

  return pdf.toPdfBytes();
}

export function buildAgreementPdfBlob(input: AgreementPdfInput): Blob {
  const bytes = buildAgreementPdfBytes(input);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: 'application/pdf' });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = safeFilename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
}

const AMBER_DARK: RgbColor = [122, 65, 0];
const AMBER_BG: RgbColor = [254, 247, 236];
const AMBER_BORDER: RgbColor = [245, 208, 169];

export interface BlankAgreementPdfInput {
  version: string;
  clauses: { number: string | number; title: string; body: string }[];
  supportPhone?: string;
}

export function buildBlankAgreementPdfBytes(input: BlankAgreementPdfInput): Uint8Array {
  const pdf = new PdfCanvas();
  let y = 44;

  pdf.fillRect(MARGIN, y - 12, CONTENT_WIDTH, 54, DARK_GREEN);
  pdf.text('HarvestLine Seller-Buyer Trade Agreement', MARGIN + 16, y + 10, 'F2', 15, WHITE);
  pdf.text(
    'Printable Bulk & Standard Supply Agreement Form (Fill & Sign)',
    MARGIN + 16,
    y + 27,
    'F1',
    9,
    WHITE
  );
  pdf.text(`v${input.version}`, PAGE_WIDTH - MARGIN - 16, y + 10, 'F4', 10, WHITE, 'right');
  pdf.text('BLANK FORM', PAGE_WIDTH - MARGIN - 16, y + 26, 'F2', 8.5, WHITE, 'right');

  y += 58;
  const colW = (CONTENT_WIDTH - 14) / 2;
  const drawFieldBox = (label: string, x: number, topY: number, w: number, h = 28) => {
    pdf.text(label, x, topY, 'F2', 7.5, MUTED);
    pdf.strokeRect(x, topY + 4, w, h, BORDER, 0.85, SURFACE);
  };

  drawFieldBox('AGREEMENT / ORDER CODE', MARGIN, y, colW, 24);
  drawFieldBox('DATE (DD / MM / YYYY)', MARGIN + colW + 14, y, colW, 24);
  y += 38;
  drawFieldBox('SELLER / FARM / COOPERATIVE NAME', MARGIN, y, colW, 24);
  drawFieldBox('BUYER / BUSINESS NAME', MARGIN + colW + 14, y, colW, 24);
  y += 38;
  drawFieldBox('SELLER PHONE & ORIGIN HUB / TOWN', MARGIN, y, colW, 24);
  drawFieldBox('BUYER PHONE & DROP-OFF DESTINATION', MARGIN + colW + 14, y, colW, 24);
  y += 38;
  drawFieldBox('RIDER NAME / VEHICLE & PLATE NO.', MARGIN, y, colW, 24);
  pdf.text('AGREEMENT TIER & INSPECTION WINDOW', MARGIN + colW + 14, y, 'F2', 7.5, MUTED);
  pdf.checkbox(MARGIN + colW + 14, y + 9, 10, false);
  pdf.text('Bulk Supply (Co-Sign)', MARGIN + colW + 28, y + 18, 'F1', 8.5, DARK_GREEN);
  pdf.checkbox(MARGIN + colW + 128, y + 9, 10, false);
  pdf.text('Standard Order', MARGIN + colW + 142, y + 18, 'F1', 8.5, DARK_GREEN);

  y += 44;
  pdf.text('CONTRACTED PRODUCE / FISH ITEMS', MARGIN, y, 'F2', 9, DARK_GREEN);
  y += 6;
  const cols = [
    { label: 'Produce / Species & Grade', x: MARGIN, w: 222 },
    { label: 'Qty & Unit', x: MARGIN + 222, w: 78 },
    { label: 'Unit Price', x: MARGIN + 300, w: 82 },
    { label: 'Seal / Crate Tag', x: MARGIN + 382, w: 63 },
    { label: 'Line Total', x: MARGIN + 445, w: CONTENT_WIDTH - 445 },
  ];
  pdf.fillRect(MARGIN, y, CONTENT_WIDTH, 18, MINT_BG);
  for (const col of cols) {
    pdf.strokeRect(col.x, y, col.w, 18, BORDER, 0.75);
    pdf.text(col.label, col.x + 5, y + 12, 'F2', 7.5, DEEP_GREEN);
  }
  y += 18;
  for (let row = 0; row < 5; row += 1) {
    for (const col of cols) {
      pdf.strokeRect(col.x, y, col.w, 22, BORDER, 0.75, WHITE);
    }
    y += 22;
  }
  pdf.strokeRect(MARGIN, y, 445, 20, BORDER, 0.75, SURFACE);
  pdf.text('TOTAL AGREED ORDER VALUE (KES / USD)', MARGIN + 437, y + 13, 'F2', 8.5, DARK_GREEN, 'right');
  pdf.strokeRect(MARGIN + 445, y, CONTENT_WIDTH - 445, 20, BORDER, 0.75, WHITE);

  y += 34;
  pdf.text('AGREEMENT TERMS & ANTI-MANIPULATION CLAUSES', MARGIN, y, 'F2', 9.5, DARK_GREEN);
  y += 14;
  for (const clause of input.clauses) {
    const bodyLines = wrapText(clause.body, CONTENT_WIDTH, 'F1', 8.5);
    const needed = 12 + bodyLines.length * 11 + 8;
    if (y + needed > PAGE_HEIGHT - 120) {
      pdf.addPage();
      y = 48;
    }
    pdf.text(`${clause.number}. ${clause.title}`, MARGIN, y, 'F2', 9, DARK_GREEN);
    y += 11;
    for (const line of bodyLines) {
      pdf.text(line, MARGIN, y, 'F1', 8.5, SUBTLE);
      y += 10.5;
    }
    y += 7;
  }

  if (y + 115 > PAGE_HEIGHT - 30) {
    pdf.addPage();
    y = 48;
  }
  y += 6;
  pdf.roundedRect(MARGIN, y, CONTENT_WIDTH, 100, 6, SURFACE, MINT_BORDER, 1);
  pdf.text('SIGNATURES & HANDOVER ACKNOWLEDGEMENT', MARGIN + 14, y + 16, 'F2', 8.5, DEEP_GREEN);
  const sigW = (CONTENT_WIDTH - 56) / 3;
  const labels = ['BUYER SIGNATURE / NAME & DATE', 'SELLER SIGNATURE / NAME & DATE', 'RIDER / HUB WITNESS & DATE'];
  labels.forEach((lbl, idx) => {
    const sx = MARGIN + 14 + idx * (sigW + 14);
    pdf.line(sx, y + 66, sx + sigW, y + 66, MUTED, 0.8);
    pdf.text(lbl, sx, y + 78, 'F2', 6.8, MUTED);
    pdf.text('Date: ____ / ____ / 20____', sx, y + 90, 'F1', 7.2, SUBTLE);
  });

  if (input.supportPhone) {
    pdf.text(
      `HarvestLine Support & Offline SMS Desk: ${input.supportPhone} | Template v${input.version}`,
      MARGIN,
      y + 114,
      'F1',
      7.8,
      MUTED
    );
  }

  return pdf.toPdfBytes();
}

export function buildBlankAgreementPdfBlob(input: BlankAgreementPdfInput): Blob {
  const bytes = buildBlankAgreementPdfBytes(input);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: 'application/pdf' });
}

export interface ReturnFormPdfInput {
  isBlank?: boolean;
  formRef?: string;
  claimDate?: string;
  orderCode?: string;
  agreementCode?: string;
  farmName?: string;
  buyerName?: string;
  buyerPhone?: string;
  deliveryPoint?: string;
  riderInfo?: string;
  affectedItemTitle?: string;
  orderedQtyLabel?: string;
  affectedQtyLabel?: string;
  inspectionWindowLabel?: string;
  selectedReasonId?: string;
  reasonOptions: { id: string; shortLabel: string }[];
  selectedResolutionId?: string;
  resolutionOptions: { id: string; label: string }[];
  checklist: { key: string; label: string; checked: boolean }[];
  description?: string;
  evidenceNote?: string;
  buyerSignatureName?: string;
  buyerSignedDate?: string;
  sellerResponse?: string;
  claimStatusLabel?: string;
  supportPhone?: string;
}

export function buildReturnFormPdfBytes(input: ReturnFormPdfInput): Uint8Array {
  const pdf = new PdfCanvas();
  const isBlank = Boolean(input.isBlank);
  let y = 42;

  // Header band
  pdf.fillRect(MARGIN, y - 12, CONTENT_WIDTH, 56, AMBER_DARK);
  pdf.text('HarvestLine Return / Reject Products Form', MARGIN + 16, y + 10, 'F2', 15, WHITE);
  pdf.text(
    isBlank
      ? 'Printable Claim & Quality Inspection Form (Complete by Pen or Online)'
      : 'Completed Product Return / Reject Claim Record',
    MARGIN + 16,
    y + 27,
    'F1',
    9,
    WHITE
  );
  pdf.text(input.formRef || 'HL-RET-FORM', PAGE_WIDTH - MARGIN - 16, y + 10, 'F4', 10, WHITE, 'right');
  pdf.text(
    input.claimDate || 'Date: ____/____/20____',
    PAGE_WIDTH - MARGIN - 16,
    y + 26,
    'F1',
    8.5,
    WHITE,
    'right'
  );

  y += 58;
  pdf.roundedRect(MARGIN, y, CONTENT_WIDTH, 26, 4, AMBER_BG, AMBER_BORDER, 0.85);
  pdf.text(
    'IMPORTANT: Withhold your 4-digit Handover PIN until wrong, stale, short-weighted, or tampered produce is inspected and logged.',
    MARGIN + 10,
    y + 16,
    'F2',
    7.8,
    AMBER_DARK
  );

  y += 38;
  const colW = (CONTENT_WIDTH - 12) / 2;
  const drawValueBox = (label: string, value: string | undefined, x: number, topY: number, w: number, h = 23) => {
    pdf.text(label, x, topY, 'F2', 7.3, MUTED);
    pdf.strokeRect(x, topY + 4, w, h, BORDER, 0.85, isBlank || !value ? WHITE : SURFACE);
    if (!isBlank && value) {
      const clipped = wrapText(value, w - 12, 'F1', 9)[0] || '';
      pdf.text(clipped, x + 6, topY + 18, 'F1', 9, DARK_GREEN);
    }
  };

  // Section 1: Order & Parties
  pdf.text('1. ORDER, PARTIES & DELIVERY DETAILS', MARGIN, y, 'F2', 9, DARK_GREEN);
  y += 10;
  drawValueBox('ORDER CODE', input.orderCode, MARGIN, y, colW / 2 - 4);
  drawValueBox('AGREEMENT REF', input.agreementCode, MARGIN + colW / 2 + 4, y, colW / 2 - 4);
  drawValueBox('INSPECTION WINDOW', input.inspectionWindowLabel, MARGIN + colW + 12, y, colW);
  y += 34;
  drawValueBox('SELLER / FARM / COOPERATIVE', input.farmName, MARGIN, y, colW);
  drawValueBox('BUYER NAME', input.buyerName, MARGIN + colW + 12, y, colW);
  y += 34;
  drawValueBox('BUYER PHONE / CONTACT', input.buyerPhone, MARGIN, y, colW);
  drawValueBox('RIDER NAME / VEHICLE PLATE', input.riderInfo, MARGIN + colW + 12, y, colW);
  y += 34;
  drawValueBox('DELIVERY POINT / AGGREGATION HUB', input.deliveryPoint, MARGIN, y, CONTENT_WIDTH);

  // Section 2: Affected Item
  y += 42;
  pdf.text('2. AFFECTED PRODUCE / FISH ITEM', MARGIN, y, 'F2', 9, DARK_GREEN);
  y += 10;
  drawValueBox('ITEM / VARIETY / GRADE', input.affectedItemTitle, MARGIN, y, CONTENT_WIDTH * 0.56);
  drawValueBox('ORDERED QTY', input.orderedQtyLabel, MARGIN + CONTENT_WIDTH * 0.56 + 10, y, CONTENT_WIDTH * 0.2);
  drawValueBox('REJECTED / RETURN QTY', input.affectedQtyLabel, MARGIN + CONTENT_WIDTH * 0.76 + 20, y, CONTENT_WIDTH * 0.24 - 20);

  // Section 3: Reason Checkboxes
  y += 42;
  pdf.text('3. PRIMARY REASON FOR RETURN OR REJECTION (TICK ONE)', MARGIN, y, 'F2', 9, DARK_GREEN);
  y += 12;
  const rColW = CONTENT_WIDTH / 3;
  input.reasonOptions.forEach((opt, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const rx = MARGIN + col * rColW;
    const ry = y + row * 18;
    const checked = !isBlank && input.selectedReasonId === opt.id;
    pdf.checkbox(rx, ry, 10, checked, AMBER_DARK);
    pdf.text(opt.shortLabel, rx + 15, ry + 8.5, checked ? 'F2' : 'F1', 8.5, DARK_GREEN);
  });
  y += Math.ceil(input.reasonOptions.length / 3) * 18 + 10;

  // Section 4: Inspection Checklist
  pdf.text('4. CONDITION & ANTI-MANIPULATION CHECKLIST (TICK ALL OBSERVED)', MARGIN, y, 'F2', 9, DARK_GREEN);
  y += 12;
  const cColW = CONTENT_WIDTH / 2;
  input.checklist.forEach((chk, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cx = MARGIN + col * cColW;
    const cy = y + row * 17;
    pdf.checkbox(cx, cy, 9.5, !isBlank && chk.checked, BRAND_GREEN);
    pdf.text(chk.label, cx + 14, cy + 8, !isBlank && chk.checked ? 'F2' : 'F1', 8.2, SUBTLE);
  });
  y += Math.ceil(input.checklist.length / 2) * 17 + 10;

  // Section 5: Requested Remedy
  pdf.text('5. REQUESTED REMEDY (TICK ONE)', MARGIN, y, 'F2', 9, DARK_GREEN);
  y += 12;
  input.resolutionOptions.forEach((opt, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const rx = MARGIN + col * cColW;
    const ry = y + row * 17;
    const checked = !isBlank && input.selectedResolutionId === opt.id;
    pdf.checkbox(rx, ry, 10, checked, BRAND_GREEN);
    pdf.text(opt.label, rx + 15, ry + 8.5, checked ? 'F2' : 'F1', 8.5, DARK_GREEN);
  });
  y += Math.ceil(input.resolutionOptions.length / 2) * 17 + 10;

  // Section 6: Description & Evidence
  pdf.text('6. DESCRIPTION OF ISSUE & EVIDENCE NOTES', MARGIN, y, 'F2', 9, DARK_GREEN);
  y += 10;
  const descHeight = 64;
  pdf.text('WHAT HAPPENED? (VARIETY, CONDITION, SMELL, TEMPERATURE, SHORTAGE, OR TAMPERING)', MARGIN, y, 'F2', 7.2, MUTED);
  pdf.strokeRect(MARGIN, y + 4, CONTENT_WIDTH, descHeight, BORDER, 0.85, WHITE);
  if (isBlank || !input.description) {
    pdf.line(MARGIN + 8, y + 24, MARGIN + CONTENT_WIDTH - 8, y + 24, ROW_DIVIDER, 0.75);
    pdf.line(MARGIN + 8, y + 42, MARGIN + CONTENT_WIDTH - 8, y + 42, ROW_DIVIDER, 0.75);
    pdf.line(MARGIN + 8, y + 60, MARGIN + CONTENT_WIDTH - 8, y + 60, ROW_DIVIDER, 0.75);
  } else {
    const descLines = wrapText(input.description, CONTENT_WIDTH - 16, 'F1', 8.8).slice(0, 4);
    descLines.forEach((line, idx) => {
      pdf.text(line, MARGIN + 8, y + 18 + idx * 13, 'F1', 8.8, DARK_GREEN);
    });
  }

  y += descHeight + 14;
  const evHeight = 36;
  pdf.text('EVIDENCE NOTES (SCALE READING, BROKEN SEAL NO., PHOTO COUNT, WITNESS / HUB OFFICER)', MARGIN, y, 'F2', 7.2, MUTED);
  pdf.strokeRect(MARGIN, y + 4, CONTENT_WIDTH, evHeight, BORDER, 0.85, WHITE);
  if (isBlank || !input.evidenceNote) {
    pdf.line(MARGIN + 8, y + 24, MARGIN + CONTENT_WIDTH - 8, y + 24, ROW_DIVIDER, 0.75);
  } else {
    const evLines = wrapText(input.evidenceNote, CONTENT_WIDTH - 16, 'F3', 8.2).slice(0, 2);
    evLines.forEach((line, idx) => {
      pdf.text(line, MARGIN + 8, y + 18 + idx * 12, 'F3', 8.2, BODY);
    });
  }

  // Section 7: Seller Response & Resolution
  y += evHeight + 18;
  if (y + 130 > PAGE_HEIGHT - 24) {
    pdf.addPage();
    y = 48;
  }
  pdf.text('7. SELLER RESPONSE & SIGN-OFF', MARGIN, y, 'F2', 9, DARK_GREEN);
  y += 10;
  pdf.strokeRect(MARGIN, y, CONTENT_WIDTH, 40, BORDER, 0.85, SURFACE);
  if (!isBlank && input.sellerResponse) {
    const respLines = wrapText(
      `${input.claimStatusLabel ? `[${input.claimStatusLabel}] ` : ''}${input.sellerResponse}`,
      CONTENT_WIDTH - 16,
      'F1',
      8.5
    ).slice(0, 2);
    respLines.forEach((line, idx) => {
      pdf.text(line, MARGIN + 8, y + 16 + idx * 12, 'F1', 8.5, DARK_GREEN);
    });
  } else {
    pdf.text('Seller Decision:  [  ] Accepted   [  ] Counter-Offer   [  ] Replacement Dispatched   [  ] Escalated', MARGIN + 10, y + 15, 'F1', 8, SUBTLE);
    pdf.text('Response Note: ____________________________________________________________________', MARGIN + 10, y + 31, 'F1', 8, SUBTLE);
  }

  y += 50;
  const sigW = (CONTENT_WIDTH - 24) / 3;
  const sigDefs = [
    { label: 'BUYER SIGNATURE', val: isBlank ? '' : input.buyerSignatureName || input.buyerName || '', date: isBlank ? '' : input.buyerSignedDate || '' },
    { label: 'SELLER / HUB OFFICER', val: '', date: '' },
    { label: 'RIDER WITNESS & PLATE', val: isBlank ? '' : input.riderInfo || '', date: '' },
  ];
  sigDefs.forEach((s, idx) => {
    const sx = MARGIN + idx * (sigW + 12);
    pdf.strokeRect(sx, y, sigW, 50, BORDER, 0.8, WHITE);
    if (s.val) {
      const nameLine = wrapText(s.val, sigW - 12, 'F2', 8.2)[0] || '';
      pdf.text(nameLine, sx + 6, y + 20, 'F2', 8.2, DARK_GREEN);
    }
    pdf.line(sx + 6, y + 28, sx + sigW - 6, y + 28, MUTED, 0.7);
    pdf.text(s.label, sx + 6, y + 37, 'F2', 6.8, MUTED);
    pdf.text(s.date ? `Date: ${s.date}` : 'Date: ____/____/20____', sx + 6, y + 46, 'F1', 6.8, SUBTLE);
  });

  if (input.supportPhone) {
    pdf.text(
      `HarvestLine Return & Dispute Desk: ${input.supportPhone} | Keep one copy with buyer and one copy with rider/hub.`,
      MARGIN,
      y + 64,
      'F1',
      7.4,
      MUTED
    );
  }

  return pdf.toPdfBytes();
}

export function buildReturnFormPdfBlob(input: ReturnFormPdfInput): Blob {
  const bytes = buildReturnFormPdfBytes(input);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: 'application/pdf' });
}

export interface PolicyPdfInput {
  title: string;
  subtitle: string;
  metaLine: string;
  highlights: string[];
  sections: { number: string | number; title: string; paragraphs: string[]; bullets?: string[] }[];
  footerNote?: string;
}

export function buildPolicyPdfBytes(input: PolicyPdfInput): Uint8Array {
  const pdf = new PdfCanvas();
  let y = 46;

  pdf.fillRect(MARGIN, y - 12, CONTENT_WIDTH, 56, DARK_GREEN);
  pdf.text(input.title, MARGIN + 16, y + 10, 'F2', 14.5, WHITE);
  pdf.text(input.subtitle, MARGIN + 16, y + 27, 'F1', 9, WHITE);

  y += 58;
  pdf.text(input.metaLine, MARGIN, y, 'F1', 8.5, MUTED);
  y += 14;

  if (input.highlights.length > 0) {
    const bulletLines = input.highlights.flatMap((h) => wrapText(`- ${h}`, CONTENT_WIDTH - 24, 'F1', 8.5));
    const boxH = 22 + bulletLines.length * 11.5;
    pdf.roundedRect(MARGIN, y, CONTENT_WIDTH, boxH, 6, MINT_BG, MINT_BORDER, 0.9);
    pdf.text('PLAIN-LANGUAGE SUMMARY', MARGIN + 12, y + 14, 'F2', 8, DEEP_GREEN);
    bulletLines.forEach((line, idx) => {
      pdf.text(line, MARGIN + 12, y + 27 + idx * 11.5, 'F1', 8.5, DARK_GREEN);
    });
    y += boxH + 18;
  }

  for (const sec of input.sections) {
    if (y > PAGE_HEIGHT - 80) {
      pdf.addPage();
      y = 48;
    }
    pdf.text(`${sec.number}. ${sec.title}`, MARGIN, y, 'F2', 10, DARK_GREEN);
    y += 13;
    for (const para of sec.paragraphs) {
      const lines = wrapText(para, CONTENT_WIDTH, 'F1', 8.8);
      for (const line of lines) {
        if (y > PAGE_HEIGHT - 46) {
          pdf.addPage();
          y = 48;
        }
        pdf.text(line, MARGIN, y, 'F1', 8.8, BODY);
        y += 11.5;
      }
      y += 4;
    }
    if (sec.bullets) {
      for (const bullet of sec.bullets) {
        const lines = wrapText(`- ${bullet}`, CONTENT_WIDTH - 12, 'F1', 8.5);
        for (const line of lines) {
          if (y > PAGE_HEIGHT - 46) {
            pdf.addPage();
            y = 48;
          }
          pdf.text(line, MARGIN + 10, y, 'F1', 8.5, SUBTLE);
          y += 11;
        }
      }
      y += 6;
    }
    y += 6;
  }

  if (input.footerNote) {
    if (y > PAGE_HEIGHT - 50) {
      pdf.addPage();
      y = 48;
    }
    const noteLines = wrapText(input.footerNote, CONTENT_WIDTH, 'F1', 8);
    pdf.line(MARGIN, y, PAGE_WIDTH - MARGIN, y, BORDER, 0.8);
    y += 12;
    noteLines.forEach((line) => {
      pdf.text(line, MARGIN, y, 'F1', 8, MUTED);
      y += 10.5;
    });
  }

  return pdf.toPdfBytes();
}

export function buildPolicyPdfBlob(input: PolicyPdfInput): Blob {
  const bytes = buildPolicyPdfBytes(input);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: 'application/pdf' });
}

export interface SaccoStatementLineItem {
  date: string;
  typeLabel: string;
  category: string;
  description: string;
  weightLabel: string;
  amountLabel: string;
  isOutflow: boolean;
}

export interface SaccoStatementPdfInput {
  statementRef: string;
  monthLabel: string;
  farmerName: string;
  farmOrCoopName: string;
  district: string;
  currencyLabel: string;
  generatedAtLabel: string;
  totalPayoutsLabel: string;
  totalOtherIncomeLabel: string;
  totalInputCostsLabel: string;
  netMarginLabel: string;
  totalHarvestKgLabel: string;
  deliveredOrdersCount: number;
  lines: SaccoStatementLineItem[];
  footerNote?: string;
}

export function buildSaccoStatementPdfBytes(input: SaccoStatementPdfInput): Uint8Array {
  const pdf = new PdfCanvas();
  let y = 44;

  // Header band
  pdf.fillRect(MARGIN, y - 10, CONTENT_WIDTH, 60, DARK_GREEN);
  pdf.text('HARVESTLINE · FARM LEDGER & CO-OP / SACCO STATEMENT', MARGIN + 16, y + 8, 'F2', 8, MINT_BG);
  pdf.text(`${input.farmOrCoopName}`, MARGIN + 16, y + 25, 'F2', 14.5, WHITE);
  pdf.text(`Period: ${input.monthLabel}   |   Ref: ${input.statementRef}`, MARGIN + 16, y + 40, 'F1', 8.5, WHITE);

  y += 62;
  pdf.text(
    `Farmer / Member: ${input.farmerName}   |   District: ${input.district}   |   Currency: ${input.currencyLabel}`,
    MARGIN,
    y,
    'F1',
    8.5,
    BODY
  );
  y += 12;
  pdf.text(
    `Generated: ${input.generatedAtLabel}   |   Verified HarvestLine Orders Completed: ${input.deliveredOrdersCount}`,
    MARGIN,
    y,
    'F1',
    8,
    MUTED
  );
  y += 14;

  // 4 KPI summary boxes
  const boxGap = 8;
  const boxW = (CONTENT_WIDTH - boxGap * 3) / 4;
  const kpis = [
    { label: 'HARVESTLINE PAYOUTS', value: input.totalPayoutsLabel, bg: MINT_BG, border: MINT_BORDER, valColor: DEEP_GREEN },
    { label: 'INPUT COSTS', value: input.totalInputCostsLabel, bg: AMBER_BG, border: AMBER_BORDER, valColor: AMBER_DARK },
    { label: 'NET FARM MARGIN', value: input.netMarginLabel, bg: SURFACE, border: BORDER, valColor: DARK_GREEN },
    { label: 'HARVEST WEIGHT', value: input.totalHarvestKgLabel, bg: SURFACE, border: BORDER, valColor: DARK_GREEN },
  ];
  kpis.forEach((k, idx) => {
    const bx = MARGIN + idx * (boxW + boxGap);
    pdf.roundedRect(bx, y, boxW, 44, 5, k.bg, k.border, 0.85);
    pdf.text(k.label, bx + 8, y + 14, 'F2', 6.5, MUTED);
    const valText = wrapText(k.value, boxW - 14, 'F2', 10.2)[0] || k.value;
    pdf.text(valText, bx + 8, y + 32, 'F2', 10.2, k.valColor);
  });
  y += 56;

  if (input.totalOtherIncomeLabel) {
    pdf.text(`Additional Local / Off-Platform Farm Income Included: ${input.totalOtherIncomeLabel}`, MARGIN, y, 'F1', 8, MUTED);
    y += 14;
  }

  // Ledger table header
  const drawTableHeader = () => {
    pdf.fillRect(MARGIN, y, CONTENT_WIDTH, 20, DARK_GREEN);
    pdf.text('DATE', MARGIN + 6, y + 13, 'F2', 7.2, WHITE);
    pdf.text('TYPE / CATEGORY', MARGIN + 66, y + 13, 'F2', 7.2, WHITE);
    pdf.text('DESCRIPTION', MARGIN + 168, y + 13, 'F2', 7.2, WHITE);
    pdf.text('WEIGHT', MARGIN + 372, y + 13, 'F2', 7.2, WHITE);
    pdf.text('AMOUNT', MARGIN + 440, y + 13, 'F2', 7.2, WHITE);
    y += 20;
  };

  drawTableHeader();

  if (input.lines.length === 0) {
    pdf.strokeRect(MARGIN, y, CONTENT_WIDTH, 28, BORDER, 0.6, SURFACE);
    pdf.text('No farm ledger records or completed payouts recorded for this month.', MARGIN + 10, y + 17, 'F1', 8.5, MUTED);
    y += 34;
  } else {
    input.lines.forEach((lineItem, index) => {
      const descLines = wrapText(lineItem.description, 196, 'F1', 7.8).slice(0, 2);
      const rowH = Math.max(22, 10 + descLines.length * 10);
      if (y + rowH > PAGE_HEIGHT - 86) {
        pdf.addPage();
        y = 44;
        drawTableHeader();
      }
      if (index % 2 === 1) {
        pdf.fillRect(MARGIN, y, CONTENT_WIDTH, rowH, SURFACE);
      }
      pdf.line(MARGIN, y + rowH, PAGE_WIDTH - MARGIN, y + rowH, ROW_DIVIDER, 0.6);
      pdf.text(pdfSafeText(lineItem.date), MARGIN + 6, y + 13, 'F1', 7.5, BODY);
      const catText = wrapText(`${lineItem.typeLabel} - ${lineItem.category}`, 96, 'F1', 7.2)[0] || lineItem.category;
      pdf.text(catText, MARGIN + 66, y + 13, 'F1', 7.2, SUBTLE);
      descLines.forEach((dl, di) => {
        pdf.text(dl, MARGIN + 168, y + 12 + di * 9.5, 'F1', 7.8, DARK_GREEN);
      });
      pdf.text(pdfSafeText(lineItem.weightLabel), MARGIN + 372, y + 13, 'F1', 7.5, BODY);
      pdf.text(
        pdfSafeText(lineItem.amountLabel),
        MARGIN + 440,
        y + 13,
        'F2',
        7.8,
        lineItem.isOutflow ? AMBER_DARK : DEEP_GREEN
      );
      y += rowH;
    });
  }

  y += 20;
  if (y > PAGE_HEIGHT - 110) {
    pdf.addPage();
    y = 48;
  }

  // Signature & Co-op Verification Block
  const sigW = (CONTENT_WIDTH - 24) / 3;
  const sigTitles = [
    { title: 'FARMER / ACCOUNT HOLDER', sub: input.farmerName },
    { title: 'CO-OP / SACCO SECRETARY', sub: 'Name, Stamp & Signature' },
    { title: 'CREDIT OFFICER VERIFICATION', sub: 'Date Reviewed' },
  ];
  sigTitles.forEach((s, idx) => {
    const sx = MARGIN + idx * (sigW + 12);
    pdf.strokeRect(sx, y, sigW, 56, BORDER, 0.8, WHITE);
    pdf.line(sx + 8, y + 32, sx + sigW - 8, y + 32, MUTED, 0.7);
    pdf.text(s.title, sx + 8, y + 42, 'F2', 6.8, MUTED);
    pdf.text(wrapText(s.sub, sigW - 16, 'F1', 6.8)[0] || s.sub, sx + 8, y + 51, 'F1', 6.8, SUBTLE);
  });

  y += 72;
  const note =
    input.footerNote ||
    'HarvestLine payouts are reconciled against completed delivered order records. Manual input costs, harvest weights, and local sales are self-declared by the farmer for credit readiness and cooperative reporting.';
  const noteLines = wrapText(note, CONTENT_WIDTH, 'F1', 7.6);
  noteLines.forEach((line) => {
    pdf.text(line, MARGIN, y, 'F1', 7.6, MUTED);
    y += 10;
  });

  return pdf.toPdfBytes();
}

export function buildSaccoStatementPdfBlob(input: SaccoStatementPdfInput): Blob {
  const bytes = buildSaccoStatementPdfBytes(input);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: 'application/pdf' });
}


const PDFDocument = require('pdfkit');

function formatEuro(cents) {
  return new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(Number(cents || 0) / 100);
}

function formatDate(value) {
  return new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC' }).format(new Date(value));
}

function monthPeriod(month) {
  const match = typeof month === 'string' ? month.match(/^(\d{4})-(0[1-9]|1[0-2])$/) : null;
  if (!match) throw Object.assign(new Error('Ungültiger Abrechnungsmonat.'), { statusCode: 400 });

  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  return {
    start: new Date(Date.UTC(year, monthNumber - 1, 1)),
    end: new Date(Date.UTC(year, monthNumber, 0)),
  };
}

function reserveMonthlyInvoice({ firestore, shopSlug, month, snapshot }) {
  const statementRef = firestore.collection('shops').doc(shopSlug).collection('abrechnungen').doc(month);
  const counterRef = firestore.collection('system').doc('monthlyInvoiceCounter');

  return firestore.runTransaction(async (transaction) => {
    const [statementSnapshot, counterSnapshot] = await Promise.all([
      transaction.get(statementRef),
      transaction.get(counterRef),
    ]);
    if (statementSnapshot.exists) return statementSnapshot.data();

    const nextNumber = Number(counterSnapshot.data()?.nextNumber || 1);
    const record = {
      ...snapshot,
      month,
      invoiceNumber: `RE-${month}-${String(nextNumber).padStart(4, '0')}`,
      issuedAt: new Date().toISOString(),
    };
    transaction.create(statementRef, record);
    transaction.set(counterRef, { nextNumber: nextNumber + 1 }, { merge: true });
    return record;
  });
}

function generateMonthlySettlementPdf(statement) {
  const { start, end } = monthPeriod(statement.month);
  const doc = new PDFDocument({ size: 'A4', margin: 48, compress: true });
  const chunks = [];
  const completed = new Promise((resolve, reject) => {
    doc.on('data', chunk => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  const width = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const left = doc.page.margins.left;
  const right = left + width;
  const colors = { ink: '#172033', muted: '#596579', line: '#d8dee8', soft: '#f3f6fa', accent: '#1d5f91', white: '#ffffff' };
  const money = value => formatEuro(value);
  const drawTableRow = (y, label, value, options = {}) => {
    const fontSize = options.fontSize || 10;
    const bold = options.bold === true;
    const font = bold ? 'Helvetica-Bold' : 'Helvetica';
    const innerLeft = left + 12;
    const leftWidth = width * 0.69 - 18;
    const valueWidth = width - leftWidth - 36;
    doc.font(font).fontSize(fontSize);
    const labelHeight = doc.heightOfString(label, { width: leftWidth });
    const valueHeight = doc.heightOfString(value, { width: valueWidth, align: 'right' });
    const rowHeight = Math.max(options.minHeight || 28, Math.max(labelHeight, valueHeight) + 14);

    if (options.fill) doc.rect(left, y, width, rowHeight).fill(options.fill);
    doc.font(font).fontSize(fontSize).fillColor(options.color || colors.ink)
      .text(label, innerLeft, y + 7, { width: leftWidth });
    doc.font(font).fontSize(fontSize).fillColor(options.color || colors.ink)
      .text(value, right - 12 - valueWidth, y + 7, { width: valueWidth, align: 'right' });
    if (options.rule !== false) {
      doc.moveTo(left, y + rowHeight).lineTo(right, y + rowHeight).strokeColor(colors.line).lineWidth(0.45).stroke();
    }
    return y + rowHeight;
  };
  const drawSectionTitle = (y, title, subtitle) => {
    doc.font('Helvetica-Bold').fontSize(10).fillColor(colors.accent).text(title.toUpperCase(), left, y, { width });
    let nextY = y + 17;
    if (subtitle) {
      doc.font('Helvetica').fontSize(8.5).fillColor(colors.muted).text(subtitle, left, nextY, { width });
      nextY += doc.heightOfString(subtitle, { width, font: 'Helvetica', fontSize: 8.5 }) + 5;
    }
    return nextY + 4;
  };

  const headerRightX = left + width * 0.62;
  const headerRightWidth = width * 0.38;
  doc.font('Helvetica-Bold').fontSize(13).fillColor(colors.ink)
    .text('GutscheinFabrik GbR', left, 48, { width: width * 0.59 });
  doc.font('Helvetica').fontSize(8.5).fillColor(colors.muted)
    .text('Stünzbach 4a · 84172 Buch am Erlbach', left, 68, { width: width * 0.59 })
    .text('Geschäftliche Steuernummer: 244 / 152 / 50130', left, 81, { width: width * 0.59 });

  doc.roundedRect(headerRightX, 44, headerRightWidth, 62, 5).fill(colors.soft);
  doc.font('Helvetica-Bold').fontSize(8).fillColor(colors.muted)
    .text(statement.preliminary ? 'STATUS' : 'RECHNUNGS-NR.', headerRightX + 11, 53, { width: headerRightWidth - 22 });
  doc.font('Helvetica-Bold').fontSize(11).fillColor(colors.ink)
    .text(statement.preliminary ? 'VORLÄUFIG' : statement.invoiceNumber, headerRightX + 11, 65, { width: headerRightWidth - 22 });
  doc.font('Helvetica').fontSize(8.5).fillColor(colors.muted)
    .text(`${statement.preliminary ? 'Stand' : 'Ausgestellt'} am ${formatDate(statement.issuedAt)}`, headerRightX + 11, 84, { width: headerRightWidth - 22 });

  doc.font('Helvetica-Bold').fontSize(19).fillColor(colors.ink)
    .text(statement.preliminary ? 'Vorläufige Abrechnung' : 'Abrechnung & Rechnung', left, 126, { width });

  const metadataY = 158;
  const metadataGap = 12;
  const metadataLeftWidth = width * 0.59;
  const metadataRightX = left + metadataLeftWidth + metadataGap;
  const metadataRightWidth = width - metadataLeftWidth - metadataGap;
  const metadataHeight = 82;
  doc.roundedRect(left, metadataY, metadataLeftWidth, metadataHeight, 5).fill(colors.soft);
  doc.roundedRect(metadataRightX, metadataY, metadataRightWidth, metadataHeight, 5).fill(colors.soft);

  doc.font('Helvetica-Bold').fontSize(8).fillColor(colors.muted)
    .text('EMPFÄNGER', left + 12, metadataY + 10, { width: metadataLeftWidth - 24 });
  let merchantY = metadataY + 24;
  doc.font('Helvetica-Bold').fontSize(10).fillColor(colors.ink)
    .text(statement.merchantName || '[Händlername ergänzen]', left + 12, merchantY, { width: metadataLeftWidth - 24 });
  merchantY += doc.heightOfString(statement.merchantName || '[Händlername ergänzen]', { width: metadataLeftWidth - 24, font: 'Helvetica-Bold', fontSize: 10 }) + 2;
  const merchantAddress = statement.merchantAddress?.length ? statement.merchantAddress : ['[Händleranschrift im Stripe-Konto ergänzen]'];
  doc.font('Helvetica').fontSize(8.5).fillColor(colors.muted)
    .text(merchantAddress.join('\n'), left + 12, merchantY, { width: metadataLeftWidth - 24, height: metadataY + metadataHeight - merchantY - 6 });

  doc.font('Helvetica-Bold').fontSize(8).fillColor(colors.muted)
    .text('ABRECHNUNGSZEITRAUM', metadataRightX + 12, metadataY + 10, { width: metadataRightWidth - 24 });
  doc.font('Helvetica-Bold').fontSize(10).fillColor(colors.ink)
    .text(`${formatDate(start)} – ${formatDate(end)}`, metadataRightX + 12, metadataY + 30, { width: metadataRightWidth - 24 });

  let y = metadataY + metadataHeight + 16;
  doc.roundedRect(left, y, width, 43, 5).fill('#eaf2f8');
  doc.font('Helvetica-Bold').fontSize(10).fillColor(colors.ink)
    .text('Gutscheinumsatz im Zeitraum', left + 12, y + 14, { width: width * 0.65 });
  doc.font('Helvetica-Bold').fontSize(13).fillColor(colors.accent)
    .text(money(statement.grossSalesCents), right - 126, y + 12, { width: 114, align: 'right' });
  y += 58;

  y = drawSectionTitle(y, statement.preliminary ? '1. Provision: Gutscheinery Software- & Vermittlungsprovision' : '1. Rechnung: Gutscheinery Software- & Vermittlungsprovision');
  y = drawTableRow(y, 'Plattformprovision Gutscheinery', money(statement.commissionGrossCents), { fill: colors.white });
  if (statement.commissionRefundedCents > 0) {
    y = drawTableRow(y, 'Erstattete Provision', `− ${money(statement.commissionRefundedCents)}`, { color: colors.muted, fill: colors.soft });
  }
  y = drawTableRow(y, statement.preliminary ? 'Provisionsbetrag Gutscheinery (vorläufig)' : 'Rechnungsbetrag Gutscheinery', money(statement.commissionNetCents), { bold: true, fill: '#eaf2f8', minHeight: 32 });
  y += 3;
  doc.font('Helvetica').fontSize(8.5).fillColor(colors.muted)
    .text('Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.', left, y, { width });
  y += 20;

  y = drawSectionTitle(y, '2. Information: Zahlungsabwicklungsgebühren (Stripe)');
  if (typeof statement.radarFeesCents === 'number') {
    y = drawTableRow(y, 'Transaktionsgebühren Stripe', money(statement.stripeFeesCents - statement.radarFeesCents), { fill: colors.white });
    y = drawTableRow(y, 'Stripe Radar (Betrugsschutz)', money(statement.radarFeesCents), { fill: colors.soft });
  } else {
    y = drawTableRow(y, 'Transaktionsgebühren Stripe', money(statement.stripeFeesCents), { fill: colors.white });
  }
  y += 3;
  const stripeNote = 'Die offizielle Tax Invoice zu den Stripe-Gebühren finden Sie in Ihrem Stripe-Dashboard.';
  doc.font('Helvetica').fontSize(8.5).fillColor(colors.muted).text(stripeNote, left, y, { width });
  y += doc.heightOfString(stripeNote, { width, font: 'Helvetica', fontSize: 8.5 }) + 13;

  y = drawSectionTitle(y, 'Gesamtabrechnung der einbehaltenen Beträge');
  y = drawTableRow(y, 'Gutscheinery-Provision (netto)', money(statement.commissionNetCents), { fill: colors.white });
  y = drawTableRow(y, 'Stripe-Gebühren', money(statement.stripeFeesCents), { fill: colors.soft });
  const retainedCents = statement.commissionNetCents + statement.stripeFeesCents;
  const retainedRate = statement.grossSalesCents > 0
    ? ` (${new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 2 }).format(retainedCents / statement.grossSalesCents * 100)} %)`
    : '';
  y = drawTableRow(y, `Gesamt einbehaltene Gebühren${retainedRate}`, money(retainedCents), { bold: true, fill: '#eaf2f8', minHeight: 32 });
  y = drawTableRow(y, 'Rechnerischer Rest nach Gebühren', money(statement.grossSalesCents - retainedCents), { bold: true, fill: colors.soft, minHeight: 32, rule: false });

  y += 16;
  const closingNote = 'Provision und Stripe-Gebühren wurden mit den Gutscheinverkäufen im Abrechnungszeitraum verrechnet. Eine separate Überweisung ist nicht erforderlich.';
  doc.font('Helvetica').fontSize(8.5).fillColor(colors.muted).text(closingNote, left, y, { width });
  if (statement.preliminary) {
    y += doc.heightOfString(closingNote, { width, font: 'Helvetica', fontSize: 8.5 }) + 8;
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(colors.muted)
      .text('Vorläufige Übersicht: Der Abrechnungszeitraum ist noch nicht abgeschlossen. Die finale Monatsabrechnung mit Rechnungsnummer wird nach Monatsende erstellt.', left, y, { width });
  }

  doc.end();
  return completed;
}

module.exports = { generateMonthlySettlementPdf, monthPeriod, reserveMonthlyInvoice };
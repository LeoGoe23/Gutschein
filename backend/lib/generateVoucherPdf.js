const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const { PDFDocument: EditablePdf, rgb } = require('pdf-lib');
const { fetchFirebaseImageAsDataUrl } = require('./firebaseImageProxy');
const fontkit = require('@pdf-lib/fontkit');
const fs = require('node:fs');
const path = require('node:path');

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;

function designFont(config, fallback, bold = false) {
  const family = config.fontFamily ?? fallback;
  if (!['Helvetica', 'Times', 'Courier', 'Clear Sans'].includes(family)) {
    throw Object.assign(new Error('Die gewählte Gutschein-Schriftart wird nicht unterstützt.'), { statusCode: 422 });
  }
  if (family === 'Clear Sans') return path.join(__dirname, '../assets/fonts/clear-sans', `ClearSans-${bold ? 'Bold' : 'Regular'}.ttf`);
  return family === 'Times' ? (bold ? 'Times-Bold' : 'Times-Roman') : `${family}${bold ? '-Bold' : ''}`;
}

function prepareDesignFonts(config, strict) {
  const prepared = { ...config };
  for (const [field, fallback, bold] of [
    ['betrag', 'Helvetica', true],
    ['code', 'Courier', true],
    ['ausgestelltAm', 'Helvetica', false],
  ]) {
    if (!config[field]) continue;
    try {
      const font = designFont(config[field], fallback, bold);
      if (font.endsWith('.ttf')) fontkit.create(fs.readFileSync(font));
    } catch (error) {
      if (strict) {
        throw Object.assign(new Error(`Die Gutschein-Schrift für ${field} konnte nicht verwendet werden: ${error.message}`), { statusCode: 422 });
      }
      console.warn(`Gutschein-Schrift für ${field} konnte nicht verwendet werden; ${fallback} wird genutzt:`, error.message);
      prepared[field] = { ...config[field], fontFamily: fallback };
    }
  }
  return prepared;
}

async function readImageBuffer(imageUrl) {
  if (typeof imageUrl !== 'string' || !imageUrl) return null;
  try {
    const result = await fetchFirebaseImageAsDataUrl(imageUrl);
    return Buffer.from(result.base64.split(',')[1], 'base64');
  } catch (error) {
    console.warn('Gutscheinbild konnte nicht geladen werden:', error.message);
    return null;
  }
}

function safeColor(value, fallback = '#111827') {
  return typeof value === 'string' && /^#[0-9a-f]{3,8}$/i.test(value) ? value : fallback;
}

function formatIssuedDate(issuedAt) {
  return new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'Europe/Berlin',
    year: 'numeric',
  }).format(issuedAt);
}

async function regeneratePdfTemplate(template, designConfig, purchase, voucherCode, issuedAt, strict) {
  const document = await EditablePdf.load(template);
  document.registerFontkit(fontkit);
  if (document.getPageCount() !== 1) throw new Error('Das Gutschein-Design muss genau eine Seite enthalten.');
  const page = document.getPage(0);
  const { width, height } = page.getSize();
  if (page.getRotation().angle !== 0) throw new Error('Gedrehte PDF-Vorlagen werden nicht unterstützt.');
  const embedDesignFont = async (config, fallback, bold = false) => {
    try {
      const font = designFont(config, fallback, bold);
      return await (font.endsWith('.ttf')
        ? document.embedFont(fs.readFileSync(font), { subset: true })
        : document.embedFont(font));
    } catch (error) {
      if (strict) throw error;
      console.warn(`Gutschein-Schrift konnte nicht eingebettet werden; ${fallback} wird genutzt:`, error.message);
      return document.embedFont(designFont({}, fallback, bold));
    }
  };
  const amountFont = await embedDesignFont(designConfig.betrag || {}, 'Helvetica', true);
  const codeFont = await embedDesignFont(designConfig.code || {}, 'Courier', true);
  const dateFont = await embedDesignFont(designConfig.ausgestelltAm || {}, 'Helvetica');
  const drawCentered = (text, config, font, defaultY, defaultSize, maxSize) => {
    const textSize = Math.min(maxSize, Math.max(10, Number(config.size) || defaultSize));
    const anchorX = Number.isFinite(Number(config.x)) ? Number(config.x) : PAGE_WIDTH / 2;
    const anchorY = Number.isFinite(Number(config.y)) ? Number(config.y) : defaultY;
    const colorString = safeColor(config.color).replace('#', '').slice(0, 6);
    const fullColor = colorString.length === 3 ? colorString.split('').map(part => part + part).join('') : colorString;
    const red = parseInt(fullColor.slice(0, 2), 16) / 255;
    const green = parseInt(fullColor.slice(2, 4), 16) / 255;
    const blue = parseInt(fullColor.slice(4, 6), 16) / 255;
    const scaledSize = textSize * width / PAGE_WIDTH;
    const textWidth = font.widthOfTextAtSize(text, scaledSize);
    const x = anchorX * width / PAGE_WIDTH - textWidth / 2;
    const y = height - (anchorY + textSize) * height / PAGE_HEIGHT;
    if (x < 0 || x + textWidth > width || y < 0 || y + scaledSize > height) {
      throw new Error('Gutscheintext passt nicht auf die Vorlage.');
    }
    page.drawText(text, { x, y, size: scaledSize, font, color: rgb(red, green, blue) });
  };
  const amountLabel = purchase.voucherKind === 'service'
    ? purchase.voucherTitle
    : `€ ${Number(purchase.amountInCents / 100).toFixed(2).replace('.', ',')}`;
  drawCentered(amountLabel, designConfig.betrag || {}, amountFont, 390, 28, 72);
  drawCentered(voucherCode, designConfig.code || {}, codeFont, 700, 18, 48);
  if (designConfig.ausgestelltAm) {
    drawCentered(
      `Ausgestellt am: ${formatIssuedDate(issuedAt)}`,
      designConfig.ausgestelltAm,
      dateFont,
      740,
      12,
      48,
    );
  }

  const qrConfig = designConfig.qr;
  if (qrConfig && Number.isFinite(Number(qrConfig.x)) && Number.isFinite(Number(qrConfig.y)) && Number(qrConfig.size) > 0) {
    const qrSize = Math.min(240, Math.max(48, Number(qrConfig.size)));
    const qrX = Math.max(0, Math.min(Number(qrConfig.x), PAGE_WIDTH - qrSize));
    const qrY = Math.max(0, Math.min(Number(qrConfig.y), PAGE_HEIGHT - qrSize));
    try {
      const qrImage = await document.embedPng(await QRCode.toBuffer(voucherCode, { type: 'png', errorCorrectionLevel: 'M', margin: 1, width: 512 }));
      page.drawImage(qrImage, { x: qrX * width / PAGE_WIDTH, y: height - (qrY + qrSize) * height / PAGE_HEIGHT, width: qrSize * width / PAGE_WIDTH, height: qrSize * height / PAGE_HEIGHT });
    } catch (error) {
      console.warn('Gutschein-QR konnte nicht erstellt werden; Gutschein wird ohne QR-Code erstellt:', error.message);
    }
  }
  return Buffer.from(await document.save());
}

async function generateVoucherPdf({ shopData, purchase, voucherCode, issuedAt = new Date(), isDemo = false, requireDesign = false }) {
  const checkout = shopData.Checkout || {};
  const companyData = shopData.Unternehmensdaten || {};
  const companyName = String(checkout.Unternehmensname || companyData.Unternehmensname || 'Gutscheinery');
  const website = String(companyData.Website || '');
  const designUrl = typeof checkout.GutscheinDesignURL === 'string' ? checkout.GutscheinDesignURL : '';
  const designConfig = designUrl && !isDemo
    ? prepareDesignFonts(checkout.DesignConfig || {}, requireDesign)
    : checkout.DesignConfig || {};
  let background = null;
  let design;
  if (designUrl && !isDemo) {
    try {
      design = await fetchFirebaseImageAsDataUrl(designUrl, { allowPdf: true });
    } catch (error) {
      if (requireDesign) {
        throw Object.assign(new Error(`Das hinterlegte Gutschein-Design konnte nicht verwendet werden: ${error.message}`), { statusCode: 422 });
      }
      console.warn('Gutscheinbild konnte nicht geladen werden:', error.message);
    }
    if (design?.mimeType === 'application/pdf') {
      try {
        return await regeneratePdfTemplate(Buffer.from(design.base64.split(',')[1], 'base64'), designConfig, purchase, voucherCode, issuedAt, requireDesign);
      } catch (error) {
        if (requireDesign) {
          throw Object.assign(new Error(`Das hinterlegte Gutschein-Design konnte nicht verwendet werden: ${error.message}`), { statusCode: 422 });
        }
        console.warn('PDF-Gutscheinvorlage konnte nicht verwendet werden; Standard-Design wird genutzt:', error.message);
      }
    } else if (design) {
      background = Buffer.from(design.base64.split(',')[1], 'base64');
    }
  } else if (!isDemo) {
    background = await readImageBuffer(checkout.BildURL);
  }
  if (requireDesign && designUrl && !background) {
    throw Object.assign(new Error('Das hinterlegte Gutschein-Design konnte nicht geladen werden.'), { statusCode: 422 });
  }
  const serviceTitle = purchase.voucherKind === 'service' ? purchase.voucherTitle : '';
  const amountLabel = serviceTitle ? serviceTitle : `€ ${Number(purchase.amountInCents / 100).toFixed(2).replace('.', ',')}`;
  const doc = new PDFDocument({ size: [PAGE_WIDTH, PAGE_HEIGHT], margin: 0, compress: true });
  const useDesignFont = (config, fallback, bold = false) => {
    try {
      return doc.font(designFont(config, fallback, bold));
    } catch (error) {
      if (requireDesign) throw error;
      console.warn(`Gutschein-Schrift konnte nicht geladen werden; ${fallback} wird genutzt:`, error.message);
      return doc.font(designFont({}, fallback, bold));
    }
  };
  const chunks = [];
  const completed = new Promise((resolve, reject) => {
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  if (isDemo) {
    doc.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT).fill('#ffffff');
    doc.fillColor('#222222').font('Helvetica-Bold').fontSize(20)
      .text('Vielen Dank für das Ausprobieren der Demo!', 40, 350, { width: PAGE_WIDTH - 80, align: 'center' });
    doc.fillColor('#606a73').font('Helvetica').fontSize(16)
      .text('Hier befindet sich später der Gutschein', 40, 395, { width: PAGE_WIDTH - 80, align: 'center' });
    doc.end();
    return completed;
  }

  if (background) {
    doc.image(background, 0, 0, { fit: [PAGE_WIDTH, PAGE_HEIGHT], align: 'center', valign: 'center' });
  } else {
    doc.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT).fill('#ffffff');
    doc.rect(0, 0, PAGE_WIDTH, 14).fill('#1976d2');
    doc.fillColor('#1976d2').font('Helvetica-Bold').fontSize(18).text('GUTSCHEIN', 40, 250, { width: PAGE_WIDTH - 80, align: 'center' });
    doc.fillColor('#333333').font('Helvetica').fontSize(20).text(companyName, 40, 290, { width: PAGE_WIDTH - 80, align: 'center' });
    if (purchase.voucherDescription) {
      doc.fillColor('#555555').fontSize(12).text(purchase.voucherDescription, 70, 340, { width: PAGE_WIDTH - 140, align: 'center' });
    }
    doc.fillColor('#1976d2').font('Helvetica-Bold').fontSize(30).text(amountLabel, 40, 400, { width: PAGE_WIDTH - 80, align: 'center' });
  }

  const amountConfig = designConfig.betrag || {};
  const codeConfig = designConfig.code || {};
  const amountX = Number.isFinite(Number(amountConfig.x)) ? Number(amountConfig.x) : PAGE_WIDTH / 2;
  const codeX = Number.isFinite(Number(codeConfig.x)) ? Number(codeConfig.x) : PAGE_WIDTH / 2;
  if (background && designUrl && (amountConfig.y !== undefined || codeConfig.y !== undefined)) {
    const amountY = Number.isFinite(Number(amountConfig.y)) ? Number(amountConfig.y) : 390;
    const codeY = Number.isFinite(Number(codeConfig.y)) ? Number(codeConfig.y) : 700;
    useDesignFont(amountConfig, 'Helvetica', true).fillColor(safeColor(amountConfig.color))
      .fontSize(Math.min(72, Math.max(10, Number(amountConfig.size) || 28)))
      .text(amountLabel, amountX - (PAGE_WIDTH - 40) / 2, amountY, { width: PAGE_WIDTH - 40, align: 'center' });
    useDesignFont(codeConfig, 'Courier', true).fillColor(safeColor(codeConfig.color))
      .fontSize(Math.min(48, Math.max(10, Number(codeConfig.size) || 18)))
      .text(voucherCode, codeX - (PAGE_WIDTH - 40) / 2, codeY, { width: PAGE_WIDTH - 40, align: 'center' });
  } else {
    doc.fillColor('#1976d2').font('Courier-Bold').fontSize(18)
      .text(voucherCode, 50, 500, { width: PAGE_WIDTH - 100, align: 'center' });
    doc.fillColor('#666666').font('Helvetica').fontSize(11)
      .text(`Ausgestellt am: ${formatIssuedDate(issuedAt)}`, 40, 545, { width: PAGE_WIDTH - 80, align: 'center' });
    if (website) {
      doc.fillColor('#1976d2').fontSize(11).text(website, 40, 570, { width: PAGE_WIDTH - 80, align: 'center', link: website });
    }
    doc.fillColor('#666666').font('Helvetica-Oblique').fontSize(10)
      .text('Wir freuen uns auf Sie!', 40, PAGE_HEIGHT - 75, { width: PAGE_WIDTH - 80, align: 'center' });
  }

  if (background && designUrl && designConfig.ausgestelltAm) {
    const dateConfig = designConfig.ausgestelltAm;
    const dateX = Number.isFinite(Number(dateConfig.x)) ? Number(dateConfig.x) : PAGE_WIDTH / 2;
    const dateY = Number.isFinite(Number(dateConfig.y)) ? Number(dateConfig.y) : 740;
    useDesignFont(dateConfig, 'Helvetica').fillColor(safeColor(dateConfig.color, '#666666'))
      .fontSize(Math.min(48, Math.max(8, Number(dateConfig.size) || 12)))
      .text(`Ausgestellt am: ${formatIssuedDate(issuedAt)}`, dateX - (PAGE_WIDTH - 40) / 2, dateY, { width: PAGE_WIDTH - 40, align: 'center' });
  }

  if (background && designUrl) {
    if (amountConfig.y === undefined) {
      useDesignFont(amountConfig, 'Helvetica', true).fillColor('#111827').fontSize(28)
        .text(amountLabel, amountX - (PAGE_WIDTH - 40) / 2, 390, { width: PAGE_WIDTH - 40, align: 'center' });
    }
    if (codeConfig.y === undefined) {
      useDesignFont(codeConfig, 'Courier', true).fillColor('#111827').fontSize(18)
        .text(voucherCode, codeX - (PAGE_WIDTH - 40) / 2, 700, { width: PAGE_WIDTH - 40, align: 'center' });
    }
  }

  const qrConfig = designConfig.qr;
  if (qrConfig && Number.isFinite(Number(qrConfig.x)) && Number.isFinite(Number(qrConfig.y)) && Number(qrConfig.size) > 0) {
    const qrSize = Math.min(240, Math.max(48, Number(qrConfig.size)));
    const qrX = Math.max(0, Math.min(Number(qrConfig.x), PAGE_WIDTH - qrSize));
    const qrY = Math.max(0, Math.min(Number(qrConfig.y), PAGE_HEIGHT - qrSize));
    try {
      const qrBuffer = await QRCode.toBuffer(voucherCode, {
        type: 'png',
        errorCorrectionLevel: 'M',
        margin: 1,
        width: 512,
      });
      doc.image(qrBuffer, qrX, qrY, { width: qrSize, height: qrSize });
    } catch (error) {
      console.warn('Gutschein-QR konnte nicht erstellt werden; Gutschein wird ohne QR-Code erstellt:', error.message);
    }
  }

  if (isDemo) {
    doc.save();
    doc.fillOpacity(0.18).rect(0, 375, PAGE_WIDTH, 82).fill('#b91c1c');
    doc.fillOpacity(1).fillColor('#991b1b').font('Helvetica-Bold').fontSize(25)
      .text('DEMO - NICHT EINLÖSBAR', 20, 400, { width: PAGE_WIDTH - 40, align: 'center' });
    doc.restore();
  }

  doc.end();
  return completed;
}

module.exports = { generateVoucherPdf };
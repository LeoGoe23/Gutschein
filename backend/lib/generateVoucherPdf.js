const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const { fetchFirebaseImageAsDataUrl } = require('./firebaseImageProxy');

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;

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

async function generateVoucherPdf({ shopData, purchase, voucherCode, issuedAt = new Date(), isDemo = false }) {
  const checkout = shopData.Checkout || {};
  const companyData = shopData.Unternehmensdaten || {};
  const companyName = String(checkout.Unternehmensname || companyData.Unternehmensname || 'Gutscheinery');
  const website = String(companyData.Website || '');
  const designUrl = typeof checkout.GutscheinDesignURL === 'string' ? checkout.GutscheinDesignURL : '';
  const designConfig = checkout.DesignConfig || {};
  const background = isDemo ? null : await readImageBuffer(designUrl || checkout.BildURL);
  const serviceTitle = purchase.voucherKind === 'service' ? purchase.voucherTitle : '';
  const amountLabel = serviceTitle ? serviceTitle : `€ ${Number(purchase.amountInCents / 100).toFixed(2).replace('.', ',')}`;
  const doc = new PDFDocument({ size: [PAGE_WIDTH, PAGE_HEIGHT], margin: 0, compress: true });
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
    doc.fillColor(safeColor(amountConfig.color)).font('Helvetica-Bold')
      .fontSize(Math.min(72, Math.max(10, Number(amountConfig.size) || 28)))
      .text(amountLabel, amountX - (PAGE_WIDTH - 40) / 2, amountY, { width: PAGE_WIDTH - 40, align: 'center' });
    doc.fillColor(safeColor(codeConfig.color)).font('Courier-Bold')
      .fontSize(Math.min(48, Math.max(10, Number(codeConfig.size) || 18)))
      .text(voucherCode, codeX - (PAGE_WIDTH - 40) / 2, codeY, { width: PAGE_WIDTH - 40, align: 'center' });
  } else {
    doc.fillColor('#1976d2').font('Courier-Bold').fontSize(18)
      .text(voucherCode, 50, 500, { width: PAGE_WIDTH - 100, align: 'center' });
    doc.fillColor('#666666').font('Helvetica').fontSize(11)
      .text(`Ausgestellt am: ${issuedAt.toLocaleDateString('de-DE')}`, 40, 545, { width: PAGE_WIDTH - 80, align: 'center' });
    if (website) {
      doc.fillColor('#1976d2').fontSize(11).text(website, 40, 570, { width: PAGE_WIDTH - 80, align: 'center', link: website });
    }
    doc.fillColor('#666666').font('Helvetica-Oblique').fontSize(10)
      .text('Wir freuen uns auf Sie!', 40, PAGE_HEIGHT - 75, { width: PAGE_WIDTH - 80, align: 'center' });
  }

  if (background && designUrl) {
    if (amountConfig.y === undefined) {
      doc.fillColor('#111827').font('Helvetica-Bold').fontSize(28)
        .text(amountLabel, amountX - (PAGE_WIDTH - 40) / 2, 390, { width: PAGE_WIDTH - 40, align: 'center' });
    }
    if (codeConfig.y === undefined) {
      doc.fillColor('#111827').font('Courier-Bold').fontSize(18)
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
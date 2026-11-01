import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import QRCode from 'qrcode';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || (
  process.env.NODE_ENV === 'development' ? 'http://localhost:8080' : 'https://gutschein-backend.fly.dev'
);
const A4_WIDTH_PX = 595;
const A4_HEIGHT_PX = 842;

export const VOUCHER_FONTS = ['Helvetica', 'Times', 'Courier', 'Clear Sans'] as const;
export type VoucherFont = typeof VOUCHER_FONTS[number];

export function resolveVoucherFont(value: unknown, fallback: VoucherFont): VoucherFont {
  if (value === undefined || value === null) return fallback;
  if (value === 'Helvetica' || value === 'Times' || value === 'Courier' || value === 'Clear Sans') return value;
  throw new Error('Die gewählte Gutschein-Schriftart wird nicht unterstützt.');
}

export function voucherFontCSS(value: unknown, fallback: VoucherFont): string {
  const font = resolveVoucherFont(value, fallback);
  return { Helvetica: 'Helvetica,Arial,sans-serif', Times: 'Times New Roman,Times,serif', Courier: 'Courier New,Courier,monospace', 'Clear Sans': 'Clear Sans,sans-serif' }[font];
}

export interface GutscheinPDFData {
  unternehmen: string;
  betrag: string;
  gutscheinCode: string;
  ausstelltAm: string;
  website: string;
  bildURL?: string;
  dienstleistung?: { shortDesc: string; longDesc: string };
  gutscheinDesignURL?: string;
  designConfig?: {
    betrag: { x: number; y: number; size: number; width?: number; color?: string; fontFamily?: VoucherFont };
    code: { x: number; y: number; size: number; width?: number; color?: string; fontFamily?: VoucherFont };
    ausgestelltAm?: { x: number; y: number; size: number; color: string; fontFamily?: VoucherFont };
    qr?: { x: number; y: number; size: number };
  };
  isDemoMode?: boolean;
}

async function imageToBase64(imageUrl: string): Promise<string> {
  try {
    const response = await fetch(`${API_BASE}/api/gutscheine/image-to-base64`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ imageUrl }),
    });
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Backend conversion failed: ${errorData.error || response.status}`);
    }
    const data = await response.json();
    return data.base64;
  } catch (backendError) {
    console.warn('Backend-Bildkonvertierung fehlgeschlagen, direkter Abruf wird versucht:', backendError);
    try {
      const response = await fetch(imageUrl, { mode: 'cors', headers: { Accept: 'image/*,*/*;q=0.8' } });
      if (!response.ok) throw new Error(`Bild konnte nicht geladen werden: HTTP ${response.status}`);
      const blob = await response.blob();
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
    } catch (directError) {
      console.error('Direkter Bildabruf fehlgeschlagen:', directError);
      return imageUrl;
    }
  }
}

export async function generateGutscheinPDF(data: GutscheinPDFData): Promise<Blob> {
  if (data.gutscheinDesignURL && data.designConfig) {
    const fields = [data.designConfig.betrag, data.designConfig.code, data.designConfig.ausgestelltAm];
    if (fields.some(field => field?.fontFamily === 'Clear Sans')) {
      const loaded = await Promise.all([
        document.fonts.load('400 12px "Clear Sans"'),
        document.fonts.load('700 12px "Clear Sans"'),
      ]);
      if (loaded.some(fonts => fonts.length === 0)) {
        throw new Error('Clear Sans konnte für die PDF-Vorschau nicht geladen werden.');
      }
    }
  }
  const pdfContent = document.createElement('div');
  pdfContent.style.cssText = 'width:595px;height:842px;position:absolute;top:-9999px;left:-9999px;background:white;font-family:Arial,sans-serif;box-sizing:border-box;';

  if (data.gutscheinDesignURL && data.designConfig) {
    const qrConfig = data.designConfig.qr;
    const qrSize = qrConfig ? Math.min(240, Math.max(48, qrConfig.size)) : 0;
    const qrX = qrConfig ? Math.max(0, Math.min(qrConfig.x, A4_WIDTH_PX - qrSize)) : 0;
    const qrY = qrConfig ? Math.max(0, Math.min(qrConfig.y, A4_HEIGHT_PX - qrSize)) : 0;
    const qrDataURL = qrConfig
      ? await QRCode.toDataURL(data.gutscheinCode, { errorCorrectionLevel: 'M', margin: 1, width: 512 })
      : '';
    let safeImageUrl = data.gutscheinDesignURL;
    try {
      safeImageUrl = await imageToBase64(data.gutscheinDesignURL);
    } catch (error) {
      console.error('Gutschein-Design konnte nicht als Base64 geladen werden:', error);
    }

    const amountColor = data.designConfig.betrag.color || '#000000';
    const codeColor = data.designConfig.code.color || '#000000';
    const dateConfig = data.designConfig.ausgestelltAm;
    const issuedDate = new Intl.DateTimeFormat('de-DE', {
      day: '2-digit',
      month: '2-digit',
      timeZone: 'Europe/Berlin',
      year: 'numeric',
    }).format(new Date());
  const amountX = data.designConfig.betrag.x ?? A4_WIDTH_PX / 2;
  const codeX = data.designConfig.code.x ?? A4_WIDTH_PX / 2;
    const displayAmount = data.dienstleistung ? data.dienstleistung.shortDesc : `€ ${data.betrag}`;

    pdfContent.innerHTML = `
      <div id="design-preview" style="width:595px;height:842px;position:relative;background-color:#fff;overflow:hidden;box-sizing:border-box;border:none;box-shadow:none;border-radius:0">
        <img src="${safeImageUrl}" alt="Gutschein Design" style="position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover;z-index:1" />
        <div style="position:absolute;top:0;left:0;width:100%;height:100%;z-index:2">
          <div style="position:absolute;left:${amountX}px;top:${data.designConfig.betrag.y}px;transform:translateX(-50%);font-size:${data.designConfig.betrag.size}px;color:${amountColor};font-weight:bold;font-family:${voucherFontCSS(data.designConfig.betrag.fontFamily, 'Helvetica')};text-align:center;line-height:1.1;white-space:pre-line;max-width:${data.designConfig.betrag.width || 80}%;padding:4px 8px">${displayAmount}</div>
          <div style="position:absolute;left:${codeX}px;top:${data.designConfig.code.y}px;transform:translateX(-50%);font-size:${data.designConfig.code.size}px;color:${codeColor};font-weight:bold;font-family:${voucherFontCSS(data.designConfig.code.fontFamily, 'Courier')};text-align:center;white-space:nowrap;min-width:150px">${data.gutscheinCode}</div>
          ${dateConfig ? `<div style="position:absolute;left:${dateConfig.x}px;top:${dateConfig.y}px;transform:translateX(-50%);font-size:${dateConfig.size}px;color:${dateConfig.color};font-family:${voucherFontCSS(dateConfig.fontFamily, 'Helvetica')};text-align:center;white-space:nowrap">Ausgestellt am: ${issuedDate}</div>` : ''}
          ${qrDataURL ? `<img src="${qrDataURL}" alt="QR-Code Gutscheincode" style="position:absolute;left:${qrX}px;top:${qrY}px;width:${qrSize}px;height:${qrSize}px" />` : ''}
        </div>
      </div>`;
  } else {
    let safeBusinessImage = data.bildURL;
    if (data.bildURL) {
      try {
        safeBusinessImage = await imageToBase64(data.bildURL);
      } catch (error) {
        console.warn('Unternehmensbild konnte nicht konvertiert werden:', error);
      }
    }

    pdfContent.innerHTML = `
      <div id="standard-preview" style="width:595px;height:842px;position:relative;background-color:#fff;overflow:hidden;box-sizing:border-box">
        ${safeBusinessImage ? `<div style="width:100%;height:210px;margin-bottom:24px;overflow:hidden;position:relative"><img src="${safeBusinessImage}" alt="Unternehmensbild" style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);min-width:100%;min-height:100%;width:auto;height:auto;object-fit:cover" /></div>` : ''}
        <div style="padding:32px;display:flex;flex-direction:column;align-items:center;gap:24px;height:${safeBusinessImage ? 'calc(842px - 210px - 24px)' : '842px'};justify-content:center;box-sizing:border-box">
          <div style="font-weight:bold;text-align:center;color:#1976d2;text-shadow:2px 2px 4px rgba(0,0,0,.1);font-size:48px;margin:0;font-family:Arial,sans-serif;line-height:1.2">GUTSCHEIN</div>
          <div style="font-weight:600;text-align:center;color:#333;margin:0;font-size:28px;font-family:Arial,sans-serif;line-height:1.2;max-width:500px;word-wrap:break-word">${data.unternehmen}</div>
          ${data.dienstleistung ? `<div style="text-align:center;color:#666;font-size:16px;margin:8px 0;font-family:Arial,sans-serif;max-width:400px;word-wrap:break-word;line-height:1.4"><div style="font-size:32px;font-weight:bold;color:#1976d2">${data.dienstleistung.shortDesc}</div><div style="font-size:16px;color:#666">${data.dienstleistung.longDesc}</div></div>` : `<div style="display:flex;align-items:center;justify-content:center;box-sizing:border-box;background:linear-gradient(45deg,#1976d2 30%,#42a5f5 90%);border-radius:15px;padding:20px 40px;box-shadow:0 4px 20px rgba(25,118,210,.3);margin:16px 0"><div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;font-weight:bold;text-align:center;color:#fff;font-size:48px;margin:0;font-family:Arial,sans-serif;line-height:1">${data.betrag} €</div></div>`}
          <div style="display:flex;align-items:center;justify-content:center;box-sizing:border-box;border:2px dashed #1976d2;padding:11px 18px;border-radius:8px;background-color:#f8f9fa;margin:12px 0"><div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;font-weight:bold;text-align:center;font-family:'Courier New',monospace;color:#1976d2;letter-spacing:1.5px;font-size:18px;margin:0;line-height:1">${data.gutscheinCode}</div></div>
          <div style="text-align:center;color:#666;font-weight:500;font-size:14px;font-family:Arial,sans-serif;margin:8px 0">Ausgestellt am: ${data.ausstelltAm}</div>
          ${data.website ? `<div style="text-align:center;color:#1976d2;font-weight:500;font-size:14px;font-family:Arial,sans-serif;margin:4px 0">${data.website}</div>` : ''}
          <div style="margin-top:16px;padding:10px 20px;border-top:1px solid #e0e0e0;width:calc(100% - 40px)"><div style="text-align:center;color:#666;font-style:italic;font-size:12px;font-family:Arial,sans-serif">Wir freuen uns auf Sie!</div></div>
        </div>
      </div>`;
  }

  document.body.appendChild(pdfContent);
  await new Promise((resolve) => window.setTimeout(resolve, 500));

  try {
    const preview = pdfContent.querySelector('#design-preview, #standard-preview') as HTMLElement;
    preview.style.border = 'none';
    preview.style.boxShadow = 'none';
    const canvas = await html2canvas(preview, {
      width: A4_WIDTH_PX,
      height: A4_HEIGHT_PX,
      scale: 4,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#fff',
      removeContainer: false,
      imageTimeout: 15000,
      logging: false,
    });

    const pdf = new jsPDF({ orientation: 'portrait', unit: 'px', format: [A4_WIDTH_PX, A4_HEIGHT_PX] });
    pdf.addImage(canvas.toDataURL('image/png', 1), 'PNG', 0, 0, A4_WIDTH_PX, A4_HEIGHT_PX, '', 'FAST');
    if (data.isDemoMode) {
      pdf.setFontSize(60);
      pdf.setTextColor(255, 0, 0, 0.3);
      pdf.text('DEMO', A4_WIDTH_PX / 2, A4_HEIGHT_PX / 2, { align: 'center', angle: 45 });
      pdf.setTextColor(0, 0, 0);
    }
    return pdf.output('blob');
  } catch (error) {
    console.error('Fehler beim Generieren des Gutscheins-PDFs:', error);
    throw new Error('PDF konnte nicht generiert werden');
  } finally {
    document.body.removeChild(pdfContent);
  }
}
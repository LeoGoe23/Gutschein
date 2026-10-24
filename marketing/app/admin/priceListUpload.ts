export const MAX_PRICE_LIST_PDF_BYTES = 5 * 1024 * 1024;

export function priceListPdfToDataUrl(file: File): Promise<string> {
  if (file.size <= 0 || file.size > MAX_PRICE_LIST_PDF_BYTES) {
    return Promise.reject(new Error('Das Preislisten-PDF darf höchstens 5 MB groß sein.'));
  }
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    return Promise.reject(new Error('Bitte wähle eine PDF-Datei aus.'));
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Die PDF-Datei konnte nicht gelesen werden.'));
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Die PDF-Datei konnte nicht gelesen werden.'));
        return;
      }
      const base64 = reader.result.split(',')[1];
      if (!base64) {
        reject(new Error('Die PDF-Datei konnte nicht gelesen werden.'));
        return;
      }
      resolve(`data:application/pdf;base64,${base64}`);
    };
    reader.readAsDataURL(file);
  });
}

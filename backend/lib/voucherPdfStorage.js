const { randomUUID } = require('node:crypto');
const { getFirebaseAdmin } = require('./firebaseAdmin');

function storageError(message, statusCode = 500) {
  return Object.assign(new Error(message), { statusCode });
}

async function uploadVoucherPdf(pdfBuffer, voucherCode, options = {}) {
  const bucketName = process.env.FIREBASE_STORAGE_BUCKET;
  if (!bucketName) throw storageError('Firebase Storage ist auf dem Server nicht konfiguriert.');

  const safeCode = String(voucherCode).replace(/[^A-Za-z0-9_-]/g, '');
  if (!safeCode) throw storageError('Ungültiger Gutscheincode.', 400);

  const objectPath = options.objectPath || `gutscheine/${safeCode}_${randomUUID()}.pdf`;
  const downloadToken = options.downloadToken || randomUUID();
  const file = getFirebaseAdmin().storage().bucket(bucketName).file(objectPath);
  await file.save(pdfBuffer, {
    metadata: {
      contentType: 'application/pdf',
      metadata: { firebaseStorageDownloadTokens: downloadToken },
    },
  });

  return {
    downloadURL: `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encodeURIComponent(objectPath)}?alt=media&token=${downloadToken}`,
    delete: () => file.delete({ ignoreNotFound: true }),
  };
}

module.exports = { uploadVoucherPdf };
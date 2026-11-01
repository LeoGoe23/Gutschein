const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

function proxyError(message, statusCode) {
  return Object.assign(new Error(message), { statusCode });
}

async function fetchFirebaseImageAsDataUrl(imageUrl, {
  bucketName = process.env.FIREBASE_STORAGE_BUCKET,
  fetchImpl = fetch,
  allowPdf = false,
} = {}) {
  if (!bucketName || typeof imageUrl !== 'string') {
    throw proxyError('Ungültige Bild-URL.', 400);
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(imageUrl);
  } catch {
    throw proxyError('Ungültige Bild-URL.', 400);
  }

  const bucketObjectPrefix = `/v0/b/${bucketName}/o/`;
  if (parsedUrl.protocol !== 'https:' ||
      parsedUrl.hostname !== 'firebasestorage.googleapis.com' ||
      !parsedUrl.pathname.startsWith(bucketObjectPrefix) ||
      !parsedUrl.searchParams.has('token')) {
    throw proxyError('Bild muss aus dem konfigurierten Firebase-Storage-Bucket stammen.', 400);
  }

  const response = await fetchImpl(parsedUrl.href, {
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    throw proxyError(`Firebase Storage lieferte HTTP ${response.status}.`, 502);
  }

  const mimeType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.has(mimeType) && !(allowPdf && mimeType === 'application/pdf')) {
    throw proxyError('Die Storage-Datei ist kein unterstütztes Bild.', 415);
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    throw proxyError('Das Bild muss zwischen 1 Byte und 5 MB groß sein.', 413);
  }

  return {
    base64: `data:${mimeType};base64,${buffer.toString('base64')}`,
    size: buffer.length,
    mimeType,
  };
}

module.exports = { fetchFirebaseImageAsDataUrl };
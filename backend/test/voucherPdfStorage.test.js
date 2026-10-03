const assert = require('node:assert/strict');
const { test } = require('node:test');
const firebaseAdmin = require('../lib/firebaseAdmin');

const previousBucket = process.env.FIREBASE_STORAGE_BUCKET;
process.env.FIREBASE_STORAGE_BUCKET = 'test-bucket';

let uploadedFile;
firebaseAdmin.getFirebaseAdmin = () => ({
  storage: () => ({
    bucket(name) {
      assert.equal(name, 'test-bucket');
      return {
        file(path) {
          return {
            async save(buffer, options) { uploadedFile = { path, buffer, options }; },
            async delete(options) { uploadedFile = null; assert.deepEqual(options, { ignoreNotFound: true }); },
          };
        },
      };
    },
  }),
});

const { uploadVoucherPdf } = require('../lib/voucherPdfStorage');

test('uploads a PDF with a tokenized download URL and supports cleanup', async () => {
  const buffer = Buffer.from('%PDF-1.4 sandbox');
  const uploaded = await uploadVoucherPdf(buffer, 'GS-TEST');

  assert.equal(uploadedFile.buffer, buffer);
  assert.match(uploaded.downloadURL, /^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/test-bucket\/o\/gutscheine%2FGS-TEST_/);
  assert.equal(uploadedFile.options.metadata.contentType, 'application/pdf');
  assert.ok(uploadedFile.options.metadata.metadata.firebaseStorageDownloadTokens);
  await uploaded.delete();
  assert.equal(uploadedFile, null);
});

test('requires a configured Firebase Storage bucket', async () => {
  delete process.env.FIREBASE_STORAGE_BUCKET;
  await assert.rejects(uploadVoucherPdf(Buffer.from('%PDF'), 'GS-TEST'), { statusCode: 500 });
  process.env.FIREBASE_STORAGE_BUCKET = 'test-bucket';
});

test.after(() => {
  if (previousBucket === undefined) delete process.env.FIREBASE_STORAGE_BUCKET;
  else process.env.FIREBASE_STORAGE_BUCKET = previousBucket;
});
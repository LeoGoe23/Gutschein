const assert = require('node:assert/strict');
const { test } = require('node:test');
const { redeemSoldVoucher } = require('../lib/redeemSoldVoucher');

function createFirestoreDouble(initialDocuments = {}) {
  const documents = new Map(Object.entries(initialDocuments));
  let pending = Promise.resolve();

  function document(path) {
    return {
      path,
      id: path.split('/').at(-1),
      collection(name) { return collection(`${path}/${name}`); },
      async get() {
        const value = documents.get(path);
        return { exists: documents.has(path), data: () => value };
      },
    };
  }

  function collection(path) {
    return {
      doc(id) { return document(`${path}/${id}`); },
      where(field, operator, value) {
        return {
          limit() {
            return {
              async get() {
                const docs = [...documents.entries()]
                  .filter(([key, data]) => key.startsWith(`${path}/`) && operator === '==' && data[field] === value)
                  .map(([key, data]) => ({ id: key.split('/').at(-1), data: () => data }));
                return { docs };
              },
            };
          },
        };
      },
    };
  }

  return {
    documents,
    collection,
    runTransaction(callback) {
      const result = pending.then(async () => {
        const writes = [];
        const transaction = {
          async getAll(...refs) {
            return refs.map(ref => ({ exists: documents.has(ref.path), data: () => documents.get(ref.path) }));
          },
          update(ref, value) { writes.push({ type: 'update', ref, value }); },
          create(ref, value) { writes.push({ type: 'create', ref, value }); },
        };
        const value = await callback(transaction);
        for (const write of writes) {
          if (write.type === 'create' && documents.has(write.ref.path)) throw new Error('Document already exists');
          documents.set(write.ref.path, { ...(documents.get(write.ref.path) || {}), ...write.value });
        }
        return value;
      });
      pending = result.catch(() => {});
      return result;
    },
  };
}

const salePath = 'shops/shop-a/verkaufte_gutscheine/voucher-a';
const baseOptions = {
  shopSlug: 'shop-a',
  voucherId: 'voucher-a',
  actorUid: 'owner-a',
};

test('redeems value vouchers in cents, records history and makes retries idempotent', async () => {
  const firestore = createFirestoreDouble({ [salePath]: { betrag: 50, eingeloest: false, gutscheinCode: 'GS-TEST-001' } });
  const options = { ...baseOptions, firestore, action: 'partial', amountCents: 2000, redemptionId: 'request-0001' };

  const result = await redeemSoldVoucher(options);
  await redeemSoldVoucher(options);

  assert.equal(result.restbetrag, 30);
  assert.equal(firestore.documents.get(salePath).restbetrag, 30);
  assert.equal(firestore.documents.get(salePath).einloesungen.length, 1);
});

test('rejects a redemption larger than the remaining balance', async () => {
  const firestore = createFirestoreDouble({ [salePath]: { betrag: 50, restbetrag: 30, eingeloest: false, gutscheinCode: 'GS-TEST-001' } });

  await assert.rejects(redeemSoldVoucher({
    ...baseOptions,
    firestore,
    action: 'partial',
    amountCents: 3001,
    redemptionId: 'request-0002',
  }), { statusCode: 409 });
  assert.equal(firestore.documents.get(salePath).restbetrag, 30);
});

test('blocks partial redemption for service vouchers found through legacy links', async () => {
  const firestore = createFirestoreDouble({
    [salePath]: { betrag: 50, eingeloest: false, gutscheinCode: 'GS-SERVICE-001' },
    'gutscheinLinks/link-a': { gutscheinCode: 'GS-SERVICE-001', dienstleistung: 'Shiatsu 60 Minuten' },
  });

  await assert.rejects(redeemSoldVoucher({
    ...baseOptions,
    firestore,
    action: 'partial',
    amountCents: 1000,
    redemptionId: 'request-0003',
  }), { statusCode: 409 });
  assert.equal(firestore.documents.get(salePath).restbetrag, undefined);
});

test('reverses the last redemption without deleting its history', async () => {
  const firestore = createFirestoreDouble({ [salePath]: { betrag: 50, eingeloest: false, gutscheinCode: 'GS-TEST-001' } });
  await redeemSoldVoucher({ ...baseOptions, firestore, action: 'partial', amountCents: 2000, redemptionId: 'request-0004' });
  await redeemSoldVoucher({ ...baseOptions, firestore, action: 'undo', redemptionId: 'request-0005' });

  const sale = firestore.documents.get(salePath);
  assert.equal(sale.restbetrag, 50);
  assert.equal(sale.eingeloest, false);
  assert.deepEqual(sale.einloesungen.map(entry => entry.typ), ['einloesung', 'storno']);
});
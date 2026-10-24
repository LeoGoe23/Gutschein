const assert = require('node:assert/strict');
const { test } = require('node:test');
const { replaceServiceVoucherList } = require('../lib/replaceServiceVoucherList');

test('replaces service vouchers, groups variants, and preserves non-service vouchers', () => {
  const result = replaceServiceVoucherList({
    frei_wert: { typ: 'frei', name: 'Freier Betrag', aktiv: true },
    old_service: { typ: 'dienstleistung', name: 'Nicht mehr angeboten', preis: 40, aktiv: true },
    massage: {
      typ: 'dienstleistung',
      name: 'Massage',
      preis: 0,
      aktiv: false,
      beschreibung: 'Bestehende Massagebeschreibung',
      reihenfolge: 3,
      varianten: [
        { name: '60 Minuten', preis: 55, beschreibung: 'Bestehende Variante' },
        { name: '90 Minuten', preis: 80, beschreibung: '' },
      ],
    },
  }, [
    { name: 'Massage', variantName: '60 Minuten', description: 'Neue Kurzbeschreibung', price: 60 },
    { name: 'Massage', variantName: '90 Minuten', description: '', price: 85 },
    { name: 'Neue Behandlung', description: 'Beschreibung', price: 45 },
  ]);

  assert.deepEqual(Object.keys(result.voucherTypes).sort(), ['frei_wert', 'massage', 'service_0']);
  assert.deepEqual(result.voucherTypes.frei_wert, { typ: 'frei', name: 'Freier Betrag', aktiv: true });
  assert.equal(result.voucherTypes.massage.aktiv, false);
  assert.equal(result.voucherTypes.massage.varianten[0].preis, 60);
  assert.equal(result.voucherTypes.massage.varianten[0].beschreibung, 'Neue Kurzbeschreibung');
  assert.equal(result.voucherTypes.massage.varianten[1].preis, 85);
  assert.equal(result.voucherTypes.service_0.name, 'Neue Behandlung');
  assert.equal(result.voucherTypes.service_0.preis, 45);
  assert.equal(result.services.length, 3);
});

test('rejects empty and invalid service replacement lists', () => {
  assert.throws(() => replaceServiceVoucherList({}, []), (error) => error.statusCode === 400);
  assert.throws(() => replaceServiceVoucherList({}, [{ name: 'Massage', price: 0 }]), (error) => error.statusCode === 400);
});

test('stores one labeled price option as a standalone voucher', () => {
  const result = replaceServiceVoucherList({}, [
    { name: 'Massage', variantName: '45 Minuten', description: 'Massage zur Entspannung', price: 45 },
  ]);

  const voucher = result.voucherTypes.service_0;
  assert.equal(voucher.name, 'Massage - 45 Minuten');
  assert.equal(voucher.preis, 45);
  assert.deepEqual(voucher.varianten, []);
});

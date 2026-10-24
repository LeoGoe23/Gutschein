function replaceServiceVoucherList(existingValue, serviceOffers) {
  if (!Array.isArray(serviceOffers) || serviceOffers.length === 0 || serviceOffers.length > 40) {
    throw Object.assign(new Error('Die neue Dienstleistungsliste muss 1 bis 40 Preisoptionen enthalten.'), { statusCode: 400 });
  }

  const existing = existingValue && typeof existingValue === 'object' && !Array.isArray(existingValue)
    ? existingValue
    : {};
  const existingServices = Object.entries(existing).filter(([, voucher]) => voucher?.typ === 'dienstleistung');
  const result = Object.fromEntries(Object.entries(existing).filter(([, voucher]) => voucher?.typ !== 'dienstleistung'));
  const normalize = (value) => String(value || '').trim().toLocaleLowerCase('de-DE').replace(/\s+/g, ' ');
  const groups = new Map();
  const normalizedOffers = [];

  for (const candidate of serviceOffers) {
    const name = typeof candidate?.name === 'string' ? candidate.name.trim().replace(/[\r\n\u0000-\u001f\u007f]/g, ' ').slice(0, 100) : '';
    const variantName = typeof candidate?.variantName === 'string' ? candidate.variantName.trim().replace(/[\r\n\u0000-\u001f\u007f]/g, ' ').slice(0, 100) : '';
    const description = typeof candidate?.description === 'string' ? candidate.description.trim().slice(0, 400) : '';
    const price = Number(candidate?.price);
    const amountInCents = Math.round(price * 100);
    if (!name || !Number.isFinite(price) || price <= 0 || price > 5000 || !Number.isSafeInteger(amountInCents) || Math.abs(price - amountInCents / 100) > 1e-8) {
      throw Object.assign(new Error('Die neue Dienstleistungsliste enthält einen ungültigen Namen oder Preis.'), { statusCode: 400 });
    }

    const offer = { name, variantName, description, price: amountInCents / 100 };
    normalizedOffers.push(offer);
    const key = normalize(name);
    if (!groups.has(key)) groups.set(key, { name, offers: [] });
    groups.get(key).offers.push(offer);
  }

  let nextOrder = Object.values(result).reduce((maximum, voucher, index) => {
    const order = Number(voucher?.reihenfolge ?? index);
    return Math.max(maximum, Number.isFinite(order) ? order : -1);
  }, -1) + 1;
  let nextId = 0;
  const usedIds = new Set();

  for (const group of groups.values()) {
    const existingEntry = existingServices.find(([id, voucher]) => !usedIds.has(id) && normalize(voucher?.name) === normalize(group.name));
    let id = existingEntry?.[0];
    const parent = existingEntry?.[1] || {};
    if (!id) {
      while (existing[`service_${nextId}`] || result[`service_${nextId}`]) nextId += 1;
      id = `service_${nextId}`;
      nextId += 1;
    }
    usedIds.add(id);

    const useVariants = group.offers.length > 1;
    const singleVariantName = group.offers[0].variantName && !['standard', 'normal', 'basis'].includes(normalize(group.offers[0].variantName))
      ? group.offers[0].variantName
      : '';
    const voucherName = useVariants || !singleVariantName ? group.name : `${group.name} - ${singleVariantName}`.slice(0, 100);
    const variants = useVariants
      ? group.offers.map((offer, index) => {
          const variantName = offer.variantName || (group.offers.length > 1 ? `Option ${index + 1}` : 'Standard');
          const existingVariant = Array.isArray(parent.varianten)
            ? parent.varianten.find((variant) => normalize(variant?.name) === normalize(variantName))
            : null;
          return {
            ...(existingVariant || {}),
            name: variantName,
            preis: offer.price,
            beschreibung: offer.description || existingVariant?.beschreibung || parent.beschreibung || '',
            reihenfolge: index + 1,
          };
        })
      : [];

    result[id] = {
      ...parent,
      typ: 'dienstleistung',
      name: voucherName,
      preis: useVariants ? 0 : group.offers[0].price,
      beschreibung: parent.beschreibung || group.offers[0].description || group.name,
      aktiv: parent.aktiv !== false,
      reihenfolge: Number.isFinite(Number(parent.reihenfolge)) ? Number(parent.reihenfolge) : nextOrder++,
      varianten: variants,
    };
  }

  return { voucherTypes: result, services: normalizedOffers };
}

module.exports = { replaceServiceVoucherList };

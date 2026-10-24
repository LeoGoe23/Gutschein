'use client';

import { Box, Stack, Typography } from '@mui/material';

export type PriceListReviewItem = {
  name: string;
  variantName?: string;
  price: number;
};

type Props = {
  current: PriceListReviewItem[];
  proposed: PriceListReviewItem[];
};

const euroFormatter = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });

function normalizeName(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('de-DE').replace(/[^a-z0-9]+/g, ' ').trim();
}

function itemKey(item: PriceListReviewItem) {
  return `${normalizeName(item.name)}|${normalizeName(item.variantName || '')}`;
}

function itemLabel(item: PriceListReviewItem) {
  return [item.name, item.variantName].filter(Boolean).join(' · ');
}

export default function PriceListReview({ current, proposed }: Props) {
  const currentByKey = new Map(current.map((item) => [itemKey(item), item]));
  const proposedByKey = new Map(proposed.map((item) => [itemKey(item), item]));
  const added = proposed.filter((item) => !currentByKey.has(itemKey(item)));
  const removed = current.filter((item) => !proposedByKey.has(itemKey(item)));
  const changed = proposed.flatMap((item) => {
    const oldItem = currentByKey.get(itemKey(item));
    return oldItem && oldItem.price !== item.price ? [{ oldItem, newItem: item }] : [];
  });

  const groups = new Map<string, { name: string; items: PriceListReviewItem[] }>();
  proposed.forEach((item) => {
    const key = normalizeName(item.name);
    if (!groups.has(key)) groups.set(key, { name: item.name, items: [] });
    groups.get(key)?.items.push(item);
  });

  return (
    <Box component="section" aria-labelledby="price-list-review-heading" sx={{ pt: 2, borderTop: '1px solid #e0e5eb' }}>
      <Typography id="price-list-review-heading" component="h4" variant="subtitle1" sx={{ fontWeight: 750, mb: 1 }}>
        Neue erkannte Gutscheinliste ({proposed.length})
      </Typography>
      <Stack spacing={0.75} divider={<Box sx={{ borderBottom: '1px solid #edf0f2' }} />}>
        {[...groups.values()].map((group) => (
          <Box key={normalizeName(group.name)} sx={{ py: 0.75 }}>
            <Typography variant="body2" sx={{ fontWeight: 700, mb: group.items.length > 1 ? 0.5 : 0 }}>
              {group.name}{group.items.length > 1 ? ` · ${group.items.length} Varianten` : ''}
            </Typography>
            {group.items.map((item, index) => (
              <Stack key={`${itemKey(item)}-${index}`} direction="row" spacing={1} sx={{ justifyContent: 'space-between', pl: group.items.length > 1 ? 1.5 : 0 }}>
                <Typography variant="body2" color="text.secondary">{item.variantName || (group.items.length === 1 ? '' : `Option ${index + 1}`)}</Typography>
                <Typography variant="body2" sx={{ fontWeight: 650, whiteSpace: 'nowrap' }}>{euroFormatter.format(item.price)}</Typography>
              </Stack>
            ))}
          </Box>
        ))}
      </Stack>

      <Box sx={{ mt: 2, pt: 1.5, borderTop: '1px solid #e0e5eb' }}>
        <Typography component="h4" variant="subtitle2" sx={{ fontWeight: 750, mb: 0.75 }}>Zusammenfassung</Typography>
        <Typography variant="body2" color="text.secondary">
          {added.length} hinzugefügt · {removed.length} entfernt · {changed.length} Preise geändert
        </Typography>
        {added.map((item) => <Typography key={`added-${itemKey(item)}`} variant="body2" sx={{ color: '#18794e' }}>+ {itemLabel(item)} · {euroFormatter.format(item.price)}</Typography>)}
        {removed.map((item) => <Typography key={`removed-${itemKey(item)}`} variant="body2" sx={{ color: '#b42318' }}>− {itemLabel(item)} · {euroFormatter.format(item.price)}</Typography>)}
        {changed.map(({ oldItem, newItem }) => <Typography key={`changed-${itemKey(newItem)}`} variant="body2" color="text.secondary">{itemLabel(newItem)} · {euroFormatter.format(oldItem.price)} → {euroFormatter.format(newItem.price)}</Typography>)}
        {added.length === 0 && removed.length === 0 && changed.length === 0 && (
          <Typography variant="body2" color="text.secondary">Keine Unterschiede zur bisherigen Liste.</Typography>
        )}
      </Box>
    </Box>
  );
}

'use client';

import { Box, Button, IconButton, Stack, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';

type Props = {
  value: string[];
  onChange: (value: string[]) => void;
  disabled?: boolean;
};

export default function PriceDetailLinks({ value, onChange, disabled = false }: Props) {
  return (
    <Box>
      <Typography variant="body2" sx={{ fontWeight: 650, mb: 0.5 }}>Zusätzliche Links für Leistungsdetails (optional)</Typography>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
        Preise und Angebote kommen aus der Hauptquelle. Diese Seiten ergänzen passende Beschreibungen, ändern aber keine Preise.
      </Typography>
      <Stack spacing={1}>
        {value.map((url, index) => (
          <Stack key={`detail-link-${index}`} direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
            <TextField
              label={`Detail-Link ${index + 1}`}
              type="url"
              value={url}
              onChange={(event) => onChange(value.map((item, itemIndex) => itemIndex === index ? event.target.value : item))}
              placeholder="https://beispiel.de/behandlungen"
              fullWidth
              size="small"
              disabled={disabled}
            />
            <IconButton
              aria-label={`Detail-Link ${index + 1} entfernen`}
              title="Detail-Link entfernen"
              onClick={() => onChange(value.filter((_, itemIndex) => itemIndex !== index))}
              disabled={disabled}
              size="small"
            >
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Stack>
        ))}
        <Button
          onClick={() => onChange([...value, ''])}
          disabled={disabled || value.length >= 5}
          startIcon={<AddIcon />}
          sx={{ alignSelf: 'flex-start', textTransform: 'none' }}
        >
          Detail-Link hinzufügen
        </Button>
      </Stack>
    </Box>
  );
}

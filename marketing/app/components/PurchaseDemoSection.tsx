import Box from '@mui/material/Box';
import HeroFlow from '../Starttest/components/home/HeroFlow';

type PurchaseDemoSectionProps = {
  centered?: boolean;
  compact?: boolean;
  integrated?: boolean;
  hideHeading?: boolean;
  aligned?: boolean;
};

export default function PurchaseDemoSection({ centered = false, compact = false, integrated = false, hideHeading = false, aligned = false }: PurchaseDemoSectionProps) {
  return (
    <Box
      component={hideHeading ? 'div' : 'section'}
      aria-labelledby={hideHeading ? undefined : 'purchase-demo-heading'}
      sx={{
        bgcolor: integrated ? '#fff' : '#f4f4f4',
        py: hideHeading ? 0 : { xs: 6, md: integrated ? 7 : compact ? 4 : 8 },
        px: hideHeading ? 0 : integrated ? { xs: 2.5, md: 0 } : { xs: 2.5, md: 6 },
      }}
    >
      <Box sx={{ maxWidth: hideHeading || integrated ? 'none' : centered ? 1120 : 1300, width: '100%', mx: integrated ? 0 : 'auto' }}>
        <HeroFlow phoneOnly compact={compact} integrated={integrated} hideHeading={hideHeading} aligned={aligned} />
      </Box>
    </Box>
  );
}

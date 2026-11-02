import Box from '@mui/material/Box';
import HeroFlow from '../Starttest/components/home/HeroFlow';

export default function PurchaseDemoSection({ centered = false }: { centered?: boolean }) {
  return (
    <Box component="section" aria-labelledby="purchase-demo-heading" sx={{ bgcolor: '#f4f4f4', py: { xs: 6, md: 8 }, px: { xs: 2.5, md: 6 } }}>
      <Box sx={{ maxWidth: centered ? 1120 : 1300, mx: 'auto' }}>
        <HeroFlow phoneOnly />
      </Box>
    </Box>
  );
}

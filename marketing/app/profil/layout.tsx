'use client';

import { Suspense } from 'react';
import { Box } from '@mui/material';
import Sidebar from './_components/Sidebar';
import TopBar from './_components/TopBar';

export default function ProfilLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <Box sx={{ width: '100%', minHeight: '100vh', overflowX: 'hidden', fontFamily: 'system-ui, sans-serif', backgroundColor: '#fff' }}>
        <Sidebar />

        <Box sx={{ position: 'fixed', top: { xs: '0.5rem', md: '1.5rem' }, right: { xs: '1rem', md: '4rem' }, zIndex: 4 }}>
          <TopBar />
        </Box>

        <Box sx={{ marginLeft: { xs: 0, md: '280px' }, padding: { xs: '4.25rem 1rem 1rem 1rem', md: '5.25rem 2rem 2rem 2rem' } }}>
          {children}
        </Box>
      </Box>
    </Suspense>
  );
}

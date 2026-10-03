'use client';

import { Box, Button, IconButton, Avatar, Menu, MenuItem, Tooltip } from '@mui/material';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import LoginModal from './LoginModal';
import { auth } from '../../firebase';
import useAuth from '../_lib/useAuth';
import { signOut } from 'firebase/auth';

export default function TopBar() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);

  const user = useAuth();
  const menuOpen = Boolean(anchorEl);

  const handleAvatarClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleMenuClose = () => {
    setAnchorEl(null);
  };

  const handleLogout = () => {
    signOut(auth)
      .then(() => router.push('/'))
      .catch((error) => console.error('Logout failed:', error));
    handleMenuClose();
  };

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
      {user ? (
        <>
          <Tooltip title="Account">
            <IconButton onClick={handleAvatarClick}>
              <Avatar sx={{ bgcolor: '#4F46E5', width: 36, height: 36 }}>
                {user.email?.charAt(0).toUpperCase() || 'U'}
              </Avatar>
            </IconButton>
          </Tooltip>
          <Menu
            anchorEl={anchorEl}
            open={menuOpen}
            onClose={handleMenuClose}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          >
            <MenuItem disabled>{user.email}</MenuItem>
            <MenuItem component={Link} href="/profil">Profil</MenuItem>
            <MenuItem onClick={handleLogout}>Abmelden</MenuItem>
          </Menu>
        </>
      ) : (
        <Button
          variant="outlined"
          onClick={() => setOpen(true)}
          sx={{
            color: '#4F46E5',
            borderColor: '#4F46E5',
            backgroundColor: 'white',
            textTransform: 'none',
            fontWeight: 800,
            borderRadius: 20,
            padding: '0.6rem 1.4rem',
            '&:hover': { backgroundColor: '#f0f0f0' },
          }}
        >
          Einloggen
        </Button>
      )}

      <LoginModal open={open} onClose={() => setOpen(false)} />
    </Box>
  );
}

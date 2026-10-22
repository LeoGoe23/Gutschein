'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import Link from 'next/link';
import {
  Alert,
  AppBar,
  Box,
  Button,
  CircularProgress,
  Container,
  Paper,
  Stack,
  TextField,
  Toolbar,
  Typography,
} from '@mui/material';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import { auth, db } from '../firebase';

type AccessState = 'loading' | 'signed-out' | 'denied' | 'allowed' | 'error';

export default function AdminLayout({ children }: { children: ReactNode }) {
  const [access, setAccess] = useState<AccessState>('loading');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setAccess('signed-out');
        return;
      }

      try {
        const userDocument = await getDoc(doc(db, 'users', user.uid));
        setAccess(userDocument.exists() && userDocument.data().isAdmin === true ? 'allowed' : 'denied');
      } catch {
        setAccess('error');
      }
    });
  }, []);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoginLoading(true);
    setLoginError('');

    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch {
      setLoginError('Anmeldung fehlgeschlagen. Bitte prüfen Sie Ihre Zugangsdaten.');
      setLoginLoading(false);
    }
  };

  if (access === 'loading') {
    return <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>;
  }

  if (access !== 'allowed') {
    return (
      <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', bgcolor: '#f4f6f8', p: 2 }}>
        <Paper component="section" elevation={0} sx={{ width: '100%', maxWidth: 420, p: { xs: 3, sm: 4 }, border: '1px solid #dce2e8' }}>
          <Stack spacing={2.5}>
            <Box>
              <AdminPanelSettingsIcon color="primary" sx={{ fontSize: 34, mb: 1 }} />
              <Typography component="h1" variant="h5" sx={{ fontWeight: 750 }}>Admin-Anmeldung</Typography>
              <Typography color="text.secondary" sx={{ mt: 0.5 }}>
                Melden Sie sich mit einem berechtigten Konto an.
              </Typography>
            </Box>
            {access === 'denied' && <Alert severity="error">Dieses Konto hat keinen Admin-Zugriff.</Alert>}
            {access === 'error' && <Alert severity="error">Die Admin-Berechtigung konnte nicht geprüft werden.</Alert>}
            {loginError && <Alert severity="error">{loginError}</Alert>}
            {access !== 'denied' && access !== 'error' && (
              <Box component="form" onSubmit={handleLogin}>
                <Stack spacing={2}>
                  <TextField label="E-Mail" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required fullWidth />
                  <TextField label="Passwort" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required fullWidth />
                  <Button type="submit" variant="contained" disabled={loginLoading}>
                    {loginLoading ? 'Anmeldung läuft …' : 'Anmelden'}
                  </Button>
                </Stack>
              </Box>
            )}
            {access === 'denied' && <Button onClick={() => signOut(auth)} variant="outlined">Abmelden</Button>}
          </Stack>
        </Paper>
      </Box>
    );
  }

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#f4f6f8' }}>
      <AppBar position="sticky" color="inherit" elevation={0} sx={{ borderBottom: '1px solid #dce2e8' }}>
        <Container maxWidth="xl">
          <Toolbar disableGutters sx={{ minHeight: 68, justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', py: 1 }}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
              <AdminPanelSettingsIcon color="primary" />
              <Box>
                <Typography sx={{ fontWeight: 800, lineHeight: 1.1 }}>Gutscheinery</Typography>
                <Typography variant="caption" color="text.secondary">Administration</Typography>
              </Box>
            </Stack>
            <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <Button component={Link} href="/admin" color="inherit">Übersicht</Button>
              <Button component={Link} href="/admin/shops/new" color="inherit">Shop anlegen</Button>
              <Button component={Link} href="/admin/demos" color="inherit">Demo erstellen</Button>
              <Button component={Link} href="/admin/gutscheine" color="inherit">Gutscheine</Button>
              <Button component={Link} href="/admin/gutschein-erstellen" color="inherit">Gutschein erstellen</Button>
              <Button component={Link} href="/admin/extra" color="inherit">Extra-Slug</Button>
              <Button href="/" color="inherit">Website</Button>
              <Button onClick={() => signOut(auth)} color="error">Abmelden</Button>
            </Stack>
          </Toolbar>
        </Container>
      </AppBar>
      {children}
    </Box>
  );
}
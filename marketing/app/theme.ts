import { createTheme } from '@mui/material/styles';

// Verwendet den MUI-Default-Primary (#1976d2), den die Haupt-App ebenfalls nutzt.
const theme = createTheme({
  palette: {
    primary: { main: '#1976d2' },
  },
});

export default theme;

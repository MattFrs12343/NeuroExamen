import { createTheme } from '@mui/material/styles';

export const adminTheme = createTheme({
  palette: {
    primary: { main: '#1e4a5c' },
    background: { default: '#f1f5f9', paper: '#fff' },
    text: { primary: '#14263a', secondary: '#526477' },
  },
  typography: {
    fontFamily: 'Inter, system-ui, sans-serif',
    button: { textTransform: 'none', fontWeight: 600 },
  },
  shape: { borderRadius: 10 },
});

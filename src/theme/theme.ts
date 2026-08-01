import { MD3LightTheme } from 'react-native-paper';
import type { MD3Theme } from 'react-native-paper';

export const theme: MD3Theme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: '#1D9E75',
    onPrimary: '#FFFFFF',
    primaryContainer: '#B9F0DA',
    onPrimaryContainer: '#00210F',
    secondary: '#F2A900',
    onSecondary: '#FFFFFF',
    secondaryContainer: '#FFE7B3',
    onSecondaryContainer: '#2A1B00',
    error: '#B3261E',
    background: '#F5F7F6',
    surface: '#FFFFFF',
  },
};

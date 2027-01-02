import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AuthWelcomeModal from '@/components/auth-welcome-modal';
import { AuthProvider } from '@/services/authContext';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <AuthProvider>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <AnimatedSplashOverlay />
        <AuthWelcomeModal />

        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="login" />
          <Stack.Screen name="register" />
          <Stack.Screen name="records" />
          <Stack.Screen name="assistant" />
          <Stack.Screen name="medicine" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="reports" />
          <Stack.Screen name="profile" />
        </Stack>
      </ThemeProvider>
    </AuthProvider>
  );
}

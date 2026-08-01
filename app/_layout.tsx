import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PaperProvider } from 'react-native-paper';
import { Slot, useRouter, useSegments } from 'expo-router';
import { onAuthStateChange } from '../src/services/auth.service';
import { useAuthStore } from '../src/stores/authStore';
import { theme } from '../src/theme/theme';
import { LoadingScreen } from '../src/components/LoadingScreen';

export default function RootLayout() {
  const isLoading = useAuthStore((state) => state.isLoading);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const checkSession = useAuthStore((state) => state.checkSession);

  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    checkSession();

    const subscription = onAuthStateChange(() => {
      checkSession();
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [checkSession]);

  useEffect(() => {
    if (isLoading) return;

    const inAuthenticatedGroup = segments[0] === '(app)';

    if (!isAuthenticated && inAuthenticatedGroup) {
      router.replace('/login');
    } else if (isAuthenticated && !inAuthenticatedGroup) {
      router.replace('/dashboard');
    }
  }, [isAuthenticated, isLoading, segments, router]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <PaperProvider theme={theme}>
          {isLoading ? <LoadingScreen message="Starting up..." /> : <Slot />}
        </PaperProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

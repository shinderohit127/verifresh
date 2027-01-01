import { BarlowCondensed_600SemiBold } from '@expo-google-fonts/barlow-condensed/600SemiBold';
import { BarlowCondensed_700Bold } from '@expo-google-fonts/barlow-condensed/700Bold';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Link, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet } from 'react-native';
import { color, font } from '@/components/ui';
import { RequestError } from '@/lib/client';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Saved records never change, and a refetch would swap an error message for a loading one.
      refetchOnWindowFocus: false,
      // Only a dropped connection is worth repeating. The API's own refusals won't change.
      retry: (count, error) => count < 2 && error instanceof RequestError && error.code === 'offline',
    },
  },
});

export default function Layout() {
  const [loaded, failed] = useFonts({ BarlowCondensed_600SemiBold, BarlowCondensed_700Bold });
  if (!loaded && !failed) return null;
  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: color.label },
          headerTitleStyle: { fontFamily: font.heading, fontSize: 22 },
          headerTintColor: color.ink,
          contentStyle: { backgroundColor: color.floor },
          headerRight: () => <Link dismissTo href="/" style={styles.home}>Home</Link>,
        }}
      >
        <Stack.Screen name="index" options={{ title: 'VeriFresh', headerRight: undefined }} />
        <Stack.Screen name="new" options={{ title: 'New inspection' }} />
        <Stack.Screen name="inspection/[id]" options={{ title: 'Inspection' }} />
        <Stack.Screen name="r/[id]" options={{ title: 'Delivery report' }} />
      </Stack>
    </QueryClientProvider>
  );
}

const styles = StyleSheet.create({
  home: { paddingHorizontal: 16, paddingVertical: 12, fontSize: 16, fontWeight: '600', color: color.leaf },
});

import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';
import { useColorScheme } from '@/hooks/use-color-scheme';

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack>
        {/* Main screen - points to home.tsx */}
        <Stack.Screen 
          name="home" 
          options={{ 
            headerShown: false,
            title: 'Alarm Clock'
          }} 
        />
        <Stack.Screen 
          name="screens/alarm-setup" 
          options={{ 
            title: 'Set Alarm',
            presentation: 'card'
          }} 
        />
        <Stack.Screen 
          name="screens/hardware-connect" 
          options={{ 
            title: 'Connect Device',
            presentation: 'card'
          }} 
        />
        <Stack.Screen 
          name="screens/settings" 
          options={{ 
            title: 'Settings',
            presentation: 'modal'
          }} 
        />
      </Stack>
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}
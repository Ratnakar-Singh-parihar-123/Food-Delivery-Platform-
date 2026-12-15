// /**
//  * Sample React Native App
//  * https://github.com/facebook/react-native
//  *
//  * @format
//  */

// import { NewAppScreen } from '@react-native/new-app-screen';
// import { StatusBar, StyleSheet, useColorScheme, View } from 'react-native';
// import {
//   SafeAreaProvider,
//   useSafeAreaInsets,
// } from 'react-native-safe-area-context';

// function App() {
//   const isDarkMode = useColorScheme() === 'dark';

//   return (
//     <SafeAreaProvider>
//       <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />
//       <AppContent />
//     </SafeAreaProvider>
//   );
// }

// function AppContent() {
//   const safeAreaInsets = useSafeAreaInsets();

//   return (
//     <View style={styles.container}>
//       <NewAppScreen
//         templateFileName="App.tsx"
//         safeAreaInsets={safeAreaInsets}
//       />
//     </View>
//   );
// }

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//   },
// });

// export default App;





import React from 'react';
import { StatusBar, View } from 'react-native';
import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
} from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AppNavigator from './src/navigation/AppNavigator';
import { AppUIProvider } from './src/context/AppUIContext';
import { FeedbackProvider } from './src/context/FeedbackContext';
import ToastViewport from './src/components/common/ToastViewport';
import '@react-native-firebase/app';
import { OrderBadgeProvider } from './src/context/OrderBadgeContext';
import { NotificationBadgeProvider } from './src/context/NotificationBadgeContext';
import { ThemeProvider, useAppTheme } from './src/theme/ThemeContext';
import { VegFilterProvider } from './src/context/VegFilterContext';
import { RiderAssignmentProvider } from './src/context/RiderAssignmentContext';
import {
  handleNavigationReady,
  navigationRef,
} from './src/navigation/navigationService';

function AppContent() {
  const { colors, isDark, ready } = useAppTheme() as any;
  if (!ready) {
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  }
  const baseNavigationTheme = isDark ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...baseNavigationTheme,
    colors: {
      ...baseNavigationTheme.colors,
      background: colors.background,
      card: colors.surface,
      text: colors.title,
      border: colors.border,
      primary: colors.primary,
      notification: colors.secondary,
    },
  };
  return (
    <SafeAreaProvider>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />
      <FeedbackProvider>
        <OrderBadgeProvider>
          <VegFilterProvider>
            <AppUIProvider>
              <NotificationBadgeProvider>
                <NavigationContainer
                  ref={navigationRef}
                  onReady={handleNavigationReady}
                  theme={navigationTheme}
                >
                  <RiderAssignmentProvider>
                    <AppNavigator />
                  </RiderAssignmentProvider>
                </NavigationContainer>
                <ToastViewport />
              </NotificationBadgeProvider>
            </AppUIProvider>
          </VegFilterProvider>
        </OrderBadgeProvider>
      </FeedbackProvider>
    </SafeAreaProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}
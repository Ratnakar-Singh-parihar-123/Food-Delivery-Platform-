import React, {useEffect, useRef, useState} from 'react';
import {StatusBar, StyleSheet} from 'react-native';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import {NavigationContainer, createNavigationContainerRef} from '@react-navigation/native';
import {AuthProvider} from './src/auth/AuthContext';
import RootNavigator from './src/navigation/RootNavigator';
import {notifications} from './src/services/notifications';
import {getFirebaseMessaging} from './src/services/firebaseMessaging';
import {colors} from './src/theme/tokens';

export const navigationRef = createNavigationContainerRef();

function App() {
  const [linkReady, setLinkReady] = useState(false);
  const unsubscribeRef = useRef<(() => void) | undefined>(undefined);

  useEffect(() => {
    const firebaseMessaging = getFirebaseMessaging();
    if (!firebaseMessaging) return;

    const unsubscribe = firebaseMessaging.onMessage(async remoteMessage => {
      notifications.presentForeground(remoteMessage, navigationRef);
    });
    unsubscribeRef.current = unsubscribe;
    setLinkReady(true);
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!linkReady) return;
    const firebaseMessaging = getFirebaseMessaging();
    if (!firebaseMessaging) return;

    const unsubscribe = firebaseMessaging.onNotificationOpenedApp(remoteMessage => {
      notifications.navigateFromRemoteMessage(remoteMessage, navigationRef);
    });
    firebaseMessaging
      .getInitialNotification()
      .then(remoteMessage => {
        if (remoteMessage) {
          notifications.navigateFromRemoteMessage(remoteMessage, navigationRef);
        }
      });
    return unsubscribe;
  }, [linkReady]);

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" />
      <AuthProvider>
        <SafeAreaView style={styles.safeArea} edges={['top', 'right', 'bottom', 'left']}>
          <NavigationContainer ref={navigationRef}>
            <RootNavigator />
          </NavigationContainer>
        </SafeAreaView>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {backgroundColor: colors.canvas, flex: 1},
});

export default App;

// src/screen/splash/RiderSplashScreen.js
import React from 'react';
import { StyleSheet, View, StatusBar } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import AppLogo from '../../components/AppLogo';
import { riderTheme as C } from '../../theme/riderTheme';

export default function RiderSplashScreen() {
  const navigation = useNavigation();

  const handleAnimationComplete = () => {
    setTimeout(() => {
      navigation.replace('RiderAuthLoading');
    }, 200);
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={C.background} />
      <AppLogo
        size={140}
        autoPlay={true}
        onAnimationComplete={handleAnimationComplete}
        showTagline={true}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

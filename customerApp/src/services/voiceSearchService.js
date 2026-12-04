// src/services/voiceSearchService.js
import {
  NativeModules,
  DeviceEventEmitter,
  PermissionsAndroid,
  Platform,
} from 'react-native';

const { VoiceSearchModule } = NativeModules;

class VoiceSearchService {
  constructor() {
    this.listeners = [];
  }

  /**
   * Request microphone permission on Android
   */
  async requestAudioPermission() {
    if (Platform.OS !== 'android') return true;
    try {
      const granted = await PermissionsAndroid.check(
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      );
      if (granted) return true;

      const res = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
        {
          title: 'Microphone Permission',
          message:
            'FoodMitra needs access to your microphone to search for food and restaurants by voice.',
          buttonPositive: 'Allow',
          buttonNegative: 'Deny',
        },
      );
      return res === PermissionsAndroid.RESULTS.GRANTED;
    } catch (err) {
      console.warn('Microphone permission request error:', err);
      return false;
    }
  }

  /**
   * Check if speech recognition native module is available
   */
  async isAvailable() {
    if (Platform.OS !== 'android') return false;
    if (!VoiceSearchModule) return false;
    try {
      return await VoiceSearchModule.isRecognitionAvailable();
    } catch (e) {
      return false;
    }
  }

  /**
   * Start listening for voice input
   */
  async start({
    onStart,
    onRecognizing,
    onVolume,
    onPartialResults,
    onResults,
    onError,
    onEnd,
    locale = 'en-IN',
  }) {
    this.cleanup();

    const hasPermission = await this.requestAudioPermission();
    if (!hasPermission) {
      onError?.({
        code: -1,
        message: 'Microphone permission denied. Please allow audio access in app settings.',
      });
      return false;
    }

    if (!VoiceSearchModule) {
      onError?.({
        code: -2,
        message:
          'Voice recognition service is preparing or unavailable on this device.',
      });
      return false;
    }

    // Attach listeners
    if (onStart) {
      this.listeners.push(DeviceEventEmitter.addListener('onSpeechStart', onStart));
    }
    if (onRecognizing) {
      this.listeners.push(
        DeviceEventEmitter.addListener('onSpeechRecognizing', onRecognizing),
      );
    }
    if (onVolume) {
      this.listeners.push(
        DeviceEventEmitter.addListener('onSpeechVolume', onVolume),
      );
    }
    if (onPartialResults) {
      this.listeners.push(
        DeviceEventEmitter.addListener('onSpeechPartialResults', onPartialResults),
      );
    }
    if (onResults) {
      this.listeners.push(
        DeviceEventEmitter.addListener('onSpeechResults', data => {
          onResults(data);
          this.cleanup();
        }),
      );
    }
    if (onEnd) {
      this.listeners.push(
        DeviceEventEmitter.addListener('onSpeechEnd', () => {
          onEnd();
          this.cleanup();
        }),
      );
    }
    if (onError) {
      this.listeners.push(
        DeviceEventEmitter.addListener('onSpeechError', err => {
          onError(err);
          this.cleanup();
        }),
      );
    }

    try {
      await VoiceSearchModule.startListening(locale);
      return true;
    } catch (err) {
      this.cleanup();
      onError?.({
        code: -3,
        message: err.message || 'Failed to start voice recognition',
      });
      return false;
    }
  }

  /**
   * Stop listening and finalize results
   */
  async stop() {
    if (VoiceSearchModule) {
      try {
        await VoiceSearchModule.stopListening();
      } catch (e) {}
    }
    this.cleanup();
  }

  /**
   * Cancel listening immediately
   */
  async cancel() {
    if (VoiceSearchModule) {
      try {
        await VoiceSearchModule.cancelListening();
      } catch (e) {}
    }
    this.cleanup();
  }

  cleanup() {
    this.listeners.forEach(sub => {
      try {
        sub.remove();
      } catch (e) {}
    });
    this.listeners = [];
  }
}

export default new VoiceSearchService();

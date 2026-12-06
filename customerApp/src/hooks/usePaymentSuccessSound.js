import { useEffect, useRef } from 'react';
import * as SoundModule from 'react-native-sound';

const PAYMENT_SUCCESS_SOUND = require('../assets/ring/ordersConfims.mp3');

const Sound =
  typeof SoundModule?.default === 'function'
    ? SoundModule.default
    : typeof SoundModule === 'function'
      ? SoundModule
      : null;

const setAudioCategory = () => {
  if (typeof Sound?.setCategory === 'function') {
    try {
      Sound.setCategory('Playback');
    } catch (error) {
      console.log('Sound category setup unavailable:', error?.message || error);
    }
  }
};

setAudioCategory();

export default function usePaymentSuccessSound(enabled, dedupeKey) {
  const hasPlayedRef = useRef(false);
  const playedKeyRef = useRef('');
  const soundRef = useRef(null);

  useEffect(() => {
    const key = dedupeKey ? String(dedupeKey) : 'payment-success';
    if (!enabled || hasPlayedRef.current || playedKeyRef.current === key) {
      return;
    }

    let mounted = true;
    playedKeyRef.current = key;

    if (typeof Sound !== 'function') {
      console.log('Bundled success sound is unavailable in this build.');
      playedKeyRef.current = '';
      hasPlayedRef.current = false;
      return;
    }

    let sound;
    try {
      sound = new Sound(PAYMENT_SUCCESS_SOUND, error => {
        if (error) {
          console.log('Sound loading error:', error);
          if (mounted) {
            playedKeyRef.current = '';
            hasPlayedRef.current = false;
          }
          return;
        }

        if (!mounted) {
          sound.release();
          return;
        }

        hasPlayedRef.current = true;
        soundRef.current = sound;

        if (typeof sound.setVolume === 'function') {
          sound.setVolume(0.8);
        }

        if (typeof sound.play !== 'function') {
          hasPlayedRef.current = false;
          playedKeyRef.current = '';
          return;
        }

        sound.play(success => {
          console.log('Sound playback success:', success);

          sound.release();
          soundRef.current = null;

          if (!success) {
            hasPlayedRef.current = false;
            playedKeyRef.current = '';
          }
        });
      });
    } catch (error) {
      console.log('Sound playback unavailable:', error?.message || error);
      playedKeyRef.current = '';
      hasPlayedRef.current = false;
      return;
    }

    return () => {
      mounted = false;

      soundRef.current?.stop();
      soundRef.current?.release();
      soundRef.current = null;
    };
  }, [dedupeKey, enabled]);
}

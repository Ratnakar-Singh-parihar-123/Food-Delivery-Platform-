import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import Sound from 'react-native-sound';

const PAYMENT_SUCCESS_SOUND = require('../assets/ring/ordersConfims.mp3');

Sound.setCategory('Playback');

export default function usePaymentSuccessSound(enabled) {
  const hasPlayedRef = useRef(false);
  const soundRef = useRef(null);

  useEffect(() => {
    if (!enabled || hasPlayedRef.current) return;

    let mounted = true;

    const sound = new Sound(PAYMENT_SUCCESS_SOUND, error => {
      if (error) {
        console.log('Sound loading error:', error);
        return;
      }

      if (!mounted) {
        sound.release();
        return;
      }

      hasPlayedRef.current = true;
      soundRef.current = sound;

      sound.setVolume(0.8);

      sound.play(success => {
        console.log('Sound playback success:', success);

        sound.release();
        soundRef.current = null;

        if (!success) {
          hasPlayedRef.current = false;
        }
      });
    });

    return () => {
      mounted = false;

      soundRef.current?.stop();
      soundRef.current?.release();
      soundRef.current = null;
    };
  }, [enabled]);
}

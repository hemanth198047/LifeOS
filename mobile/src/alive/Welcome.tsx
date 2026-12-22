/** A short, warm "well done" for the person as the app opens. Goes away by itself; a tap closes it sooner. */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Image, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '../ui/paper';
import { useTokens } from '../ui/kit';
import { useOnline } from '../online';
import { useExperience } from '../experience';

export const PRAISE = [
  'You showed up today. That already counts.', 'It takes a thoughtful person to plan their own day. Well done.', 'You are doing better than you think.',
  'Your effort matters, even the small steps.', 'You care about your time, and it shows.', 'Great to see you. You bring good energy.',
  'Every time you open this, you choose to grow.', 'You have handled hard days before. You can handle this one.', 'Curious, capable and still going. That is you.',
  'Small wins add up, and you are collecting them.', 'You are worth the time you give yourself.', 'Proud of you for starting.',
];
export const pickPraise = (r = Math.random()) => PRAISE[Math.floor(r * PRAISE.length) % PRAISE.length];

export function Welcome() {
  const k = useTokens(); const { motion } = useExperience(); const [line] = useState(() => pickPraise()); const [open, setOpen] = useState(true); const fade = useRef(new Animated.Value(1)).current;
  const close = () => { if (motion === 'off') return setOpen(false); Animated.timing(fade, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => setOpen(false)); };
  useEffect(() => { const t = setTimeout(close, 3000); return () => clearTimeout(t); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  // This screen sits outside the navigator, so it must not use useGet (which needs navigation): that crashed the app on start.
  const o = useOnline(); const [me, setMe] = useState<any>(null);
  useEffect(() => { if (o.ready) o.get('/me').then(setMe).catch(() => {}); }, [o.ready]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;
  const name = me?.display_name;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade, zIndex: 100, elevation: 30 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${line} Tap to continue.`} onPress={close} style={{ flex: 1 }}>
        <LinearGradient colors={(k.dark ? ['#1B1C2B', '#12131C'] : ['#FFFFFF', k.soft(0.18)]) as any} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 18 }}>
          <Image source={require('../../assets/splash-icon.png')} style={{ width: 160, height: 160 }} resizeMode="contain" />
          <View accessibilityLiveRegion="polite" style={{ gap: 10, alignItems: 'center' }}>
            <Text style={{ fontSize: 24, fontWeight: '800', color: k.ink, textAlign: 'center' }}>{name ? `Welcome, ${name}!` : 'Welcome!'}</Text>
            <Text style={{ fontSize: 17, lineHeight: 25, color: k.muted, textAlign: 'center' }}>{line}</Text>
          </View>
        </LinearGradient>
      </Pressable>
    </Animated.View>
  );
}

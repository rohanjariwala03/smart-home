import { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { useWeather } from '@/components/weather';
import { Colors } from '@/constants/theme';
import { useHA } from '@/ha';

type Phase = 'dawn' | 'day' | 'dusk' | 'night';
const HEIGHT = 320;

// Two sky colours per phase, top then horizon, fading into the screen's background. Light mode gets pastels so the
// black title stays readable.
const SKIES: Record<'dark' | 'light', Record<Phase, [string, string]>> = {
  dark: {
    dawn: ['#2E3A6E', '#A9666A'],
    day: ['#1D5AA3', '#3B86CE'],
    dusk: ['#3A2A5C', '#C9683A'],
    night: ['#0A1238', '#18245A'],
  },
  light: {
    dawn: ['#C9CDEB', '#F5C9B3'],
    day: ['#9FCBF3', '#CFE5F8'],
    dusk: ['#D8C3E6', '#F5B48E'],
    night: ['#B5BEE3', '#D3D8EE'],
  },
};

/** Where the sun is, from Home Assistant's sun: low and rising is dawn, low and setting dusk. By the clock without it. */
function usePhase(): Phase {
  const sun = useHA().entities['sun.sun']?.attributes;
  if (sun?.elevation == null) {
    const h = new Date().getHours();
    return h < 6 || h >= 21 ? 'night' : h < 8 ? 'dawn' : h >= 18 ? 'dusk' : 'day';
  }
  const e = sun.elevation as number;
  return e >= 6 ? 'day' : e < -6 ? 'night' : sun.rising ? 'dawn' : 'dusk';
}

/** The sky behind Home's greeting: its colour follows the sun, with rain or snow falling when the weather has some. */
export function Sky() {
  const scheme = useColorScheme() === 'light' ? 'light' : 'dark';
  const phase = usePhase();
  const { weather } = useWeather();
  const [top, horizon] = SKIES[scheme][phase];
  const fall = /snow/.test(weather?.state ?? '') ? 'snow' : /rain|pouring|hail/.test(weather?.state ?? '') ? 'rain' : undefined;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.sky}>
      <View
        style={[
          StyleSheet.absoluteFill,
          { experimental_backgroundImage: `linear-gradient(180deg, ${top} 0%, ${horizon} 55%, ${Colors[scheme].background} 100%)` },
        ]}
      />
      {phase === 'night' && scheme === 'dark' && <Stars />}
      {fall && <Falling kind={fall} />}
    </View>
  );
}

// ponytail: fixed pseudo-random layouts (same every launch); fine for decoration.
const spots = (n: number, seed: number) =>
  Array.from({ length: n }, (_, i) => {
    const r = (k: number) => ((Math.sin((i + 1) * 12.9898 * k + seed) * 43758.5453) % 1 + 1) % 1;
    return { x: r(1), y: r(2), s: r(3), d: r(4) };
  });

function Stars() {
  const { width } = useWindowDimensions();
  const stars = useMemo(() => spots(28, 1), []);
  return stars.map((p, i) => (
    <View
      key={i}
      style={[styles.star, { left: p.x * width, top: p.y * HEIGHT * 0.6, opacity: 0.3 + p.s * 0.5, width: 1.5 + p.s, height: 1.5 + p.s }]}
    />
  ));
}

function Falling({ kind }: { kind: 'rain' | 'snow' }) {
  const still = useReducedMotion();
  const drops = useMemo(() => spots(kind === 'rain' ? 26 : 22, 7), [kind]);
  if (still) return null;
  return drops.map((p, i) => <Drop key={i} kind={kind} x={p.x} delay={p.d} size={p.s} />);
}

function Drop({ kind, x, delay, size }: { kind: 'rain' | 'snow'; x: number; delay: number; size: number }) {
  const { width } = useWindowDimensions();
  const t = useSharedValue(0);
  const ms = kind === 'rain' ? 900 + size * 500 : 5000 + size * 3000;
  useEffect(() => {
    t.set(withDelay(delay * ms, withRepeat(withTiming(1, { duration: ms, easing: Easing.linear }), -1)));
  }, [t, ms, delay]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: -20 + t.value * (HEIGHT + 20) }, { translateX: kind === 'snow' ? Math.sin(t.value * 6.28) * 8 : -t.value * 12 }],
    opacity: 1 - t.value,
  }));
  return <Animated.View style={[kind === 'rain' ? styles.rain : styles.snow, { left: x * width }, kind === 'snow' && { width: 3 + size * 3, height: 3 + size * 3 }, style]} />;
}

const styles = StyleSheet.create({
  sky: { position: 'absolute', top: 0, left: 0, right: 0, height: HEIGHT, overflow: 'hidden' },
  star: { position: 'absolute', borderRadius: 2, backgroundColor: '#FFFFFF' },
  rain: { position: 'absolute', top: 0, width: 1.5, height: 14, borderRadius: 1, backgroundColor: 'rgba(200,220,255,0.55)' },
  snow: { position: 'absolute', top: 0, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.8)' },
});

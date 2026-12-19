// expo-glass-effect for the Mac app: no Liquid Glass in a web view, so callers take their plain fallback.
import { View } from 'react-native';

export const GlassView = View;
export const GlassContainer = View;
export const isLiquidGlassAvailable = () => false;
export const isGlassEffectAPIAvailable = () => false;

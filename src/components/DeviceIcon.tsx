import { SymbolView } from 'expo-symbols';
import { Text } from 'react-native';

type DeviceIconProps = {
  name: string;
  fallback: string;
  size?: number;
  color?: string;
};

const deviceSymbols: Record<string, { ios: string; android: string; web: string }> = {
  tv: { ios: 'tv', android: 'tv', web: 'tv' },
  refrigerator: { ios: 'snowflake', android: 'kitchen', web: 'kitchen' },
  washer: { ios: 'washer', android: 'local_laundry_service', web: 'local_laundry_service' },
  microwave: { ios: 'microwave', android: 'microwave', web: 'microwave' },
  speaker: { ios: 'hifispeaker', android: 'speaker', web: 'speaker' },
  laptop: { ios: 'laptopcomputer', android: 'laptop', web: 'laptop' },
};

export function DeviceIcon({
  name,
  fallback,
  size = 30,
  color = '#168DDF',
}: DeviceIconProps) {
  const symbol = deviceSymbols[name] ?? deviceSymbols.tv;

  return (
    <SymbolView
      name={symbol as never}
      tintColor={color}
      size={size}
      fallback={<Text style={{ fontSize: size }}>{fallback}</Text>}
    />
  );
}

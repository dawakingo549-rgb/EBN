import { useRef, useState } from 'react';
import {
  Animated,
  Pressable as NativePressable,
  type PressableProps,
} from 'react-native';

const MotionPressable = Animated.createAnimatedComponent(NativePressable);

/** Shared tactile feedback for every app button and tappable card. */
export function AnimatedPressable({ onPressIn, onPressOut, style, ...props }: PressableProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const [isPressed, setIsPressed] = useState(false);
  const baseStyle = typeof style === 'function' ? style({ pressed: isPressed, hovered: false }) : style;

  function animateScale(toValue: number) {
    Animated.spring(scale, {
      toValue,
      speed: 32,
      bounciness: 4,
      useNativeDriver: true,
    }).start();
  }

  return (
    <MotionPressable
      {...props}
      onPressIn={(event) => {
        setIsPressed(true);
        animateScale(0.965);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setIsPressed(false);
        animateScale(1);
        onPressOut?.(event);
      }}
      style={[baseStyle, { transform: [{ scale }] }]}
    />
  );
}

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

/**
 * How Moonday moves. Every movement has a job: a press says the tap was felt, Today arrives in reading
 * order (the date, the week, the dial, then Log period), and logging a period is the one big moment.
 * Springs for what a finger touches, easing for what the app does on its own. With Reduce Motion on,
 * nothing travels or scales: things only fade.
 */
export const MOTION = {
  /** between elements that arrive together, so one leads and the rest follow */
  stagger: 60,
  /** an arrival */
  enter: 260,
  /** a leaving is about two thirds of an arrival */
  exit: 180,
  /** how far things travel as they arrive */
  travel: 12,
  /** a pressed button */
  pressScale: 0.96,
} as const;

/** The native driver does not exist on the web. */
export const NATIVE = Platform.OS !== 'web';

let reduceNow = false;
const listeners = new Set<(r: boolean) => void>();
const setReduce = (r: boolean) => {
  reduceNow = r;
  listeners.forEach((l) => l(r));
};
AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => {});
try {
  AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
} catch {
  // not every platform reports changes; the value read at launch still applies
}

/** Whether the phone asks for less motion. Follows the setting while the app is open. */
export function useReduceMotion() {
  const [reduce, set] = useState(reduceNow);
  useEffect(() => {
    listeners.add(set);
    set(reduceNow);
    return () => {
      listeners.delete(set);
    };
  }, []);
  return reduce;
}

/** Fades and rises into place when it first appears, `order` steps after the first element. */
export function Rise({ order = 0, children, style }: { order?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1,
      duration: reduce ? 150 : MOTION.enter,
      delay: order * MOTION.stagger,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: NATIVE,
    }).start();
    // only on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [reduce ? 0 : MOTION.travel, 0] });
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

/**
 * Settles into place each time `moment` changes, such as today being logged as a period day:
 * a short spring up from slightly smaller. Not on the first render.
 */
export function Settle({ moment, children, style }: { moment: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    v.setValue(0);
    if (reduce) Animated.timing(v, { toValue: 1, duration: 150, useNativeDriver: NATIVE }).start();
    else Animated.spring(v, { toValue: 1, stiffness: 320, damping: 16, mass: 1, useNativeDriver: NATIVE }).start();
  }, [moment, reduce, v]);
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [reduce ? 1 : 0.94, 1] });
  const opacity = reduce ? v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) : 1;
  return <Animated.View style={[style, { opacity, transform: [{ scale }] }]}>{children}</Animated.View>;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * A Pressable that answers the finger at once: it springs down when pressed and back when let go,
 * carrying on from wherever it is if pressed again mid way. `dim` is how far it fades while pressed.
 */
export function Tap({ style, dim = 0.85, onPressIn, onPressOut, ...rest }: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; dim?: number }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  const to = (x: number) =>
    Animated.spring(v, x === 1
      ? { toValue: 1, stiffness: 900, damping: 50, mass: 1, useNativeDriver: NATIVE }
      : { toValue: 0, stiffness: 500, damping: 22, mass: 1, useNativeDriver: NATIVE }).start();
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [1, reduce ? 1 : MOTION.pressScale], extrapolate: 'clamp' });
  const opacity = v.interpolate({ inputRange: [0, 1], outputRange: [1, dim], extrapolate: 'clamp' });
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        to(1);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        to(0);
        onPressOut?.(e);
      }}
      style={[style, { opacity, transform: [{ scale }] }]}
    />
  );
}

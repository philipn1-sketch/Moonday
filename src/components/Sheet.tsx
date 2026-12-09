import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, PanResponder, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { t } from '../i18n';
import { MOTION, NATIVE, useReduceMotion } from './motion';

/**
 * A sheet from the bottom edge. It springs up when opened, leaves faster than it came, and can be
 * dragged down to close: it follows the finger, and a quick flick carries its speed into the close.
 */
export function Sheet({ visible, onClose, shade, style, children }: {
  visible: boolean;
  onClose: () => void;
  shade: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const reduce = useReduceMotion();
  const [shown, setShown] = useState(visible);
  const [height, setHeight] = useState(420);
  const heightRef = useRef(height);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  const open = useRef(new Animated.Value(0)).current; // 0 closed, 1 open
  const drag = useRef(new Animated.Value(0)).current; // how far the finger has pulled it down

  useEffect(() => {
    if (visible) {
      setShown(true);
      drag.setValue(0);
      if (reduce) Animated.timing(open, { toValue: 1, duration: 150, useNativeDriver: NATIVE }).start();
      else Animated.spring(open, { toValue: 1, stiffness: 380, damping: 34, mass: 1, useNativeDriver: NATIVE }).start();
    } else {
      Animated.timing(open, { toValue: 0, duration: reduce ? 120 : MOTION.exit, easing: Easing.in(Easing.cubic), useNativeDriver: NATIVE })
        .start(({ finished }) => finished && setShown(false));
    }
  }, [visible, reduce, open, drag]);

  const pan = useRef(
    PanResponder.create({
      // only a clear downward pull; taps go to the buttons inside
      onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        const h = heightRef.current;
        if (g.dy > h * 0.3 || g.vy > 0.8) {
          // keep the flick's speed: the sheet carries on down at the pace the finger left it
          Animated.spring(drag, { toValue: h, velocity: g.vy, stiffness: 300, damping: 40, mass: 1, overshootClamping: true, useNativeDriver: NATIVE })
            .start(() => {
              setShown(false);
              open.setValue(0);
              drag.setValue(0);
            });
          onCloseRef.current();
        } else {
          Animated.spring(drag, { toValue: 0, velocity: g.vy, stiffness: 500, damping: 30, mass: 1, useNativeDriver: NATIVE }).start();
        }
      },
    }),
  ).current;

  const rise = open.interpolate({ inputRange: [0, 1], outputRange: [reduce ? 0 : height, 0] });
  const pull = drag.interpolate({ inputRange: [0, height], outputRange: [0, height], extrapolateLeft: 'clamp' });
  return (
    <Modal visible={shown} transparent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: open }]}>
        <Pressable style={[styles.shade, { backgroundColor: shade }]} onPress={onClose} accessibilityLabel={t('Close')} />
      </Animated.View>
      <View style={styles.bottom} pointerEvents="box-none">
        <Animated.View
          {...pan.panHandlers}
          onLayout={(e) => {
            heightRef.current = e.nativeEvent.layout.height;
            setHeight(e.nativeEvent.layout.height);
          }}
          style={[style, { opacity: reduce ? open : 1, transform: [{ translateY: Animated.add(rise, pull) }] }]}
        >
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  shade: { flex: 1 },
  bottom: { flex: 1, justifyContent: 'flex-end' },
});

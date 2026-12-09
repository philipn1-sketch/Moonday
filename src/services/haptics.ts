import * as Haptics from 'expo-haptics';

/** The one firmer feel, kept for a period being logged, so it means something when it comes. */
export const locked = () => {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
};

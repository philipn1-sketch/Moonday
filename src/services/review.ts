import * as StoreReview from 'expo-store-review';
import { Linking } from 'react-native';

const APPLE_ID = '6833116428';

/** Asks the App Store to show its own rating prompt. It may choose not to. */
export async function askForReview(): Promise<void> {
  if (await StoreReview.isAvailableAsync()) await StoreReview.requestReview();
}

/** Opens Moonday's page in the App Store, on the write a review screen. */
export async function openStoreForReview(): Promise<void> {
  await Linking.openURL(`https://apps.apple.com/app/id${APPLE_ID}?action=write-review`);
}

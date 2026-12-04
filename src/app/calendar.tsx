import { View } from 'react-native';

import { MonthView } from '../components/MonthView';
import { TabBar } from '../components/TabBar';
import { Screen, SnackbarSlot } from '../components/ui';
import { space } from '../theme';

/** The Calendar tab: a month at a time. */
export default function Calendar() {
  return (
    <Screen>
      <MonthView />
      <View style={{ paddingHorizontal: space.side }}><SnackbarSlot /></View>
      <TabBar current="calendar" />
    </Screen>
  );
}

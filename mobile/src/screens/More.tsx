import React from 'react';
import { ScrollView, View } from 'react-native';
import { Appbar, List } from 'react-native-paper';
import { useApp, useLive } from '../app';
import { col } from '../core/store';

export function MoreScreen({ navigation }: any) {
  const { signedIn } = useApp(); const inbox = useLive((s) => s.count('inbox_items', `${col('status')} = 'pending'`)) ?? 0;
  const row = (title: string, icon: string, to: string, desc?: string) => <List.Item title={title} description={desc} left={(p) => <List.Icon {...p} icon={icon} />} right={(p) => <List.Icon {...p} icon="chevron-right" />} onPress={() => navigation.navigate(to)} />;
  return (
    <View style={{ flex: 1 }}>
      <Appbar.Header><Appbar.Content title="More" /></Appbar.Header>
      <ScrollView>
        {row('Inbox', 'inbox', 'Inbox', inbox ? `${inbox} to sort` : undefined)}
        {row('Goals (why)', 'flag-outline', 'Goals')}
        {row('People (who)', 'account-multiple-outline', 'People')}
        {row('Places (where)', 'map-marker-outline', 'Places')}
        {row('Settings and sync', 'cloud-sync-outline', 'Settings', signedIn ? 'Connected' : 'Not connected: works offline')}
      </ScrollView>
    </View>
  );
}

import { StyleSheet, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { List } from 'react-native-paper';
import { useAuth } from '../../src/hooks/useAuth';

interface MenuItem {
  key: string;
  title: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  href: Href;
  ownerOnly?: boolean;
}

const MENU_ITEMS: MenuItem[] = [
  { key: 'milk-packs', title: 'Milk Packs', icon: 'cup-outline', href: '/milk-packs' },
  { key: 'extra-milk', title: 'Extra Milk', icon: 'cup-water', href: '/extra-milk' },
  { key: 'billing', title: 'Billing', icon: 'receipt', href: '/billing', ownerOnly: true },
  { key: 'payments', title: 'Payments', icon: 'cash-multiple', href: '/payments', ownerOnly: true },
  { key: 'outstanding', title: 'Outstanding', icon: 'alert-circle-outline', href: '/outstanding' },
  { key: 'reports', title: 'Reports', icon: 'chart-bar', href: '/reports' },
  { key: 'settings', title: 'Settings', icon: 'cog-outline', href: '/settings', ownerOnly: true },
];

export default function MoreScreen() {
  const router = useRouter();
  const { isDeliveryStaff } = useAuth();

  const items = MENU_ITEMS.filter((item) => !(item.ownerOnly && isDeliveryStaff));

  return (
    <View style={styles.container}>
      <List.Section>
        {items.map((item) => (
          <List.Item
            key={item.key}
            title={item.title}
            left={(props) => <List.Icon {...props} icon={item.icon} />}
            right={(props) => <List.Icon {...props} icon="chevron-right" />}
            onPress={() => router.push(item.href)}
          />
        ))}
      </List.Section>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});

import { View } from 'react-native';
import { EmptyState } from '../../../src/components/EmptyState';

export default function DeliveryDetailScreen() {
  return (
    <View style={{ flex: 1 }}>
      <EmptyState
        icon="truck-delivery-outline"
        title="Delivery detail coming soon"
        description="Delivery status and quantities will be editable here."
      />
    </View>
  );
}

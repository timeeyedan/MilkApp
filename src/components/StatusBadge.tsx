import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

export type StatusVariant = 'success' | 'warning' | 'error' | 'neutral';

interface StatusBadgeProps {
  label: string;
  variant: StatusVariant;
}

const VARIANT_STYLES: Record<StatusVariant, { background: string; text: string }> = {
  success: { background: '#DFF5EB', text: '#146B4F' },
  warning: { background: '#FFF1D6', text: '#8A5A00' },
  error: { background: '#FBE4E2', text: '#8C1D14' },
  neutral: { background: '#E7EBEA', text: '#3A4442' },
};

export function StatusBadge({ label, variant }: StatusBadgeProps) {
  const variantStyle = VARIANT_STYLES[variant];

  return (
    <View style={[styles.badge, { backgroundColor: variantStyle.background }]}>
      <Text variant="labelMedium" style={{ color: variantStyle.text }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
});

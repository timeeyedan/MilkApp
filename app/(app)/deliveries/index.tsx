import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, SectionList, StyleSheet, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { addDays, parseISO, subDays } from 'date-fns';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Button, Chip, IconButton, Modal, Portal, SegmentedButtons, Snackbar, Text, TextInput } from 'react-native-paper';
import { useAuth } from '../../../src/hooks/useAuth';
import { useDeliveryStore } from '../../../src/stores/deliveryStore';
import { useToastStore } from '../../../src/stores/toastStore';
import type { DeliveryWithRelations } from '../../../src/services/deliveries.service';
import { StatusBadge, type StatusVariant } from '../../../src/components/StatusBadge';
import { EmptyState } from '../../../src/components/EmptyState';
import { LoadingScreen } from '../../../src/components/LoadingScreen';
import { ConfirmDialog } from '../../../src/components/ConfirmDialog';
import { colors } from '../../../src/constants/colors';
import { formatDate, toISODateString } from '../../../src/utils/date';
import type { DeliveryStatus } from '../../../src/types';

type PeriodFilter = 'all' | 'morning' | 'evening';

const STATUS_LABEL: Record<DeliveryStatus, string> = {
  pending: 'Pending',
  delivered: 'Delivered',
  not_delivered: 'Not Delivered',
  holiday: 'Holiday',
  cancelled: 'Cancelled',
};

const STATUS_VARIANT: Record<DeliveryStatus, StatusVariant> = {
  pending: 'warning',
  delivered: 'success',
  not_delivered: 'error',
  holiday: 'neutral',
  cancelled: 'neutral',
};

const TAP_CYCLE: DeliveryStatus[] = ['pending', 'delivered', 'not_delivered'];
const STATUS_OPTIONS: DeliveryStatus[] = ['pending', 'delivered', 'not_delivered', 'holiday', 'cancelled'];

function nextTapStatus(current: DeliveryStatus): DeliveryStatus {
  if (current === 'holiday' || current === 'cancelled') return 'pending';
  const index = TAP_CYCLE.indexOf(current);
  return TAP_CYCLE[(index + 1) % TAP_CYCLE.length];
}

interface DeliveryCardProps {
  delivery: DeliveryWithRelations;
  onPress: (delivery: DeliveryWithRelations) => void;
  onLongPress: (delivery: DeliveryWithRelations) => void;
}

const DeliveryCard = memo(function DeliveryCard({ delivery, onPress, onLongPress }: DeliveryCardProps) {
  return (
    <Pressable
      onPress={() => onPress(delivery)}
      onLongPress={() => onLongPress(delivery)}
      style={({ pressed }) => [
        styles.card,
        delivery.is_morning ? styles.cardMorning : styles.cardEvening,
        pressed ? styles.cardPressed : null,
      ]}
    >
      <MaterialCommunityIcons
        name={delivery.is_morning ? 'white-balance-sunny' : 'weather-night'}
        size={24}
        color={delivery.is_morning ? colors.warning : '#4C5DBB'}
        style={styles.cardIcon}
      />
      <View style={styles.cardInfo}>
        <Text variant="titleSmall">{delivery.customer.name}</Text>
        <Text variant="bodySmall" style={styles.muted}>
          {delivery.customer.area ?? '—'}
        </Text>
        <Text variant="bodySmall" style={styles.muted}>
          {delivery.milk_pack.brand_name} {delivery.milk_pack.pack_name} × {delivery.quantity}
        </Text>
      </View>
      <StatusBadge label={STATUS_LABEL[delivery.status]} variant={STATUS_VARIANT[delivery.status]} />
    </Pressable>
  );
});

export default function DeliveriesScreen() {
  const { user, isOwner } = useAuth();
  const {
    selectedDate,
    deliveries,
    stats,
    isLoading,
    isGenerating,
    error,
    setDate,
    fetchDeliveries,
    generateDeliveries,
    updateStatus,
  } = useDeliveryStore();
  const showToast = useToastStore((state) => state.show);
  const toastMessage = useToastStore((state) => state.message);
  const clearToast = useToastStore((state) => state.clear);

  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('all');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [sheetDelivery, setSheetDelivery] = useState<DeliveryWithRelations | null>(null);
  const [sheetStatus, setSheetStatus] = useState<DeliveryStatus>('pending');
  const [sheetNotes, setSheetNotes] = useState('');
  const [isSavingSheet, setIsSavingSheet] = useState(false);
  const [isGenerateConfirmVisible, setIsGenerateConfirmVisible] = useState(false);

  useEffect(() => {
    fetchDeliveries();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedDateObj = useMemo(() => parseISO(selectedDate), [selectedDate]);
  const isToday = selectedDate === toISODateString(new Date());

  const openStatusSheet = useCallback((delivery: DeliveryWithRelations, initialStatus: DeliveryStatus) => {
    setSheetDelivery(delivery);
    setSheetStatus(initialStatus);
    setSheetNotes(delivery.notes ?? '');
  }, []);

  const closeStatusSheet = useCallback(() => {
    setSheetDelivery(null);
  }, []);

  const handleCardPress = useCallback(
    async (delivery: DeliveryWithRelations) => {
      const target = nextTapStatus(delivery.status);

      if (target === 'not_delivered') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        openStatusSheet(delivery, 'not_delivered');
        return;
      }

      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      try {
        await updateStatus(delivery.id, target, user?.id);
      } catch {
        // error already surfaced via store.error / inline banner
      }
    },
    [openStatusSheet, updateStatus, user?.id]
  );

  const handleCardLongPress = useCallback(
    (delivery: DeliveryWithRelations) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      openStatusSheet(delivery, delivery.status);
    },
    [openStatusSheet]
  );

  const handleSaveSheet = async () => {
    if (!sheetDelivery) return;
    setIsSavingSheet(true);
    try {
      await updateStatus(sheetDelivery.id, sheetStatus, user?.id, sheetNotes || undefined);
      closeStatusSheet();
    } catch {
      // error already surfaced via store.error / inline banner
    } finally {
      setIsSavingSheet(false);
    }
  };

  const handleGenerate = async () => {
    setIsGenerateConfirmVisible(false);
    try {
      const count = await generateDeliveries();
      showToast(count > 0 ? `Generated ${count} deliveries` : 'No new deliveries to generate');
    } catch {
      // error already surfaced via store.error / inline banner
    }
  };

  const filteredDeliveries = useMemo(() => {
    if (periodFilter === 'all') return deliveries;
    return deliveries.filter((delivery) =>
      periodFilter === 'morning' ? delivery.is_morning : !delivery.is_morning
    );
  }, [deliveries, periodFilter]);

  const sections = useMemo(() => {
    const byArea = new Map<string, DeliveryWithRelations[]>();
    for (const delivery of filteredDeliveries) {
      const area = delivery.customer.area ?? 'Other';
      const bucket = byArea.get(area);
      if (bucket) bucket.push(delivery);
      else byArea.set(area, [delivery]);
    }
    return Array.from(byArea.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([area, data]) => ({
        title: area,
        data: [...data].sort((a, b) => a.customer.name.localeCompare(b.customer.name)),
      }));
  }, [filteredDeliveries]);

  if (isLoading && deliveries.length === 0) {
    return <LoadingScreen message="Loading deliveries..." />;
  }

  return (
    <View style={styles.container}>
      <View style={styles.dateBar}>
        <IconButton icon="chevron-left" onPress={() => setDate(toISODateString(subDays(selectedDateObj, 1)))} />
        <Button mode="outlined" onPress={() => setShowDatePicker(true)} style={styles.dateButton}>
          {isToday ? `Today · ${formatDate(selectedDateObj)}` : formatDate(selectedDateObj)}
        </Button>
        <IconButton icon="chevron-right" onPress={() => setDate(toISODateString(addDays(selectedDateObj, 1)))} />
      </View>

      {showDatePicker ? (
        <DateTimePicker
          value={selectedDateObj}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          onChange={(_event, date) => {
            setShowDatePicker(Platform.OS === 'ios');
            if (date) setDate(toISODateString(date));
          }}
        />
      ) : null}

      <View style={styles.statsBar}>
        <Text style={[styles.statText, { color: colors.paid }]}>{stats.delivered} Delivered</Text>
        <Text style={styles.statDivider}>|</Text>
        <Text style={[styles.statText, { color: colors.warning }]}>{stats.pending} Pending</Text>
        <Text style={styles.statDivider}>|</Text>
        <Text style={[styles.statText, { color: colors.error }]}>{stats.notDelivered} Not Delivered</Text>
      </View>
      {stats.holiday > 0 || stats.cancelled > 0 ? (
        <Text style={styles.secondaryStats}>
          {stats.holiday} Holiday · {stats.cancelled} Cancelled
        </Text>
      ) : null}

      {isOwner && !isLoading && deliveries.length === 0 ? (
        <Button
          mode="contained"
          icon="calendar-plus"
          onPress={() => setIsGenerateConfirmVisible(true)}
          loading={isGenerating}
          disabled={isGenerating}
          style={styles.generateButton}
        >
          {isToday ? "Generate Today's Deliveries" : `Generate Deliveries for ${formatDate(selectedDateObj)}`}
        </Button>
      ) : null}

      <ConfirmDialog
        visible={isGenerateConfirmVisible}
        title="Generate Deliveries"
        message={`Create delivery records for every active subscription for ${formatDate(selectedDateObj)}? This can be run safely more than once — existing records for this day are left untouched.`}
        confirmLabel="Generate"
        onDismiss={() => setIsGenerateConfirmVisible(false)}
        onConfirm={handleGenerate}
      />

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <SegmentedButtons
        value={periodFilter}
        onValueChange={(value) => setPeriodFilter(value as PeriodFilter)}
        style={styles.segmented}
        buttons={[
          { value: 'morning', label: 'Morning' },
          { value: 'evening', label: 'Evening' },
          { value: 'all', label: 'All' },
        ]}
      />

      {sections.length === 0 ? (
        <EmptyState
          icon="truck-delivery-outline"
          title="No deliveries for this day"
          description={
            isOwner
              ? "Use 'Generate' above to create today's delivery list from active subscriptions."
              : 'Check back once deliveries have been generated for this day.'
          }
        />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          renderSectionHeader={({ section }) => (
            <View style={styles.sectionHeader}>
              <Text variant="titleSmall">{section.title}</Text>
            </View>
          )}
          renderItem={({ item }) => (
            <DeliveryCard delivery={item} onPress={handleCardPress} onLongPress={handleCardLongPress} />
          )}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          contentContainerStyle={styles.listContent}
          stickySectionHeadersEnabled
          refreshing={isLoading}
          onRefresh={fetchDeliveries}
        />
      )}

      <Portal>
        <Modal
          visible={sheetDelivery !== null}
          onDismiss={closeStatusSheet}
          contentContainerStyle={styles.sheet}
          style={styles.sheetWrapper}
        >
          {sheetDelivery ? (
            <View>
              <Text variant="titleMedium">{sheetDelivery.customer.name}</Text>
              <Text variant="bodySmall" style={styles.muted}>
                {sheetDelivery.milk_pack.brand_name} {sheetDelivery.milk_pack.pack_name} ·{' '}
                {sheetDelivery.is_morning ? 'Morning' : 'Evening'}
              </Text>

              <View style={styles.sheetOptions}>
                {STATUS_OPTIONS.map((status) => (
                  <Chip
                    key={status}
                    selected={sheetStatus === status}
                    onPress={() => setSheetStatus(status)}
                    style={styles.sheetChip}
                  >
                    {STATUS_LABEL[status]}
                  </Chip>
                ))}
              </View>

              <TextInput
                label="Notes / reason (optional)"
                mode="outlined"
                multiline
                value={sheetNotes}
                onChangeText={setSheetNotes}
                style={styles.sheetNotes}
              />

              <View style={styles.sheetActions}>
                <Button mode="text" onPress={closeStatusSheet} disabled={isSavingSheet}>
                  Cancel
                </Button>
                <Button mode="contained" onPress={handleSaveSheet} loading={isSavingSheet} disabled={isSavingSheet}>
                  Save
                </Button>
              </View>
            </View>
          ) : null}
        </Modal>
      </Portal>

      <Snackbar visible={toastMessage !== null} onDismiss={clearToast} duration={3000}>
        {toastMessage}
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  dateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 8,
  },
  dateButton: {
    minWidth: 180,
  },
  statsBar: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
  },
  statText: {
    fontWeight: '600',
  },
  statDivider: {
    opacity: 0.4,
  },
  secondaryStats: {
    textAlign: 'center',
    opacity: 0.6,
    marginBottom: 4,
  },
  generateButton: {
    marginHorizontal: 16,
    marginBottom: 8,
  },
  errorText: {
    color: colors.error,
    textAlign: 'center',
    marginBottom: 4,
  },
  segmented: {
    marginHorizontal: 16,
    marginBottom: 8,
  },
  listContent: {
    paddingBottom: 96,
  },
  sectionHeader: {
    backgroundColor: colors.background,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  separator: {
    height: 8,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 76,
    marginHorizontal: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderLeftWidth: 4,
    gap: 12,
  },
  cardMorning: {
    borderLeftColor: colors.warning,
  },
  cardEvening: {
    borderLeftColor: '#4C5DBB',
  },
  cardPressed: {
    opacity: 0.6,
  },
  cardIcon: {
    width: 24,
  },
  cardInfo: {
    flex: 1,
    gap: 2,
  },
  muted: {
    opacity: 0.7,
  },
  sheetWrapper: {
    justifyContent: 'flex-end',
    margin: 0,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    gap: 12,
  },
  sheetOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  sheetChip: {
    marginBottom: 4,
  },
  sheetNotes: {
    marginTop: 4,
  },
  sheetActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
});

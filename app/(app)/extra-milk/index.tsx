import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Platform, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Button, Card, FAB, IconButton, Menu, Snackbar, Text } from 'react-native-paper';
import { useAuth } from '../../../src/hooks/useAuth';
import * as extraMilkService from '../../../src/services/extraMilk.service';
import type { ExtraMilkWithRelations } from '../../../src/services/extraMilk.service';
import { useToastStore } from '../../../src/stores/toastStore';
import { CurrencyText } from '../../../src/components/CurrencyText';
import { EmptyState } from '../../../src/components/EmptyState';
import { LoadingScreen } from '../../../src/components/LoadingScreen';
import { ErrorView } from '../../../src/components/ErrorView';
import { ConfirmDialog } from '../../../src/components/ConfirmDialog';
import { colors } from '../../../src/constants/colors';
import { formatDate, toISODateString } from '../../../src/utils/date';

export default function ExtraMilkScreen() {
  const router = useRouter();
  const { isOwner } = useAuth();
  const toastMessage = useToastStore((state) => state.message);
  const clearToast = useToastStore((state) => state.clear);
  const showToast = useToastStore((state) => state.show);

  const [selectedDate, setSelectedDate] = useState(() => toISODateString(new Date()));
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [entries, setEntries] = useState<ExtraMilkWithRelations[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [menuTargetId, setMenuTargetId] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await extraMilkService.getByDate(selectedDate);
      setEntries(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load extra milk entries');
    } finally {
      setIsLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const isToday = selectedDate === toISODateString(new Date());
  const selectedDateObj = useMemo(() => new Date(`${selectedDate}T00:00:00`), [selectedDate]);
  const deleteTarget = entries.find((entry) => entry.id === deleteTargetId) ?? null;

  const handleDelete = async () => {
    if (!deleteTargetId) return;
    try {
      await extraMilkService.remove(deleteTargetId);
      setEntries((prev) => prev.filter((entry) => entry.id !== deleteTargetId));
      showToast('Extra milk entry deleted');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete entry');
    } finally {
      setDeleteTargetId(null);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.dateBar}>
        <Button mode="outlined" onPress={() => setShowDatePicker(true)}>
          {isToday ? `Today · ${formatDate(selectedDateObj)}` : formatDate(selectedDateObj)}
        </Button>
      </View>

      {showDatePicker ? (
        <DateTimePicker
          value={selectedDateObj}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          onChange={(_event, date) => {
            setShowDatePicker(Platform.OS === 'ios');
            if (date) setSelectedDate(toISODateString(date));
          }}
        />
      ) : null}

      {isLoading && entries.length === 0 ? (
        <LoadingScreen message="Loading extra milk..." />
      ) : error ? (
        <ErrorView message={error} onRetry={refetch} />
      ) : entries.length === 0 ? (
        <EmptyState
          icon="cup-water"
          title="No extra milk entries"
          description="Extra milk added for this day will appear here."
        />
      ) : (
        <FlatList
          data={entries}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          refreshing={isLoading}
          onRefresh={refetch}
          renderItem={({ item }) => (
            <Card style={styles.card}>
              <Card.Content style={styles.cardContent}>
                <View style={styles.cardInfo}>
                  <Text variant="titleSmall">{item.customer.name}</Text>
                  <Text variant="bodySmall" style={styles.muted}>
                    {item.milk_pack.brand_name} {item.milk_pack.pack_name} × {item.quantity}
                  </Text>
                  {item.notes ? (
                    <Text variant="bodySmall" style={styles.muted}>
                      {item.notes}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.cardTrailing}>
                  <CurrencyText amount={item.price} variant="titleSmall" />
                  {isOwner ? (
                    <Menu
                      visible={menuTargetId === item.id}
                      onDismiss={() => setMenuTargetId(null)}
                      anchor={
                        <IconButton
                          icon="dots-vertical"
                          onPress={() => setMenuTargetId(item.id)}
                        />
                      }
                    >
                      <Menu.Item
                        leadingIcon="delete-outline"
                        title="Delete"
                        onPress={() => {
                          setMenuTargetId(null);
                          setDeleteTargetId(item.id);
                        }}
                      />
                    </Menu>
                  ) : null}
                </View>
              </Card.Content>
            </Card>
          )}
        />
      )}

      <FAB icon="plus" style={styles.fab} onPress={() => router.push('/extra-milk/add')} />

      <ConfirmDialog
        visible={deleteTargetId !== null}
        title="Delete extra milk entry"
        message={`Remove this entry for "${deleteTarget?.customer.name ?? ''}"?`}
        confirmLabel="Delete"
        destructive
        onDismiss={() => setDeleteTargetId(null)}
        onConfirm={handleDelete}
      />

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
    alignItems: 'center',
    paddingTop: 12,
    paddingBottom: 4,
  },
  listContent: {
    padding: 16,
    paddingBottom: 96,
  },
  separator: {
    height: 12,
  },
  card: {
    backgroundColor: colors.surface,
  },
  cardContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardInfo: {
    flex: 1,
    gap: 2,
  },
  cardTrailing: {
    alignItems: 'flex-end',
  },
  muted: {
    opacity: 0.7,
  },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
  },
});

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Card, Menu, Snackbar, Text } from 'react-native-paper';
import * as outstandingService from '../../../src/services/outstanding.service';
import type { OutstandingCustomer } from '../../../src/services/outstanding.service';
import { useToastStore } from '../../../src/stores/toastStore';
import { CurrencyText } from '../../../src/components/CurrencyText';
import { EmptyState } from '../../../src/components/EmptyState';
import { LoadingScreen } from '../../../src/components/LoadingScreen';
import { ErrorView } from '../../../src/components/ErrorView';
import { colors } from '../../../src/constants/colors';

type SortOption = 'amount' | 'name' | 'area';

const SEVERITY_COLOR: Record<outstandingService.OutstandingSeverity, string> = {
  settled: colors.paid,
  warning: colors.warning,
  overdue: colors.error,
};

export default function OutstandingScreen() {
  const router = useRouter();
  const showToast = useToastStore((state) => state.show);
  const toastMessage = useToastStore((state) => state.message);
  const clearToast = useToastStore((state) => state.clear);

  const [entries, setEntries] = useState<OutstandingCustomer[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sortOption, setSortOption] = useState<SortOption>('amount');
  const [isSortMenuVisible, setIsSortMenuVisible] = useState(false);
  const [reminderSendingId, setReminderSendingId] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [dues, totalOutstanding] = await Promise.all([
        outstandingService.getAllWithDues(),
        outstandingService.getTotalOutstanding(),
      ]);
      setEntries(dues);
      setTotal(totalOutstanding);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load outstanding dues');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const sortedEntries = useMemo(() => {
    const copy = [...entries];
    switch (sortOption) {
      case 'name':
        return copy.sort((a, b) => a.customer.name.localeCompare(b.customer.name));
      case 'area':
        return copy.sort((a, b) => (a.customer.area ?? '').localeCompare(b.customer.area ?? ''));
      case 'amount':
      default:
        return copy.sort((a, b) => b.outstanding - a.outstanding);
    }
  }, [entries, sortOption]);

  const handleSendReminder = async (customerId: string) => {
    setReminderSendingId(customerId);
    try {
      await outstandingService.sendReminder(customerId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send reminder');
    } finally {
      setReminderSendingId(null);
    }
  };

  if (isLoading && entries.length === 0) return <LoadingScreen message="Loading outstanding dues..." />;
  if (error) return <ErrorView message={error} onRetry={refetch} />;

  return (
    <View style={styles.container}>
      <Card style={styles.totalCard}>
        <Card.Content>
          <Text variant="bodyMedium" style={styles.muted}>
            Total Outstanding
          </Text>
          <CurrencyText amount={total} variant="headlineMedium" style={styles.totalAmount} />
        </Card.Content>
      </Card>

      <View style={styles.sortRow}>
        <Menu
          visible={isSortMenuVisible}
          onDismiss={() => setIsSortMenuVisible(false)}
          anchor={
            <Button mode="outlined" icon="sort" onPress={() => setIsSortMenuVisible(true)}>
              Sort: {sortOption === 'amount' ? 'Amount' : sortOption === 'name' ? 'Name' : 'Area'}
            </Button>
          }
        >
          <Menu.Item title="Amount (high to low)" onPress={() => { setSortOption('amount'); setIsSortMenuVisible(false); }} />
          <Menu.Item title="Name" onPress={() => { setSortOption('name'); setIsSortMenuVisible(false); }} />
          <Menu.Item title="Area" onPress={() => { setSortOption('area'); setIsSortMenuVisible(false); }} />
        </Menu>
      </View>

      {sortedEntries.length === 0 ? (
        <EmptyState
          icon="cash-check"
          title="No outstanding dues"
          description="Every active customer is settled up."
        />
      ) : (
        <FlatList
          data={sortedEntries}
          keyExtractor={(item) => item.customer.id}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          refreshing={isLoading}
          onRefresh={refetch}
          renderItem={({ item }) => {
            const severity = outstandingService.getOutstandingSeverity(
              item.outstanding,
              item.daysSinceLastPayment
            );
            return (
              <Card style={styles.card} onPress={() => router.push(`/outstanding/${item.customer.id}`)}>
                <Card.Content style={styles.cardContent}>
                  <View style={styles.cardInfo}>
                    <Text variant="titleSmall">{item.customer.name}</Text>
                    <Text variant="bodySmall" style={styles.muted}>
                      {item.customer.area ?? '—'}
                    </Text>
                    <Text variant="bodySmall" style={styles.muted}>
                      {item.daysSinceLastPayment === null
                        ? 'No payments recorded'
                        : `${item.daysSinceLastPayment} days since last payment`}
                    </Text>
                  </View>
                  <View style={styles.cardTrailing}>
                    <CurrencyText
                      amount={item.outstanding}
                      variant="titleMedium"
                      style={{ color: SEVERITY_COLOR[severity] }}
                    />
                    <Button
                      compact
                      icon="whatsapp"
                      mode="outlined"
                      loading={reminderSendingId === item.customer.id}
                      disabled={reminderSendingId === item.customer.id}
                      onPress={() => handleSendReminder(item.customer.id)}
                    >
                      Remind
                    </Button>
                  </View>
                </Card.Content>
              </Card>
            );
          }}
        />
      )}

      <Snackbar visible={toastMessage !== null} onDismiss={clearToast} duration={4000}>
        {toastMessage}
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  totalCard: {
    margin: 16,
    marginBottom: 8,
    backgroundColor: colors.surface,
  },
  totalAmount: {
    color: colors.outstanding,
    marginTop: 4,
  },
  sortRow: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    alignItems: 'flex-start',
  },
  listContent: {
    padding: 16,
    paddingTop: 0,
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
    gap: 6,
  },
  muted: {
    opacity: 0.7,
  },
});

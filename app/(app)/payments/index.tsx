import { useCallback, useEffect, useState } from 'react';
import { FlatList, Platform, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import DateTimePicker from '@react-native-community/datetimepicker';
import { startOfMonth } from 'date-fns';
import { Button, Card, Chip, FAB, Text } from 'react-native-paper';
import { useAuth } from '../../../src/hooks/useAuth';
import * as paymentsService from '../../../src/services/payments.service';
import type { PaymentWithRelations } from '../../../src/services/payments.service';
import { CurrencyText } from '../../../src/components/CurrencyText';
import { EmptyState } from '../../../src/components/EmptyState';
import { LoadingScreen } from '../../../src/components/LoadingScreen';
import { ErrorView } from '../../../src/components/ErrorView';
import { colors } from '../../../src/constants/colors';
import { formatDate, toISODateString } from '../../../src/utils/date';
import type { PaymentMethod } from '../../../src/types';

type MethodFilter = 'all' | PaymentMethod;

const METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: 'Cash',
  upi: 'UPI',
  bank_transfer: 'Bank Transfer',
};

export default function PaymentsScreen() {
  const router = useRouter();
  const { isOwner } = useAuth();

  const [fromDate, setFromDate] = useState(() => startOfMonth(new Date()));
  const [toDate, setToDate] = useState(() => new Date());
  const [activeDatePicker, setActiveDatePicker] = useState<'from' | 'to' | null>(null);
  const [methodFilter, setMethodFilter] = useState<MethodFilter>('all');

  const [payments, setPayments] = useState<PaymentWithRelations[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await paymentsService.getPayments({
        from: toISODateString(fromDate),
        to: toISODateString(toDate),
        method: methodFilter === 'all' ? undefined : methodFilter,
      });
      setPayments(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load payments');
    } finally {
      setIsLoading(false);
    }
  }, [fromDate, toDate, methodFilter]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  if (!isOwner) {
    return (
      <EmptyState
        icon="lock-outline"
        title="Owner access only"
        description="Payments are restricted to the shop owner."
      />
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.dateRangeBar}>
        <Button mode="outlined" onPress={() => setActiveDatePicker('from')} style={styles.dateButton}>
          {formatDate(fromDate)}
        </Button>
        <Text style={styles.dateRangeDash}>–</Text>
        <Button mode="outlined" onPress={() => setActiveDatePicker('to')} style={styles.dateButton}>
          {formatDate(toDate)}
        </Button>
      </View>

      {activeDatePicker ? (
        <DateTimePicker
          value={activeDatePicker === 'from' ? fromDate : toDate}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          onChange={(_event, date) => {
            const isIOS = Platform.OS === 'ios';
            setActiveDatePicker(isIOS ? activeDatePicker : null);
            if (!date) return;
            if (activeDatePicker === 'from') setFromDate(date);
            else setToDate(date);
          }}
        />
      ) : null}

      <View style={styles.chipRow}>
        {(['all', 'cash', 'upi', 'bank_transfer'] as MethodFilter[]).map((method) => (
          <Chip
            key={method}
            selected={methodFilter === method}
            onPress={() => setMethodFilter(method)}
            style={styles.chip}
          >
            {method === 'all' ? 'All' : METHOD_LABEL[method]}
          </Chip>
        ))}
      </View>

      {isLoading && payments.length === 0 ? (
        <LoadingScreen message="Loading payments..." />
      ) : error ? (
        <ErrorView message={error} onRetry={refetch} />
      ) : payments.length === 0 ? (
        <EmptyState
          icon="cash-multiple"
          title="No payments found"
          description="Payments recorded in this date range will appear here."
        />
      ) : (
        <FlatList
          data={payments}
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
                    {formatDate(item.payment_date)} · {item.invoice ? item.invoice.invoice_number : 'General payment'}
                  </Text>
                  {item.notes ? (
                    <Text variant="bodySmall" style={styles.muted}>
                      {item.notes}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.cardTrailing}>
                  <CurrencyText amount={item.amount} variant="titleSmall" style={styles.amount} />
                  <Chip compact style={styles.methodChip}>
                    {METHOD_LABEL[item.payment_method]}
                  </Chip>
                </View>
              </Card.Content>
            </Card>
          )}
        />
      )}

      <FAB icon="plus" style={styles.fab} onPress={() => router.push('/payments/add')} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  dateRangeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 12,
    gap: 8,
  },
  dateButton: {
    flexShrink: 1,
  },
  dateRangeDash: {
    opacity: 0.6,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  chip: {
    marginRight: 4,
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
    gap: 4,
  },
  amount: {
    color: colors.paid,
  },
  methodChip: {
    backgroundColor: colors.background,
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

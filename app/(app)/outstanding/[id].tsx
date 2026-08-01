import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Card, DataTable, Snackbar, Text } from 'react-native-paper';
import { useAuth } from '../../../src/hooks/useAuth';
import * as customersService from '../../../src/services/customers.service';
import * as outstandingService from '../../../src/services/outstanding.service';
import * as paymentsService from '../../../src/services/payments.service';
import { useToastStore } from '../../../src/stores/toastStore';
import { CurrencyText } from '../../../src/components/CurrencyText';
import { LoadingScreen } from '../../../src/components/LoadingScreen';
import { ErrorView } from '../../../src/components/ErrorView';
import { colors } from '../../../src/constants/colors';
import { MONTH_NAMES, formatDate } from '../../../src/utils/date';
import { formatINR } from '../../../src/utils/currency';
import type { Customer, OutstandingLedgerEntry, Payment } from '../../../src/types';

const METHOD_LABEL: Record<string, string> = {
  cash: 'Cash',
  upi: 'UPI',
  bank_transfer: 'Bank Transfer',
};

export default function CustomerLedgerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { isOwner } = useAuth();
  const showToast = useToastStore((state) => state.show);
  const toastMessage = useToastStore((state) => state.message);
  const clearToast = useToastStore((state) => state.clear);

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [ledger, setLedger] = useState<OutstandingLedgerEntry[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSendingReminder, setIsSendingReminder] = useState(false);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [customerData, ledgerData, paymentsData] = await Promise.all([
        customersService.getById(id),
        outstandingService.getCustomerLedger(id),
        paymentsService.getByCustomer(id),
      ]);
      setCustomer(customerData);
      setLedger(ledgerData);
      setPayments(paymentsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load customer ledger');
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const handleSendReminder = async () => {
    setIsSendingReminder(true);
    try {
      await outstandingService.sendReminder(id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send reminder');
    } finally {
      setIsSendingReminder(false);
    }
  };

  if (isLoading) return <LoadingScreen message="Loading ledger..." />;
  if (error) return <ErrorView message={error} onRetry={refetch} />;
  if (!customer) return <ErrorView message="Customer not found" />;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text variant="headlineSmall">{customer.name}</Text>
      <Text variant="bodyMedium" style={styles.muted}>
        {customer.mobile}
        {customer.area ? ` · ${customer.area}` : ''}
      </Text>

      <Text variant="titleMedium" style={styles.sectionLabel}>
        Monthly Ledger
      </Text>
      {ledger.length === 0 ? (
        <Text style={styles.muted}>No billing history yet.</Text>
      ) : (
        <ScrollView horizontal>
          <DataTable style={styles.table}>
            <DataTable.Header>
              <DataTable.Title style={styles.colMonth}>Month</DataTable.Title>
              <DataTable.Title numeric style={styles.colAmount}>Previous Due</DataTable.Title>
              <DataTable.Title numeric style={styles.colAmount}>Bill</DataTable.Title>
              <DataTable.Title numeric style={styles.colAmount}>Paid</DataTable.Title>
              <DataTable.Title numeric style={styles.colAmount}>Balance</DataTable.Title>
            </DataTable.Header>
            {ledger.map((entry) => (
              <DataTable.Row key={entry.id}>
                <DataTable.Cell style={styles.colMonth}>
                  {MONTH_NAMES[entry.month - 1]} {entry.year}
                </DataTable.Cell>
                <DataTable.Cell numeric style={styles.colAmount}>
                  {formatINR(entry.previous_outstanding)}
                </DataTable.Cell>
                <DataTable.Cell numeric style={styles.colAmount}>
                  {formatINR(entry.current_bill)}
                </DataTable.Cell>
                <DataTable.Cell numeric style={styles.colAmount}>
                  {formatINR(entry.paid_amount)}
                </DataTable.Cell>
                <DataTable.Cell numeric style={styles.colAmount}>
                  {formatINR(entry.current_outstanding)}
                </DataTable.Cell>
              </DataTable.Row>
            ))}
          </DataTable>
        </ScrollView>
      )}

      <Text variant="titleMedium" style={styles.sectionLabel}>
        Payment History
      </Text>
      {payments.length === 0 ? (
        <Text style={styles.muted}>No payments recorded yet.</Text>
      ) : (
        payments.map((payment) => (
          <Card key={payment.id} style={styles.paymentCard}>
            <Card.Content style={styles.paymentRow}>
              <View>
                <Text variant="bodyMedium">{formatDate(payment.payment_date)}</Text>
                <Text variant="bodySmall" style={styles.muted}>
                  {METHOD_LABEL[payment.payment_method] ?? payment.payment_method}
                </Text>
              </View>
              <CurrencyText amount={payment.amount} variant="titleSmall" style={styles.paidAmount} />
            </Card.Content>
          </Card>
        ))
      )}

      <View style={styles.actions}>
        {isOwner ? (
          <Button
            mode="contained"
            icon="cash-plus"
            onPress={() => router.push({ pathname: '/payments/add', params: { customerId: customer.id } })}
            style={styles.actionButton}
          >
            Record Payment
          </Button>
        ) : null}
        <Button
          mode="outlined"
          icon="whatsapp"
          onPress={handleSendReminder}
          loading={isSendingReminder}
          disabled={isSendingReminder}
          style={styles.actionButton}
        >
          Send Reminder
        </Button>
      </View>

      <Snackbar visible={toastMessage !== null} onDismiss={clearToast} duration={4000}>
        {toastMessage}
      </Snackbar>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 16,
    gap: 8,
    paddingBottom: 48,
  },
  muted: {
    opacity: 0.7,
  },
  sectionLabel: {
    marginTop: 16,
    marginBottom: 4,
  },
  table: {
    backgroundColor: colors.surface,
    borderRadius: 12,
  },
  colMonth: {
    minWidth: 120,
  },
  colAmount: {
    minWidth: 100,
  },
  paymentCard: {
    backgroundColor: colors.surface,
    marginBottom: 8,
  },
  paymentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  paidAmount: {
    color: colors.paid,
  },
  actions: {
    gap: 8,
    marginTop: 16,
  },
  actionButton: {
    width: '100%',
  },
});

import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Card, Chip, IconButton, Snackbar, Text } from 'react-native-paper';
import { addMonths, subMonths } from 'date-fns';
import { useAuth } from '../../../src/hooks/useAuth';
import { useBilling } from '../../../src/hooks/useBilling';
import { useToastStore } from '../../../src/stores/toastStore';
import { StatusBadge, type StatusVariant } from '../../../src/components/StatusBadge';
import { CurrencyText } from '../../../src/components/CurrencyText';
import { EmptyState } from '../../../src/components/EmptyState';
import { LoadingScreen } from '../../../src/components/LoadingScreen';
import { ErrorView } from '../../../src/components/ErrorView';
import { ConfirmDialog } from '../../../src/components/ConfirmDialog';
import { colors } from '../../../src/constants/colors';
import { MONTH_NAMES } from '../../../src/utils/date';
import type { InvoiceStatus } from '../../../src/types';

type StatusFilter = 'all' | InvoiceStatus;

const STATUS_LABEL: Record<InvoiceStatus, string> = {
  unpaid: 'Unpaid',
  partially_paid: 'Partially Paid',
  paid: 'Paid',
};

const STATUS_VARIANT: Record<InvoiceStatus, StatusVariant> = {
  unpaid: 'error',
  partially_paid: 'warning',
  paid: 'success',
};

export default function BillingScreen() {
  const router = useRouter();
  const { isOwner } = useAuth();

  const now = new Date();
  const [monthCursor, setMonthCursor] = useState(new Date(now.getFullYear(), now.getMonth(), 1));
  const month = monthCursor.getMonth() + 1;
  const year = monthCursor.getFullYear();

  const { invoices, isLoading, error, refetch, generate, isGenerating } = useBilling(month, year);
  const showToast = useToastStore((state) => state.show);
  const toastMessage = useToastStore((state) => state.message);
  const clearToast = useToastStore((state) => state.clear);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [isConfirmVisible, setIsConfirmVisible] = useState(false);

  const filteredInvoices = useMemo(() => {
    if (statusFilter === 'all') return invoices;
    return invoices.filter((invoice) => invoice.status === statusFilter);
  }, [invoices, statusFilter]);

  if (!isOwner) {
    return (
      <EmptyState
        icon="lock-outline"
        title="Owner access only"
        description="Billing is restricted to the shop owner."
      />
    );
  }

  const handleGenerate = async () => {
    setIsConfirmVisible(false);
    try {
      const result = await generate();
      showToast(
        result.created > 0
          ? `Generated ${result.created} invoices (${result.skipped} already billed)`
          : `No new invoices generated (${result.skipped} already billed)`
      );
    } catch {
      // error surfaced via hook's error state
    }
  };

  if (isLoading && invoices.length === 0) {
    return <LoadingScreen message="Loading invoices..." />;
  }

  return (
    <View style={styles.container}>
      <View style={styles.monthBar}>
        <IconButton icon="chevron-left" onPress={() => setMonthCursor((prev) => subMonths(prev, 1))} />
        <Text variant="titleMedium">
          {MONTH_NAMES[month - 1]} {year}
        </Text>
        <IconButton icon="chevron-right" onPress={() => setMonthCursor((prev) => addMonths(prev, 1))} />
      </View>

      <Button
        mode="contained"
        icon="receipt-text-plus"
        onPress={() => setIsConfirmVisible(true)}
        loading={isGenerating}
        disabled={isGenerating}
        style={styles.generateButton}
      >
        Generate Bills for {MONTH_NAMES[month - 1]}
      </Button>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <View style={styles.chipRow}>
        {(['all', 'unpaid', 'partially_paid', 'paid'] as StatusFilter[]).map((status) => (
          <Chip
            key={status}
            selected={statusFilter === status}
            onPress={() => setStatusFilter(status)}
            style={styles.chip}
          >
            {status === 'all' ? 'All' : STATUS_LABEL[status]}
          </Chip>
        ))}
      </View>

      {filteredInvoices.length === 0 ? (
        <EmptyState
          icon="receipt"
          title="No invoices"
          description={
            invoices.length === 0
              ? "Use 'Generate Bills' above to create invoices for this month."
              : 'No invoices match this filter.'
          }
        />
      ) : (
        <FlatList
          data={filteredInvoices}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          refreshing={isLoading}
          onRefresh={refetch}
          renderItem={({ item }) => (
            <Card style={styles.card} onPress={() => router.push(`/billing/${item.id}`)}>
              <Card.Content style={styles.cardInner}>
                <View style={styles.cardHeader}>
                  <Text variant="titleSmall">{item.customer.name}</Text>
                  <StatusBadge label={STATUS_LABEL[item.status]} variant={STATUS_VARIANT[item.status]} />
                </View>
                <View style={styles.cardRow}>
                  <Text variant="bodySmall" style={styles.muted}>Regular</Text>
                  <CurrencyText amount={item.regular_amount} variant="bodySmall" />
                </View>
                <View style={styles.cardRow}>
                  <Text variant="bodySmall" style={styles.muted}>Extra</Text>
                  <CurrencyText amount={item.extra_amount} variant="bodySmall" />
                </View>
                <View style={styles.cardRow}>
                  <Text variant="bodySmall" style={styles.muted}>Previous Outstanding</Text>
                  <CurrencyText amount={item.previous_outstanding} variant="bodySmall" />
                </View>
                <View style={styles.cardRow}>
                  <Text variant="titleSmall">Grand Total</Text>
                  <CurrencyText amount={item.grand_total} variant="titleSmall" />
                </View>
              </Card.Content>
            </Card>
          )}
        />
      )}

      <ConfirmDialog
        visible={isConfirmVisible}
        title="Generate Bills"
        message={`This will create invoices for every eligible customer for ${MONTH_NAMES[month - 1]} ${year}. Customers already billed this month are skipped. Continue?`}
        confirmLabel="Generate"
        onDismiss={() => setIsConfirmVisible(false)}
        onConfirm={handleGenerate}
      />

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
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 8,
  },
  generateButton: {
    marginHorizontal: 16,
    marginTop: 4,
    marginBottom: 8,
  },
  errorText: {
    color: colors.error,
    textAlign: 'center',
    marginBottom: 4,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 8,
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
  cardInner: {
    gap: 4,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  cardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  muted: {
    opacity: 0.7,
  },
});

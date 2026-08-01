import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Card, DataTable, Text } from 'react-native-paper';
import { useAuth } from '../../../src/hooks/useAuth';
import * as billingService from '../../../src/services/billing.service';
import type { InvoiceWithItems } from '../../../src/services/billing.service';
import * as settingsService from '../../../src/services/settings.service';
import { buildReminderMessage, sendWhatsApp } from '../../../src/utils/whatsapp';
import { generateInvoicePdf } from '../../../src/utils/pdf';
import { StatusBadge, type StatusVariant } from '../../../src/components/StatusBadge';
import { CurrencyText } from '../../../src/components/CurrencyText';
import { EmptyState } from '../../../src/components/EmptyState';
import { LoadingScreen } from '../../../src/components/LoadingScreen';
import { ErrorView } from '../../../src/components/ErrorView';
import { colors } from '../../../src/constants/colors';
import { MONTH_NAMES, formatDate } from '../../../src/utils/date';
import { formatINR } from '../../../src/utils/currency';
import type { InvoiceStatus } from '../../../src/types';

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

export default function InvoiceDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { isOwner } = useAuth();

  const [invoice, setInvoice] = useState<InvoiceWithItems | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await billingService.getInvoiceById(id);
      setInvoice(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load invoice');
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  if (!isOwner) {
    return (
      <EmptyState
        icon="lock-outline"
        title="Owner access only"
        description="Billing is restricted to the shop owner."
      />
    );
  }

  if (isLoading) return <LoadingScreen message="Loading invoice..." />;
  if (error) return <ErrorView message={error} onRetry={refetch} />;
  if (!invoice) return <ErrorView message="Invoice not found" />;

  const currentMonthBill = invoice.regular_amount + invoice.extra_amount - invoice.cancelled_amount;

  const handleDownloadPdf = async () => {
    setIsExporting(true);
    setExportError(null);
    try {
      await generateInvoicePdf(invoice);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Unable to generate PDF');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSendReminder = async () => {
    const settings = await settingsService.getSettings();
    const message = buildReminderMessage({
      customerName: invoice.customer.name,
      monthLabel: `${MONTH_NAMES[invoice.month - 1]} ${invoice.year}`,
      regularAmount: invoice.regular_amount,
      extraAmount: invoice.extra_amount,
      previousOutstanding: invoice.previous_outstanding,
      grandTotal: invoice.grand_total,
      shopName: settings?.shop_name || 'Milk Delivery',
    });
    await sendWhatsApp(invoice.customer.mobile, message);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Card style={styles.card}>
        <Card.Content>
          <Text variant="headlineSmall">{invoice.invoice_number}</Text>
          <Text variant="titleMedium">{invoice.customer.name}</Text>
          <Text variant="bodyMedium" style={styles.muted}>
            {MONTH_NAMES[invoice.month - 1]} {invoice.year}
          </Text>
          <View style={styles.statusRow}>
            <StatusBadge label={STATUS_LABEL[invoice.status]} variant={STATUS_VARIANT[invoice.status]} />
          </View>
        </Card.Content>
      </Card>

      <Text variant="titleMedium" style={styles.sectionLabel}>
        Line Items
      </Text>
      {invoice.items.length === 0 ? (
        <Text style={styles.muted}>No line items for this invoice.</Text>
      ) : (
        <ScrollView horizontal>
          <DataTable style={styles.table}>
            <DataTable.Header>
              <DataTable.Title style={styles.colDate}>Date</DataTable.Title>
              <DataTable.Title style={styles.colPack}>Milk Pack</DataTable.Title>
              <DataTable.Title numeric style={styles.colSmall}>Qty</DataTable.Title>
              <DataTable.Title numeric style={styles.colMedium}>Price</DataTable.Title>
              <DataTable.Title numeric style={styles.colMedium}>Amount</DataTable.Title>
              <DataTable.Title style={styles.colSmall}>Type</DataTable.Title>
            </DataTable.Header>
            {invoice.items.map((item) => (
              <DataTable.Row key={item.id}>
                <DataTable.Cell style={styles.colDate}>{formatDate(item.date)}</DataTable.Cell>
                <DataTable.Cell style={styles.colPack}>
                  {item.milk_pack.brand_name} {item.milk_pack.pack_name}
                </DataTable.Cell>
                <DataTable.Cell numeric style={styles.colSmall}>{item.quantity}</DataTable.Cell>
                <DataTable.Cell numeric style={styles.colMedium}>{formatINR(item.unit_price)}</DataTable.Cell>
                <DataTable.Cell numeric style={styles.colMedium}>{formatINR(item.amount)}</DataTable.Cell>
                <DataTable.Cell style={styles.colSmall}>{item.type}</DataTable.Cell>
              </DataTable.Row>
            ))}
          </DataTable>
        </ScrollView>
      )}

      <Card style={styles.card}>
        <Card.Content style={styles.summary}>
          <View style={styles.summaryRow}>
            <Text variant="bodyMedium">Regular Milk</Text>
            <CurrencyText amount={invoice.regular_amount} variant="bodyMedium" />
          </View>
          <View style={styles.summaryRow}>
            <Text variant="bodyMedium">Extra Milk</Text>
            <CurrencyText amount={invoice.extra_amount} variant="bodyMedium" />
          </View>
          <View style={styles.summaryRow}>
            <Text variant="bodyMedium">Cancelled (deduction)</Text>
            <CurrencyText amount={-invoice.cancelled_amount} variant="bodyMedium" style={styles.deduction} />
          </View>
          <View style={styles.summaryRow}>
            <Text variant="bodyMedium">Current Month Bill</Text>
            <CurrencyText amount={currentMonthBill} variant="bodyMedium" />
          </View>
          <View style={styles.summaryRow}>
            <Text variant="bodyMedium">Previous Outstanding</Text>
            <CurrencyText amount={invoice.previous_outstanding} variant="bodyMedium" />
          </View>
          <View style={[styles.summaryRow, styles.grandTotalRow]}>
            <Text variant="titleMedium">GRAND TOTAL</Text>
            <CurrencyText amount={invoice.grand_total} variant="titleLarge" style={styles.grandTotalAmount} />
          </View>
        </Card.Content>
      </Card>

      {exportError ? <Text style={styles.errorText}>{exportError}</Text> : null}

      <View style={styles.actions}>
        <Button
          mode="contained"
          icon="cash-plus"
          onPress={() =>
            router.push({
              pathname: '/payments/add',
              params: { customerId: invoice.customer_id, invoiceId: invoice.id },
            })
          }
          style={styles.actionButton}
        >
          Record Payment
        </Button>
        <Button mode="outlined" icon="whatsapp" onPress={handleSendReminder} style={styles.actionButton}>
          Send Reminder
        </Button>
        <Button
          mode="outlined"
          icon="file-pdf-box"
          onPress={handleDownloadPdf}
          loading={isExporting}
          disabled={isExporting}
          style={styles.actionButton}
        >
          Download PDF
        </Button>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 16,
    gap: 12,
    paddingBottom: 48,
  },
  card: {
    backgroundColor: colors.surface,
  },
  muted: {
    opacity: 0.7,
  },
  statusRow: {
    marginTop: 8,
  },
  sectionLabel: {
    marginTop: 8,
  },
  table: {
    backgroundColor: colors.surface,
    borderRadius: 12,
  },
  colDate: {
    minWidth: 90,
  },
  colPack: {
    minWidth: 160,
  },
  colSmall: {
    minWidth: 70,
  },
  colMedium: {
    minWidth: 90,
  },
  summary: {
    gap: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  deduction: {
    color: colors.error,
  },
  grandTotalRow: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 8,
    marginTop: 4,
  },
  grandTotalAmount: {
    color: colors.primary,
  },
  errorText: {
    color: colors.error,
    textAlign: 'center',
  },
  actions: {
    gap: 8,
    marginTop: 8,
  },
  actionButton: {
    width: '100%',
  },
});

import { useEffect, useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { startOfMonth } from 'date-fns';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Button, Card, Chip, Modal, Portal, Text } from 'react-native-paper';
import { useAuth } from '../../../src/hooks/useAuth';
import * as reportsService from '../../../src/services/reports.service';
import * as customersService from '../../../src/services/customers.service';
import { generatePDF } from '../../../src/utils/pdf';
import { generateExcel } from '../../../src/utils/excel';
import { SearchBar } from '../../../src/components/SearchBar';
import { EmptyState } from '../../../src/components/EmptyState';
import { colors } from '../../../src/constants/colors';
import { MONTH_NAMES, formatDate, toISODateString } from '../../../src/utils/date';
import { formatINR } from '../../../src/utils/currency';
import type { Customer, PaymentMethod } from '../../../src/types';

type FilterType = 'date' | 'month' | 'dateRange' | 'customer' | 'none';

interface ReportDef {
  id: string;
  title: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  filterType: FilterType;
}

const REPORT_DEFS: ReportDef[] = [
  { id: 'dailyDelivery', title: 'Daily Delivery', icon: 'truck-delivery-outline', filterType: 'date' },
  { id: 'monthlyDelivery', title: 'Monthly Delivery', icon: 'calendar-month-outline', filterType: 'month' },
  { id: 'monthlyBilling', title: 'Monthly Billing', icon: 'receipt', filterType: 'month' },
  { id: 'payment', title: 'Payments', icon: 'cash-multiple', filterType: 'dateRange' },
  { id: 'outstanding', title: 'Outstanding', icon: 'alert-circle-outline', filterType: 'none' },
  { id: 'customerLedger', title: 'Customer Ledger', icon: 'book-outline', filterType: 'customer' },
  { id: 'extraMilk', title: 'Extra Milk', icon: 'cup-water', filterType: 'dateRange' },
  { id: 'milkSales', title: 'Milk Sales Summary', icon: 'chart-bar', filterType: 'month' },
];

interface ReportOutput {
  fileTitle: string;
  subtitle: string;
  headers: string[];
  rows: (string | number)[][];
  totals?: (string | number)[];
}

export default function ReportsScreen() {
  const { isOwner } = useAuth();

  const [activeReport, setActiveReport] = useState<ReportDef | null>(null);

  const [dateFilter, setDateFilter] = useState(new Date());
  const [monthFilter, setMonthFilter] = useState(new Date());
  const [fromDate, setFromDate] = useState(() => startOfMonth(new Date()));
  const [toDate, setToDate] = useState(new Date());
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [activeDatePicker, setActiveDatePicker] = useState<
    'date' | 'month' | 'from' | 'to' | null
  >(null);

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerQuery, setCustomerQuery] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [isCustomerPickerVisible, setIsCustomerPickerVisible] = useState(false);

  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [isGeneratingExcel, setIsGeneratingExcel] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  useEffect(() => {
    customersService.getAll({ isActive: true }).then(setCustomers).catch(() => setCustomers([]));
  }, []);

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId) ?? null;
  const filteredCustomers = useMemo(() => {
    const normalized = customerQuery.trim().toLowerCase();
    if (!normalized) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(normalized) || c.mobile.toLowerCase().includes(normalized)
    );
  }, [customers, customerQuery]);

  const openReport = (report: ReportDef) => {
    setGenError(null);
    setActiveReport(report);
  };

  const closeSheet = () => {
    setActiveReport(null);
    setGenError(null);
  };

  const buildOutput = async (): Promise<ReportOutput | null> => {
    if (!activeReport) return null;
    const month = monthFilter.getMonth() + 1;
    const year = monthFilter.getFullYear();

    switch (activeReport.id) {
      case 'dailyDelivery': {
        const isoDate = toISODateString(dateFilter);
        const data = await reportsService.dailyDeliveryReport(isoDate);
        return {
          fileTitle: `Daily Delivery Report - ${formatDate(dateFilter)}`,
          subtitle: `Date: ${formatDate(dateFilter)}`,
          headers: ['Customer', 'Area', 'Milk Pack', 'Qty', 'Slot', 'Status'],
          rows: data.map((d) => [
            d.customer.name,
            d.customer.area ?? '',
            `${d.milk_pack.brand_name} ${d.milk_pack.pack_name}`,
            d.quantity,
            d.is_morning ? 'Morning' : 'Evening',
            d.status,
          ]),
          totals: ['Total', '', '', data.reduce((sum, d) => sum + d.quantity, 0), '', ''],
        };
      }
      case 'monthlyDelivery': {
        const data = await reportsService.monthlyDeliveryReport(month, year);
        return {
          fileTitle: `Monthly Delivery Report - ${MONTH_NAMES[month - 1]} ${year}`,
          subtitle: `${MONTH_NAMES[month - 1]} ${year}`,
          headers: ['Date', 'Customer', 'Area', 'Milk Pack', 'Qty', 'Slot', 'Status'],
          rows: data.map((d) => [
            formatDate(d.date),
            d.customer.name,
            d.customer.area ?? '',
            `${d.milk_pack.brand_name} ${d.milk_pack.pack_name}`,
            d.quantity,
            d.is_morning ? 'Morning' : 'Evening',
            d.status,
          ]),
          totals: ['Total', '', '', '', data.reduce((sum, d) => sum + d.quantity, 0), '', ''],
        };
      }
      case 'monthlyBilling': {
        const data = await reportsService.monthlyBillingReport(month, year);
        return {
          fileTitle: `Monthly Billing Report - ${MONTH_NAMES[month - 1]} ${year}`,
          subtitle: `${MONTH_NAMES[month - 1]} ${year}`,
          headers: [
            'Invoice #', 'Customer', 'Regular', 'Extra', 'Cancelled', 'Previous Due', 'Grand Total', 'Status',
          ],
          rows: data.map((inv) => [
            inv.invoice_number,
            inv.customer.name,
            formatINR(inv.regular_amount),
            formatINR(inv.extra_amount),
            formatINR(inv.cancelled_amount),
            formatINR(inv.previous_outstanding),
            formatINR(inv.grand_total),
            inv.status,
          ]),
          totals: [
            'Total', '', '', '', '', '',
            formatINR(data.reduce((sum, inv) => sum + inv.grand_total, 0)),
            '',
          ],
        };
      }
      case 'payment': {
        const data = await reportsService.paymentReport(
          toISODateString(fromDate),
          toISODateString(toDate),
          methodFilter === 'all' ? undefined : methodFilter
        );
        return {
          fileTitle: `Payment Report - ${formatDate(fromDate)} to ${formatDate(toDate)}`,
          subtitle: `${formatDate(fromDate)} – ${formatDate(toDate)}`,
          headers: ['Date', 'Customer', 'Amount', 'Method', 'Invoice'],
          rows: data.map((p) => [
            formatDate(p.payment_date),
            p.customer.name,
            formatINR(p.amount),
            p.payment_method,
            p.invoice?.invoice_number ?? 'General',
          ]),
          totals: ['Total', '', formatINR(data.reduce((sum, p) => sum + p.amount, 0)), '', ''],
        };
      }
      case 'outstanding': {
        const data = await reportsService.outstandingReport();
        return {
          fileTitle: 'Outstanding Report',
          subtitle: `As of ${formatDate(new Date())}`,
          headers: ['Customer', 'Area', 'Outstanding', 'Days Since Last Payment'],
          rows: data.map((d) => [
            d.customer.name,
            d.customer.area ?? '',
            formatINR(d.outstanding),
            d.daysSinceLastPayment === null ? 'Never paid' : d.daysSinceLastPayment,
          ]),
          totals: ['Total', '', formatINR(data.reduce((sum, d) => sum + d.outstanding, 0)), ''],
        };
      }
      case 'customerLedger': {
        if (!selectedCustomerId || !selectedCustomer) {
          throw new Error('Select a customer first');
        }
        const data = await reportsService.customerLedger(selectedCustomerId);
        return {
          fileTitle: `Ledger - ${selectedCustomer.name}`,
          subtitle: selectedCustomer.name,
          headers: ['Month', 'Previous Due', 'Bill', 'Paid', 'Balance'],
          rows: data.map((entry) => [
            `${MONTH_NAMES[entry.month - 1]} ${entry.year}`,
            formatINR(entry.previous_outstanding),
            formatINR(entry.current_bill),
            formatINR(entry.paid_amount),
            formatINR(entry.current_outstanding),
          ]),
        };
      }
      case 'extraMilk': {
        const data = await reportsService.extraMilkReport(
          toISODateString(fromDate),
          toISODateString(toDate)
        );
        return {
          fileTitle: `Extra Milk Report - ${formatDate(fromDate)} to ${formatDate(toDate)}`,
          subtitle: `${formatDate(fromDate)} – ${formatDate(toDate)}`,
          headers: ['Date', 'Customer', 'Milk Pack', 'Qty', 'Price', 'Notes'],
          rows: data.map((e) => [
            formatDate(e.date),
            e.customer.name,
            `${e.milk_pack.brand_name} ${e.milk_pack.pack_name}`,
            e.quantity,
            formatINR(e.price),
            e.notes ?? '',
          ]),
          totals: [
            'Total', '', '',
            data.reduce((sum, e) => sum + e.quantity, 0),
            formatINR(data.reduce((sum, e) => sum + e.price * e.quantity, 0)),
            '',
          ],
        };
      }
      case 'milkSales': {
        const data = await reportsService.milkSalesSummary(month, year);
        return {
          fileTitle: `Milk Sales Summary - ${MONTH_NAMES[month - 1]} ${year}`,
          subtitle: `${MONTH_NAMES[month - 1]} ${year}`,
          headers: ['Milk Pack', 'Regular Qty', 'Extra Qty', 'Total Qty', 'Revenue'],
          rows: data.map((r) => [
            `${r.brandName} ${r.packName}`,
            r.regularQuantity,
            r.extraQuantity,
            r.totalQuantity,
            formatINR(r.totalRevenue),
          ]),
          totals: [
            'Total',
            data.reduce((sum, r) => sum + r.regularQuantity, 0),
            data.reduce((sum, r) => sum + r.extraQuantity, 0),
            data.reduce((sum, r) => sum + r.totalQuantity, 0),
            formatINR(data.reduce((sum, r) => sum + r.totalRevenue, 0)),
          ],
        };
      }
      default:
        return null;
    }
  };

  const handleGenerate = async (format: 'pdf' | 'excel') => {
    setGenError(null);
    const setLoading = format === 'pdf' ? setIsGeneratingPdf : setIsGeneratingExcel;
    setLoading(true);
    try {
      const output = await buildOutput();
      if (!output) return;

      if (format === 'pdf') {
        await generatePDF(output.fileTitle, output.headers, output.rows, output.totals, output.subtitle);
      } else {
        await generateExcel(output.fileTitle, output.headers, output.rows);
      }
      closeSheet();
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Unable to generate report');
    } finally {
      setLoading(false);
    }
  };

  if (!isOwner) {
    return (
      <EmptyState
        icon="lock-outline"
        title="Owner access only"
        description="Reports are restricted to the shop owner."
      />
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.grid}>
        {REPORT_DEFS.map((report) => (
          <Card key={report.id} style={styles.reportCard} onPress={() => openReport(report)}>
            <Card.Content style={styles.reportCardContent}>
              <MaterialCommunityIcons name={report.icon} size={28} color={colors.primary} />
              <Text variant="titleSmall" style={styles.reportCardTitle}>
                {report.title}
              </Text>
            </Card.Content>
          </Card>
        ))}
      </ScrollView>

      <Portal>
        <Modal
          visible={activeReport !== null}
          onDismiss={closeSheet}
          contentContainerStyle={styles.sheet}
          style={styles.sheetWrapper}
        >
          {activeReport ? (
            <View>
              <Text variant="titleMedium" style={styles.sheetTitle}>
                {activeReport.title}
              </Text>

              {activeReport.filterType === 'date' ? (
                <Button mode="outlined" icon="calendar" onPress={() => setActiveDatePicker('date')}>
                  {formatDate(dateFilter)}
                </Button>
              ) : null}

              {activeReport.filterType === 'month' ? (
                <View style={styles.monthRow}>
                  <Button
                    mode="outlined"
                    icon="chevron-left"
                    onPress={() =>
                      setMonthFilter((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))
                    }
                  >
                    Prev
                  </Button>
                  <Text variant="titleSmall">
                    {MONTH_NAMES[monthFilter.getMonth()]} {monthFilter.getFullYear()}
                  </Text>
                  <Button
                    mode="outlined"
                    icon="chevron-right"
                    onPress={() =>
                      setMonthFilter((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))
                    }
                  >
                    Next
                  </Button>
                </View>
              ) : null}

              {activeReport.filterType === 'dateRange' ? (
                <View style={styles.dateRangeRow}>
                  <Button mode="outlined" onPress={() => setActiveDatePicker('from')} style={styles.dateRangeButton}>
                    {formatDate(fromDate)}
                  </Button>
                  <Text>–</Text>
                  <Button mode="outlined" onPress={() => setActiveDatePicker('to')} style={styles.dateRangeButton}>
                    {formatDate(toDate)}
                  </Button>
                </View>
              ) : null}

              {activeReport.id === 'payment' ? (
                <View style={styles.chipRow}>
                  {(['all', 'cash', 'upi', 'bank_transfer'] as const).map((method) => (
                    <Chip
                      key={method}
                      selected={methodFilter === method}
                      onPress={() => setMethodFilter(method)}
                      style={styles.chip}
                    >
                      {method === 'all' ? 'All' : method === 'bank_transfer' ? 'Bank Transfer' : method.toUpperCase()}
                    </Chip>
                  ))}
                </View>
              ) : null}

              {activeReport.filterType === 'customer' ? (
                <Button mode="outlined" onPress={() => setIsCustomerPickerVisible(true)}>
                  {selectedCustomer ? selectedCustomer.name : 'Select customer'}
                </Button>
              ) : null}

              {genError ? <Text style={styles.errorText}>{genError}</Text> : null}

              <View style={styles.sheetActions}>
                <Button
                  mode="contained"
                  icon="file-pdf-box"
                  onPress={() => handleGenerate('pdf')}
                  loading={isGeneratingPdf}
                  disabled={isGeneratingPdf || isGeneratingExcel}
                  style={styles.sheetActionButton}
                >
                  Generate PDF
                </Button>
                <Button
                  mode="contained-tonal"
                  icon="file-excel-box"
                  onPress={() => handleGenerate('excel')}
                  loading={isGeneratingExcel}
                  disabled={isGeneratingPdf || isGeneratingExcel}
                  style={styles.sheetActionButton}
                >
                  Export Excel
                </Button>
              </View>
            </View>
          ) : null}
        </Modal>
      </Portal>

      {activeDatePicker ? (
        <DateTimePicker
          value={
            activeDatePicker === 'date'
              ? dateFilter
              : activeDatePicker === 'from'
                ? fromDate
                : activeDatePicker === 'to'
                  ? toDate
                  : monthFilter
          }
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          onChange={(_event, date) => {
            const picker = activeDatePicker;
            setActiveDatePicker(Platform.OS === 'ios' ? picker : null);
            if (!date) return;
            if (picker === 'date') setDateFilter(date);
            else if (picker === 'from') setFromDate(date);
            else if (picker === 'to') setToDate(date);
          }}
        />
      ) : null}

      <Portal>
        <Modal
          visible={isCustomerPickerVisible}
          onDismiss={() => setIsCustomerPickerVisible(false)}
          contentContainerStyle={styles.customerModal}
        >
          <Text variant="titleMedium" style={styles.customerModalTitle}>
            Select Customer
          </Text>
          <SearchBar value={customerQuery} onChangeText={setCustomerQuery} placeholder="Search name or mobile" />
          <ScrollView style={styles.customerList}>
            {filteredCustomers.map((customer) => (
              <Button
                key={customer.id}
                mode="text"
                onPress={() => {
                  setSelectedCustomerId(customer.id);
                  setIsCustomerPickerVisible(false);
                  setCustomerQuery('');
                }}
                contentStyle={styles.customerRow}
              >
                {`${customer.name} · ${customer.mobile}`}
              </Button>
            ))}
          </ScrollView>
        </Modal>
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  grid: {
    padding: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  reportCard: {
    width: '47%',
    backgroundColor: colors.surface,
  },
  reportCardContent: {
    alignItems: 'flex-start',
    gap: 8,
    minHeight: 88,
    justifyContent: 'center',
  },
  reportCardTitle: {
    flexWrap: 'wrap',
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
  sheetTitle: {
    marginBottom: 4,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dateRangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dateRangeButton: {
    flex: 1,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    marginRight: 4,
  },
  errorText: {
    color: colors.error,
  },
  sheetActions: {
    gap: 8,
    marginTop: 8,
  },
  sheetActionButton: {
    width: '100%',
  },
  customerModal: {
    backgroundColor: colors.surface,
    margin: 20,
    padding: 16,
    borderRadius: 16,
    maxHeight: '80%',
  },
  customerModalTitle: {
    marginBottom: 8,
  },
  customerList: {
    marginTop: 8,
  },
  customerRow: {
    justifyContent: 'flex-start',
  },
});

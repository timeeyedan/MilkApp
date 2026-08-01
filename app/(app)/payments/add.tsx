import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Button, Card, Modal, Portal, RadioButton, Text, TextInput } from 'react-native-paper';
import { useAuth } from '../../../src/hooks/useAuth';
import * as customersService from '../../../src/services/customers.service';
import * as billingService from '../../../src/services/billing.service';
import * as paymentsService from '../../../src/services/payments.service';
import { useToastStore } from '../../../src/stores/toastStore';
import { SearchBar } from '../../../src/components/SearchBar';
import { EmptyState } from '../../../src/components/EmptyState';
import { LoadingScreen } from '../../../src/components/LoadingScreen';
import { CurrencyText } from '../../../src/components/CurrencyText';
import { colors } from '../../../src/constants/colors';
import { formatDate, toISODateString } from '../../../src/utils/date';
import type { Customer, Invoice, PaymentMethod } from '../../../src/types';

const paymentSchema = z.object({
  amount: z
    .string()
    .min(1, 'Amount is required')
    .regex(/^\d+(\.\d{1,2})?$/, 'Enter a valid amount')
    .refine((value) => Number(value) > 0, 'Amount must be greater than 0'),
  paymentMethod: z.enum(['cash', 'upi', 'bank_transfer']),
  notes: z.string().optional(),
});

type PaymentFormValues = z.infer<typeof paymentSchema>;

export default function AddPaymentScreen() {
  const router = useRouter();
  const { isOwner } = useAuth();
  const showToast = useToastStore((state) => state.show);
  const { customerId: initialCustomerId, invoiceId: initialInvoiceId } = useLocalSearchParams<{
    customerId?: string;
    invoiceId?: string;
  }>();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(true);
  const [customerQuery, setCustomerQuery] = useState('');
  const [isCustomerPickerVisible, setIsCustomerPickerVisible] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    initialCustomerId ?? null
  );

  const [outstanding, setOutstanding] = useState(0);
  const [isLoadingOutstanding, setIsLoadingOutstanding] = useState(false);

  const [unpaidInvoices, setUnpaidInvoices] = useState<Invoice[]>([]);
  const [isLoadingInvoices, setIsLoadingInvoices] = useState(false);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(
    initialInvoiceId ?? null
  );

  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: { amount: '', paymentMethod: 'cash', notes: '' },
  });

  useEffect(() => {
    let isMounted = true;
    customersService
      .getAll({ isActive: true })
      .then((data) => {
        if (isMounted) setCustomers(data);
      })
      .finally(() => {
        if (isMounted) setIsLoadingCustomers(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedCustomerId) {
      setOutstanding(0);
      setUnpaidInvoices([]);
      return;
    }

    let isMounted = true;
    setIsLoadingOutstanding(true);
    setIsLoadingInvoices(true);

    customersService
      .getOutstanding(selectedCustomerId)
      .then((amount) => {
        if (isMounted) setOutstanding(amount);
      })
      .finally(() => {
        if (isMounted) setIsLoadingOutstanding(false);
      });

    billingService
      .getUnpaidInvoicesByCustomer(selectedCustomerId)
      .then((invoices) => {
        if (isMounted) setUnpaidInvoices(invoices);
      })
      .finally(() => {
        if (isMounted) setIsLoadingInvoices(false);
      });

    return () => {
      isMounted = false;
    };
  }, [selectedCustomerId]);

  const selectedCustomer = customers.find((customer) => customer.id === selectedCustomerId) ?? null;
  const selectedInvoice = unpaidInvoices.find((invoice) => invoice.id === selectedInvoiceId) ?? null;

  const filteredCustomers = useMemo(() => {
    const normalized = customerQuery.trim().toLowerCase();
    if (!normalized) return customers;
    return customers.filter(
      (customer) =>
        customer.name.toLowerCase().includes(normalized) ||
        customer.mobile.toLowerCase().includes(normalized)
    );
  }, [customers, customerQuery]);

  const onSubmit = async (values: PaymentFormValues) => {
    setSubmitError(null);

    if (!selectedCustomerId) {
      setSubmitError('Select a customer');
      return;
    }

    const amount = Number(values.amount);
    if (amount > outstanding) {
      setSubmitError(`Amount cannot exceed the outstanding balance of ₹${outstanding}`);
      return;
    }

    try {
      await paymentsService.recordPayment({
        customer_id: selectedCustomerId,
        invoice_id: selectedInvoiceId,
        amount,
        payment_method: values.paymentMethod as PaymentMethod,
        payment_date: toISODateString(selectedDate),
        notes: values.notes || null,
      });
      showToast('Payment recorded');
      router.back();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Unable to record payment');
    }
  };

  if (!isOwner) {
    return (
      <EmptyState
        icon="lock-outline"
        title="Owner access only"
        description="Payments are restricted to the shop owner."
      />
    );
  }

  if (isLoadingCustomers) {
    return <LoadingScreen message="Loading customers..." />;
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text variant="titleLarge" style={styles.title}>
        Record Payment
      </Text>

      <View style={styles.form}>
        <Text variant="bodyMedium">Customer</Text>
        <Button mode="outlined" onPress={() => setIsCustomerPickerVisible(true)}>
          {selectedCustomer ? selectedCustomer.name : 'Select customer'}
        </Button>

        {selectedCustomerId ? (
          <Card style={styles.outstandingCard}>
            <Card.Content style={styles.outstandingRow}>
              <Text variant="bodyMedium">Outstanding Balance</Text>
              {isLoadingOutstanding ? (
                <Text variant="bodyMedium">Loading...</Text>
              ) : (
                <CurrencyText
                  amount={outstanding}
                  variant="titleMedium"
                  style={outstanding > 0 ? styles.outstandingAmount : styles.settledAmount}
                />
              )}
            </Card.Content>
          </Card>
        ) : null}

        {selectedCustomerId ? (
          <View>
            <Text variant="bodyMedium">Invoice (optional)</Text>
            {isLoadingInvoices ? (
              <Text style={styles.muted}>Loading invoices...</Text>
            ) : unpaidInvoices.length === 0 ? (
              <Text style={styles.muted}>No unpaid or partially paid invoices.</Text>
            ) : (
              <View style={styles.invoiceList}>
                <Button
                  mode={selectedInvoiceId === null ? 'contained-tonal' : 'outlined'}
                  onPress={() => setSelectedInvoiceId(null)}
                  style={styles.invoiceButton}
                >
                  No specific invoice
                </Button>
                {unpaidInvoices.map((invoice) => (
                  <Button
                    key={invoice.id}
                    mode={selectedInvoiceId === invoice.id ? 'contained-tonal' : 'outlined'}
                    onPress={() => setSelectedInvoiceId(invoice.id)}
                    style={styles.invoiceButton}
                  >
                    {`${invoice.invoice_number} · ₹${invoice.grand_total}`}
                  </Button>
                ))}
              </View>
            )}
          </View>
        ) : null}

        <Controller
          control={control}
          name="amount"
          render={({ field: { value, onChange, onBlur } }) => (
            <TextInput
              label="Amount"
              mode="outlined"
              keyboardType="decimal-pad"
              left={<TextInput.Affix text="₹" />}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={Boolean(errors.amount)}
            />
          )}
        />
        {errors.amount ? <Text style={styles.fieldError}>{errors.amount.message}</Text> : null}

        <Text variant="bodyMedium">Payment Method</Text>
        <Controller
          control={control}
          name="paymentMethod"
          render={({ field: { value, onChange } }) => (
            <RadioButton.Group onValueChange={onChange} value={value}>
              <RadioButton.Item label="Cash" value="cash" />
              <RadioButton.Item label="UPI" value="upi" />
              <RadioButton.Item label="Bank Transfer" value="bank_transfer" />
            </RadioButton.Group>
          )}
        />

        <Text variant="bodyMedium">Date</Text>
        <Button mode="outlined" icon="calendar" onPress={() => setShowDatePicker(true)}>
          {formatDate(selectedDate)}
        </Button>
        {showDatePicker ? (
          <DateTimePicker
            value={selectedDate}
            mode="date"
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            onChange={(_event, date) => {
              setShowDatePicker(Platform.OS === 'ios');
              if (date) setSelectedDate(date);
            }}
          />
        ) : null}

        <Controller
          control={control}
          name="notes"
          render={({ field: { value, onChange, onBlur } }) => (
            <TextInput
              label="Notes (optional)"
              mode="outlined"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
            />
          )}
        />

        {submitError ? <Text style={styles.fieldError}>{submitError}</Text> : null}

        <Button
          mode="contained"
          onPress={handleSubmit(onSubmit)}
          loading={isSubmitting}
          disabled={isSubmitting}
          style={styles.submit}
        >
          Save
        </Button>
      </View>

      <Portal>
        <Modal
          visible={isCustomerPickerVisible}
          onDismiss={() => setIsCustomerPickerVisible(false)}
          contentContainerStyle={styles.customerModal}
        >
          <Text variant="titleMedium" style={styles.customerModalTitle}>
            Select Customer
          </Text>
          <SearchBar
            value={customerQuery}
            onChangeText={setCustomerQuery}
            placeholder="Search name or mobile"
          />
          <ScrollView style={styles.customerList}>
            {filteredCustomers.map((customer) => (
              <Button
                key={customer.id}
                mode="text"
                onPress={() => {
                  setSelectedCustomerId(customer.id);
                  setSelectedInvoiceId(null);
                  setIsCustomerPickerVisible(false);
                  setCustomerQuery('');
                }}
                contentStyle={styles.customerRow}
              >
                {`${customer.name} · ${customer.mobile}`}
              </Button>
            ))}
            {filteredCustomers.length === 0 ? (
              <Text style={styles.muted}>No customers match your search.</Text>
            ) : null}
          </ScrollView>
        </Modal>
      </Portal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 16,
  },
  title: {
    marginBottom: 16,
  },
  form: {
    gap: 8,
  },
  outstandingCard: {
    backgroundColor: colors.background,
  },
  outstandingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  outstandingAmount: {
    color: colors.outstanding,
  },
  settledAmount: {
    color: colors.paid,
  },
  invoiceList: {
    gap: 6,
  },
  invoiceButton: {
    justifyContent: 'flex-start',
  },
  fieldError: {
    color: colors.error,
    marginTop: -4,
  },
  muted: {
    opacity: 0.7,
  },
  submit: {
    marginTop: 16,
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

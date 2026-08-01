import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Button, Menu, Modal, Portal, Text, TextInput } from 'react-native-paper';
import * as customersService from '../../../src/services/customers.service';
import * as extraMilkService from '../../../src/services/extraMilk.service';
import { useMilkPacks } from '../../../src/hooks/useMilkPacks';
import { useToastStore } from '../../../src/stores/toastStore';
import { SearchBar } from '../../../src/components/SearchBar';
import { LoadingScreen } from '../../../src/components/LoadingScreen';
import { colors } from '../../../src/constants/colors';
import { formatDate, toISODateString } from '../../../src/utils/date';
import { formatINR } from '../../../src/utils/currency';
import type { Customer } from '../../../src/types';

const extraMilkSchema = z.object({
  quantity: z
    .string()
    .regex(/^\d+$/, 'Must be a whole number')
    .refine((value) => Number(value) >= 1, 'Quantity must be at least 1'),
  notes: z.string().optional(),
});

type ExtraMilkFormValues = z.infer<typeof extraMilkSchema>;

export default function AddExtraMilkScreen() {
  const router = useRouter();
  const showToast = useToastStore((state) => state.show);
  const { milkPacks, isLoading: isLoadingMilkPacks } = useMilkPacks();
  const activeMilkPacks = useMemo(() => milkPacks.filter((pack) => pack.is_active), [milkPacks]);

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(true);
  const [customerQuery, setCustomerQuery] = useState('');
  const [isCustomerPickerVisible, setIsCustomerPickerVisible] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);

  const [selectedMilkPackId, setSelectedMilkPackId] = useState<string | null>(null);
  const [isMilkPackMenuVisible, setIsMilkPackMenuVisible] = useState(false);

  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);

  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ExtraMilkFormValues>({
    resolver: zodResolver(extraMilkSchema),
    defaultValues: { quantity: '1', notes: '' },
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

  const selectedCustomer = customers.find((customer) => customer.id === selectedCustomerId) ?? null;
  const selectedMilkPack = activeMilkPacks.find((pack) => pack.id === selectedMilkPackId) ?? null;

  const filteredCustomers = useMemo(() => {
    const normalized = customerQuery.trim().toLowerCase();
    if (!normalized) return customers;
    return customers.filter(
      (customer) =>
        customer.name.toLowerCase().includes(normalized) ||
        customer.mobile.toLowerCase().includes(normalized)
    );
  }, [customers, customerQuery]);

  const onSubmit = async (values: ExtraMilkFormValues) => {
    setSubmitError(null);

    if (!selectedCustomerId) {
      setSubmitError('Select a customer');
      return;
    }
    if (!selectedMilkPackId) {
      setSubmitError('Select a milk pack');
      return;
    }

    try {
      await extraMilkService.create({
        customer_id: selectedCustomerId,
        milk_pack_id: selectedMilkPackId,
        date: toISODateString(selectedDate),
        quantity: Number(values.quantity),
        notes: values.notes || null,
      });
      showToast('Extra milk added');
      router.back();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Unable to save entry');
    }
  };

  if (isLoadingCustomers || isLoadingMilkPacks) {
    return <LoadingScreen message="Loading..." />;
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text variant="titleLarge" style={styles.title}>
        Add Extra Milk
      </Text>

      <View style={styles.form}>
        <Text variant="bodyMedium">Customer</Text>
        <Button mode="outlined" onPress={() => setIsCustomerPickerVisible(true)}>
          {selectedCustomer ? selectedCustomer.name : 'Select customer'}
        </Button>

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

        <Text variant="bodyMedium">Milk Pack</Text>
        <Menu
          visible={isMilkPackMenuVisible}
          onDismiss={() => setIsMilkPackMenuVisible(false)}
          anchor={
            <Button mode="outlined" onPress={() => setIsMilkPackMenuVisible(true)}>
              {selectedMilkPack
                ? `${selectedMilkPack.brand_name} ${selectedMilkPack.pack_name}`
                : 'Select milk pack'}
            </Button>
          }
        >
          {activeMilkPacks.map((pack) => (
            <Menu.Item
              key={pack.id}
              title={`${pack.brand_name} ${pack.pack_name}`}
              onPress={() => {
                setSelectedMilkPackId(pack.id);
                setIsMilkPackMenuVisible(false);
              }}
            />
          ))}
        </Menu>

        <Controller
          control={control}
          name="quantity"
          render={({ field: { value, onChange, onBlur } }) => (
            <TextInput
              label="Quantity"
              mode="outlined"
              keyboardType="number-pad"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={Boolean(errors.quantity)}
            />
          )}
        />
        {errors.quantity ? (
          <Text style={styles.fieldError}>{errors.quantity.message}</Text>
        ) : null}

        <TextInput
          label="Price (current)"
          mode="outlined"
          value={selectedMilkPack ? formatINR(selectedMilkPack.selling_price) : '—'}
          editable={false}
          disabled
        />

        <Controller
          control={control}
          name="notes"
          render={({ field: { value, onChange, onBlur } }) => (
            <TextInput
              label="Notes (e.g. Guests, Festival)"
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
  fieldError: {
    color: colors.error,
    marginTop: -4,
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
  muted: {
    opacity: 0.7,
    padding: 8,
  },
});

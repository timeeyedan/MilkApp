import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Button, Card, Text, TextInput } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { parseISO } from 'date-fns';
import * as customersService from '../../../../src/services/customers.service';
import { useMilkPacks } from '../../../../src/hooks/useMilkPacks';
import { useToastStore } from '../../../../src/stores/toastStore';
import { SearchBar } from '../../../../src/components/SearchBar';
import { CurrencyText } from '../../../../src/components/CurrencyText';
import { colors } from '../../../../src/constants/colors';
import { formatDate, toISODateString } from '../../../../src/utils/date';

const subscriptionSchema = z
  .object({
    milkPackId: z.string().min(1, 'Select a milk pack'),
    morningQty: z.string().regex(/^\d+$/, 'Must be a whole number'),
    eveningQty: z.string().regex(/^\d+$/, 'Must be a whole number'),
  })
  .refine((val) => Number(val.morningQty) > 0 || Number(val.eveningQty) > 0, {
    message: 'At least one of morning or evening quantity must be greater than 0',
    path: ['eveningQty'],
  });

type SubscriptionFormValues = z.infer<typeof subscriptionSchema>;

export default function CustomerSubscriptionScreen() {
  const router = useRouter();
  const { id: customerId, subscriptionId, milkPackId, morningQty, eveningQty, startDate } =
    useLocalSearchParams<{
      id: string;
      subscriptionId?: string;
      milkPackId?: string;
      morningQty?: string;
      eveningQty?: string;
      startDate?: string;
    }>();
  const isEditMode = Boolean(subscriptionId);
  const showToast = useToastStore((state) => state.show);
  const { milkPacks } = useMilkPacks();
  const activeMilkPacks = useMemo(() => milkPacks.filter((pack) => pack.is_active), [milkPacks]);

  const [query, setQuery] = useState('');
  const [selectedStartDate, setSelectedStartDate] = useState<Date>(
    startDate ? parseISO(startDate) : new Date()
  );
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<SubscriptionFormValues>({
    resolver: zodResolver(subscriptionSchema),
    defaultValues: {
      milkPackId: milkPackId ?? '',
      morningQty: morningQty ?? '0',
      eveningQty: eveningQty ?? '0',
    },
  });

  const selectedMilkPackId = watch('milkPackId');

  const filteredPacks = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return activeMilkPacks;
    return activeMilkPacks.filter(
      (pack) =>
        pack.brand_name.toLowerCase().includes(normalized) ||
        pack.pack_name.toLowerCase().includes(normalized)
    );
  }, [activeMilkPacks, query]);

  const onSubmit = async (values: SubscriptionFormValues) => {
    setSubmitError(null);

    const morning = Number(values.morningQty);
    const evening = Number(values.eveningQty);

    const payload = {
      milk_pack_id: values.milkPackId,
      morning_qty: morning,
      evening_qty: evening,
      is_morning: morning > 0,
      is_evening: evening > 0,
      quantity: morning + evening,
      start_date: toISODateString(selectedStartDate),
    };

    try {
      if (isEditMode && subscriptionId) {
        await customersService.updateSubscription(subscriptionId, payload);
        showToast('Subscription updated');
      } else {
        await customersService.addSubscription(customerId, payload);
        showToast('Subscription added');
      }
      router.back();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Unable to save subscription');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text variant="titleLarge" style={styles.title}>
        {isEditMode ? 'Edit Subscription' : 'Add Subscription'}
      </Text>

      <Text variant="titleMedium" style={styles.sectionLabel}>
        Milk Pack
      </Text>
      <SearchBar value={query} onChangeText={setQuery} placeholder="Search milk packs" />

      <View style={styles.packList}>
        {filteredPacks.map((pack) => {
          const isSelected = pack.id === selectedMilkPackId;
          return (
            <Card
              key={pack.id}
              style={[styles.packCard, isSelected ? styles.packCardSelected : null]}
              onPress={() => setValue('milkPackId', pack.id, { shouldValidate: true })}
            >
              <Card.Content style={styles.packCardContent}>
                <View style={styles.packInfo}>
                  <Text variant="titleSmall">
                    {pack.brand_name} {pack.pack_name}
                  </Text>
                  <Text variant="bodySmall" style={styles.muted}>
                    {pack.size}
                    {pack.unit}
                  </Text>
                </View>
                <CurrencyText amount={pack.selling_price} variant="bodyMedium" />
                {isSelected ? (
                  <MaterialCommunityIcons name="check-circle" size={22} color={colors.primary} />
                ) : null}
              </Card.Content>
            </Card>
          );
        })}
        {filteredPacks.length === 0 ? (
          <Text style={styles.muted}>No milk packs match your search.</Text>
        ) : null}
      </View>
      {errors.milkPackId ? (
        <Text style={styles.fieldError}>{errors.milkPackId.message}</Text>
      ) : null}

      <View style={styles.qtyRow}>
        <Controller
          control={control}
          name="morningQty"
          render={({ field: { value, onChange, onBlur } }) => (
            <TextInput
              label="Morning qty"
              mode="outlined"
              keyboardType="number-pad"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              style={styles.qtyInput}
              error={Boolean(errors.morningQty)}
            />
          )}
        />
        <Controller
          control={control}
          name="eveningQty"
          render={({ field: { value, onChange, onBlur } }) => (
            <TextInput
              label="Evening qty"
              mode="outlined"
              keyboardType="number-pad"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              style={styles.qtyInput}
              error={Boolean(errors.eveningQty)}
            />
          )}
        />
      </View>
      {errors.eveningQty ? (
        <Text style={styles.fieldError}>{errors.eveningQty.message}</Text>
      ) : null}

      <Text variant="titleMedium" style={styles.sectionLabel}>
        Start Date
      </Text>
      <Button mode="outlined" icon="calendar" onPress={() => setShowDatePicker(true)}>
        {formatDate(selectedStartDate)}
      </Button>
      {showDatePicker ? (
        <DateTimePicker
          value={selectedStartDate}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          onChange={(_event, date) => {
            setShowDatePicker(Platform.OS === 'ios');
            if (date) setSelectedStartDate(date);
          }}
        />
      ) : null}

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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 16,
    gap: 8,
  },
  title: {
    marginBottom: 8,
  },
  sectionLabel: {
    marginTop: 16,
  },
  packList: {
    gap: 8,
    marginTop: 8,
  },
  packCard: {
    backgroundColor: colors.surface,
  },
  packCardSelected: {
    borderColor: colors.primary,
    borderWidth: 2,
  },
  packCardContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  packInfo: {
    flex: 1,
    gap: 2,
  },
  muted: {
    opacity: 0.7,
  },
  qtyRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  qtyInput: {
    flex: 1,
  },
  fieldError: {
    color: '#B3261E',
  },
  submit: {
    marginTop: 24,
  },
});

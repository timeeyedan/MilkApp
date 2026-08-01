import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Button,
  Card,
  IconButton,
  Menu,
  SegmentedButtons,
  Text,
  TextInput,
} from 'react-native-paper';
import * as customersService from '../../../src/services/customers.service';
import { useMilkPacks } from '../../../src/hooks/useMilkPacks';
import { useToastStore } from '../../../src/stores/toastStore';
import { LoadingScreen } from '../../../src/components/LoadingScreen';
import type { CustomerSubscriptionInsert, PreferredDeliveryTime } from '../../../src/types';

const customerCoreSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  mobile: z.string().regex(/^\d{10}$/, 'Mobile must be exactly 10 digits'),
  alternateNumber: z
    .string()
    .regex(/^\d{10}$/, 'Alternate number must be exactly 10 digits')
    .optional()
    .or(z.literal('')),
  address: z.string().optional(),
  area: z.string().min(1, 'Area is required'),
  preferredDeliveryTime: z.enum(['morning', 'evening', 'both']),
});

type CustomerFormValues = z.infer<typeof customerCoreSchema>;

const DEFAULT_VALUES: CustomerFormValues = {
  name: '',
  mobile: '',
  alternateNumber: '',
  address: '',
  area: '',
  preferredDeliveryTime: 'morning',
};

interface SubscriptionDraft {
  key: string;
  milkPackId: string;
  morningQty: string;
  eveningQty: string;
}

function createDraft(): SubscriptionDraft {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    milkPackId: '',
    morningQty: '0',
    eveningQty: '0',
  };
}

export default function AddEditCustomerScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEditMode = Boolean(id);
  const showToast = useToastStore((state) => state.show);
  const { milkPacks } = useMilkPacks();
  const activeMilkPacks = milkPacks.filter((pack) => pack.is_active);

  const [isLoadingCustomer, setIsLoadingCustomer] = useState(isEditMode);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [subscriptionDrafts, setSubscriptionDrafts] = useState<SubscriptionDraft[]>([
    createDraft(),
  ]);
  const [subscriptionsError, setSubscriptionsError] = useState<string | null>(null);
  const [packMenuOpenKey, setPackMenuOpenKey] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CustomerFormValues>({
    resolver: zodResolver(customerCoreSchema),
    defaultValues: DEFAULT_VALUES,
  });

  useEffect(() => {
    if (!id) return;

    let isMounted = true;
    setIsLoadingCustomer(true);

    customersService
      .getById(id)
      .then((customer) => {
        if (!isMounted) return;
        if (!customer) {
          setLoadError('Customer not found');
          return;
        }
        reset({
          name: customer.name,
          mobile: customer.mobile,
          alternateNumber: customer.alternate_number ?? '',
          address: customer.address ?? '',
          area: customer.area ?? '',
          preferredDeliveryTime:
            (customer.preferred_delivery_time as PreferredDeliveryTime) ?? 'morning',
        });
      })
      .catch((err) => {
        if (isMounted) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load customer');
        }
      })
      .finally(() => {
        if (isMounted) setIsLoadingCustomer(false);
      });

    return () => {
      isMounted = false;
    };
  }, [id, reset]);

  const updateDraft = (key: string, patch: Partial<SubscriptionDraft>) => {
    setSubscriptionDrafts((prev) =>
      prev.map((draft) => (draft.key === key ? { ...draft, ...patch } : draft))
    );
  };

  const removeDraft = (key: string) => {
    setSubscriptionDrafts((prev) => prev.filter((draft) => draft.key !== key));
  };

  const onSubmit = async (values: CustomerFormValues) => {
    setSubmitError(null);
    setSubscriptionsError(null);

    let subscriptionsPayload: Omit<CustomerSubscriptionInsert, 'customer_id'>[] = [];

    if (!isEditMode) {
      if (subscriptionDrafts.length === 0) {
        setSubscriptionsError('Add at least one subscription');
        return;
      }
      for (const draft of subscriptionDrafts) {
        if (!draft.milkPackId) {
          setSubscriptionsError('Select a milk pack for every subscription row');
          return;
        }
        const morning = Number(draft.morningQty) || 0;
        const evening = Number(draft.eveningQty) || 0;
        if (morning <= 0 && evening <= 0) {
          setSubscriptionsError(
            'Each subscription needs a morning or evening quantity greater than 0'
          );
          return;
        }
      }
      subscriptionsPayload = subscriptionDrafts.map((draft) => {
        const morning = Number(draft.morningQty) || 0;
        const evening = Number(draft.eveningQty) || 0;
        return {
          milk_pack_id: draft.milkPackId,
          morning_qty: morning,
          evening_qty: evening,
          is_morning: morning > 0,
          is_evening: evening > 0,
          quantity: morning + evening,
        };
      });
    }

    const customerPayload = {
      name: values.name,
      mobile: values.mobile,
      alternate_number: values.alternateNumber || null,
      address: values.address || null,
      area: values.area,
      preferred_delivery_time: values.preferredDeliveryTime,
    };

    try {
      if (isEditMode && id) {
        await customersService.update(id, customerPayload);
        showToast('Customer updated');
      } else {
        await customersService.create(customerPayload, subscriptionsPayload);
        showToast('Customer added');
      }
      router.back();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Unable to save customer');
    }
  };

  if (isLoadingCustomer) {
    return <LoadingScreen message="Loading customer..." />;
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text variant="titleLarge" style={styles.title}>
        {isEditMode ? 'Edit Customer' : 'Add Customer'}
      </Text>

      {loadError ? <Text style={styles.fieldError}>{loadError}</Text> : null}

      <View style={styles.form}>
        <Controller
          control={control}
          name="name"
          render={({ field: { value, onChange, onBlur } }) => (
            <TextInput
              label="Name"
              mode="outlined"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={Boolean(errors.name)}
            />
          )}
        />
        {errors.name ? <Text style={styles.fieldError}>{errors.name.message}</Text> : null}

        <Controller
          control={control}
          name="mobile"
          render={({ field: { value, onChange, onBlur } }) => (
            <TextInput
              label="Mobile"
              mode="outlined"
              keyboardType="phone-pad"
              maxLength={10}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={Boolean(errors.mobile)}
            />
          )}
        />
        {errors.mobile ? <Text style={styles.fieldError}>{errors.mobile.message}</Text> : null}

        <Controller
          control={control}
          name="alternateNumber"
          render={({ field: { value, onChange, onBlur } }) => (
            <TextInput
              label="Alternate Number (optional)"
              mode="outlined"
              keyboardType="phone-pad"
              maxLength={10}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={Boolean(errors.alternateNumber)}
            />
          )}
        />
        {errors.alternateNumber ? (
          <Text style={styles.fieldError}>{errors.alternateNumber.message}</Text>
        ) : null}

        <Controller
          control={control}
          name="address"
          render={({ field: { value, onChange, onBlur } }) => (
            <TextInput
              label="Address (optional)"
              mode="outlined"
              multiline
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
            />
          )}
        />

        <Controller
          control={control}
          name="area"
          render={({ field: { value, onChange, onBlur } }) => (
            <TextInput
              label="Area"
              mode="outlined"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={Boolean(errors.area)}
            />
          )}
        />
        {errors.area ? <Text style={styles.fieldError}>{errors.area.message}</Text> : null}

        <Text variant="bodyMedium">Preferred Delivery Time</Text>
        <Controller
          control={control}
          name="preferredDeliveryTime"
          render={({ field: { value, onChange } }) => (
            <SegmentedButtons
              value={value}
              onValueChange={onChange}
              buttons={[
                { value: 'morning', label: 'Morning' },
                { value: 'evening', label: 'Evening' },
                { value: 'both', label: 'Both' },
              ]}
            />
          )}
        />
      </View>

      {!isEditMode ? (
        <View style={styles.subscriptionsSection}>
          <View style={styles.sectionHeader}>
            <Text variant="titleMedium">Subscriptions</Text>
            <Button
              compact
              icon="plus"
              onPress={() => setSubscriptionDrafts((prev) => [...prev, createDraft()])}
            >
              Add
            </Button>
          </View>

          {subscriptionsError ? <Text style={styles.fieldError}>{subscriptionsError}</Text> : null}

          {subscriptionDrafts.map((draft) => {
            const selectedPack = activeMilkPacks.find((pack) => pack.id === draft.milkPackId);
            return (
              <Card key={draft.key} style={styles.draftCard}>
                <Card.Content style={styles.draftContent}>
                  <View style={styles.draftHeaderRow}>
                    <Menu
                      visible={packMenuOpenKey === draft.key}
                      onDismiss={() => setPackMenuOpenKey(null)}
                      anchor={
                        <Button mode="outlined" onPress={() => setPackMenuOpenKey(draft.key)}>
                          {selectedPack
                            ? `${selectedPack.brand_name} ${selectedPack.pack_name}`
                            : 'Select milk pack'}
                        </Button>
                      }
                    >
                      {activeMilkPacks.map((pack) => (
                        <Menu.Item
                          key={pack.id}
                          title={`${pack.brand_name} ${pack.pack_name}`}
                          onPress={() => {
                            updateDraft(draft.key, { milkPackId: pack.id });
                            setPackMenuOpenKey(null);
                          }}
                        />
                      ))}
                    </Menu>
                    {subscriptionDrafts.length > 1 ? (
                      <IconButton icon="delete-outline" onPress={() => removeDraft(draft.key)} />
                    ) : null}
                  </View>

                  <View style={styles.qtyRow}>
                    <TextInput
                      label="Morning qty"
                      mode="outlined"
                      keyboardType="number-pad"
                      value={draft.morningQty}
                      onChangeText={(text) => updateDraft(draft.key, { morningQty: text })}
                      style={styles.qtyInput}
                    />
                    <TextInput
                      label="Evening qty"
                      mode="outlined"
                      keyboardType="number-pad"
                      value={draft.eveningQty}
                      onChangeText={(text) => updateDraft(draft.key, { eveningQty: text })}
                      style={styles.qtyInput}
                    />
                  </View>
                </Card.Content>
              </Card>
            );
          })}
        </View>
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
  },
  title: {
    marginBottom: 16,
  },
  form: {
    gap: 12,
  },
  fieldError: {
    color: '#B3261E',
    marginTop: -8,
  },
  subscriptionsSection: {
    marginTop: 24,
    gap: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  draftCard: {
    marginBottom: 8,
  },
  draftContent: {
    gap: 8,
  },
  draftHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  qtyRow: {
    flexDirection: 'row',
    gap: 8,
  },
  qtyInput: {
    flex: 1,
  },
  submit: {
    marginTop: 24,
  },
});

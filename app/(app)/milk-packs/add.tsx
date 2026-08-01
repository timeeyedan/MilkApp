import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, SegmentedButtons, Text, TextInput } from 'react-native-paper';
import * as milkPacksService from '../../../src/services/milkPacks.service';
import { useToastStore } from '../../../src/stores/toastStore';
import { LoadingScreen } from '../../../src/components/LoadingScreen';

const milkPackSchema = z.object({
  brandName: z.string().min(1, 'Brand name is required'),
  packName: z.string().min(1, 'Pack name is required'),
  size: z
    .string()
    .min(1, 'Size is required')
    .regex(/^\d+(\.\d+)?$/, 'Size must be a number'),
  unit: z.enum(['ml', 'L']),
  sellingPrice: z
    .string()
    .min(1, 'Selling price is required')
    .regex(/^\d+(\.\d+)?$/, 'Selling price must be a number')
    .refine((value) => Number(value) >= 0, 'Selling price must be ₹0 or more'),
});

type MilkPackFormValues = z.infer<typeof milkPackSchema>;

const DEFAULT_VALUES: MilkPackFormValues = {
  brandName: '',
  packName: '',
  size: '',
  unit: 'ml',
  sellingPrice: '',
};

export default function AddEditMilkPackScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEditMode = Boolean(id);
  const showToast = useToastStore((state) => state.show);

  const [isLoadingPack, setIsLoadingPack] = useState(isEditMode);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<MilkPackFormValues>({
    resolver: zodResolver(milkPackSchema),
    defaultValues: DEFAULT_VALUES,
  });

  useEffect(() => {
    if (!id) return;

    let isMounted = true;
    setIsLoadingPack(true);

    milkPacksService
      .getById(id)
      .then((pack) => {
        if (!isMounted) return;
        if (!pack) {
          setLoadError('Milk pack not found');
          return;
        }
        reset({
          brandName: pack.brand_name,
          packName: pack.pack_name,
          size: pack.size,
          unit: pack.unit === 'L' ? 'L' : 'ml',
          sellingPrice: String(pack.selling_price),
        });
      })
      .catch((err) => {
        if (isMounted) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load milk pack');
        }
      })
      .finally(() => {
        if (isMounted) setIsLoadingPack(false);
      });

    return () => {
      isMounted = false;
    };
  }, [id, reset]);

  const onSubmit = async (values: MilkPackFormValues) => {
    setSubmitError(null);
    const payload = {
      brand_name: values.brandName,
      pack_name: values.packName,
      size: values.size,
      unit: values.unit,
      selling_price: Number(values.sellingPrice),
    };

    try {
      if (isEditMode && id) {
        await milkPacksService.update(id, payload);
        showToast('Milk pack updated');
      } else {
        await milkPacksService.create(payload);
        showToast('Milk pack added');
      }
      router.back();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Unable to save milk pack');
    }
  };

  if (isLoadingPack) {
    return <LoadingScreen message="Loading milk pack..." />;
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text variant="titleLarge" style={styles.title}>
        {isEditMode ? 'Edit Milk Pack' : 'Add Milk Pack'}
      </Text>

      {loadError ? <Text style={styles.fieldError}>{loadError}</Text> : null}

      <View style={styles.form}>
        <Controller
          control={control}
          name="brandName"
          render={({ field: { value, onChange, onBlur } }) => (
            <TextInput
              label="Brand Name"
              mode="outlined"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={Boolean(errors.brandName)}
            />
          )}
        />
        {errors.brandName ? (
          <Text style={styles.fieldError}>{errors.brandName.message}</Text>
        ) : null}

        <Controller
          control={control}
          name="packName"
          render={({ field: { value, onChange, onBlur } }) => (
            <TextInput
              label="Pack Name"
              mode="outlined"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={Boolean(errors.packName)}
            />
          )}
        />
        {errors.packName ? <Text style={styles.fieldError}>{errors.packName.message}</Text> : null}

        <Controller
          control={control}
          name="size"
          render={({ field: { value, onChange, onBlur } }) => (
            <TextInput
              label="Size"
              mode="outlined"
              keyboardType="decimal-pad"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={Boolean(errors.size)}
            />
          )}
        />
        {errors.size ? <Text style={styles.fieldError}>{errors.size.message}</Text> : null}

        <Controller
          control={control}
          name="unit"
          render={({ field: { value, onChange } }) => (
            <SegmentedButtons
              value={value}
              onValueChange={onChange}
              buttons={[
                { value: 'ml', label: 'ml' },
                { value: 'L', label: 'L' },
              ]}
            />
          )}
        />

        <Controller
          control={control}
          name="sellingPrice"
          render={({ field: { value, onChange, onBlur } }) => (
            <TextInput
              label="Selling Price"
              mode="outlined"
              keyboardType="decimal-pad"
              left={<TextInput.Affix text="₹" />}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={Boolean(errors.sellingPrice)}
            />
          )}
        />
        {errors.sellingPrice ? (
          <Text style={styles.fieldError}>{errors.sellingPrice.message}</Text>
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
      </View>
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
  submit: {
    marginTop: 8,
  },
});

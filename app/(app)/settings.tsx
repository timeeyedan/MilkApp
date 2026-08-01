import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { Button, Divider, List, Snackbar, Text, TextInput } from 'react-native-paper';
import { useAuth } from '../../src/hooks/useAuth';
import * as settingsService from '../../src/services/settings.service';
import { useToastStore } from '../../src/stores/toastStore';
import { LoadingScreen } from '../../src/components/LoadingScreen';
import { ConfirmDialog } from '../../src/components/ConfirmDialog';

const shopSettingsSchema = z.object({
  shopName: z.string().min(1, 'Shop name is required'),
  ownerName: z.string().optional(),
  address: z.string().optional(),
  phone: z
    .string()
    .regex(/^\d{10}$/, 'Phone must be exactly 10 digits')
    .optional()
    .or(z.literal('')),
  whatsappNumber: z
    .string()
    .regex(/^\d{10}$/, 'WhatsApp number must be exactly 10 digits')
    .optional()
    .or(z.literal('')),
  upiId: z.string().optional(),
  bankDetails: z.string().optional(),
});

type ShopSettingsFormValues = z.infer<typeof shopSettingsSchema>;

const DEFAULT_VALUES: ShopSettingsFormValues = {
  shopName: '',
  ownerName: '',
  address: '',
  phone: '',
  whatsappNumber: '',
  upiId: '',
  bankDetails: '',
};

export default function SettingsScreen() {
  const router = useRouter();
  const { user, role, name, isOwner, logout } = useAuth();
  const showToast = useToastStore((state) => state.show);
  const toastMessage = useToastStore((state) => state.message);
  const clearToast = useToastStore((state) => state.clear);

  const [isLoadingSettings, setIsLoadingSettings] = useState(isOwner);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [isLogoutConfirmVisible, setIsLogoutConfirmVisible] = useState(false);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ShopSettingsFormValues>({
    resolver: zodResolver(shopSettingsSchema),
    defaultValues: DEFAULT_VALUES,
  });

  useEffect(() => {
    if (!isOwner) return;

    let isMounted = true;
    settingsService
      .getSettings()
      .then((settings) => {
        if (!isMounted || !settings) return;
        reset({
          shopName: settings.shop_name,
          ownerName: settings.owner_name,
          address: settings.address,
          phone: settings.phone,
          whatsappNumber: settings.whatsapp_number,
          upiId: settings.upi_id,
          bankDetails: settings.bank_details,
        });
      })
      .catch((err) => {
        if (isMounted) setLoadError(err instanceof Error ? err.message : 'Failed to load settings');
      })
      .finally(() => {
        if (isMounted) setIsLoadingSettings(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOwner, reset]);

  const onSubmit = async (values: ShopSettingsFormValues) => {
    setSubmitError(null);
    try {
      await settingsService.updateSettings({
        shop_name: values.shopName,
        owner_name: values.ownerName || '',
        address: values.address || '',
        phone: values.phone || '',
        whatsapp_number: values.whatsappNumber || '',
        upi_id: values.upiId || '',
        bank_details: values.bankDetails || '',
      });
      showToast('Settings saved');
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Unable to save settings');
    }
  };

  const handleSignOut = async () => {
    setIsLogoutConfirmVisible(false);
    setIsSigningOut(true);
    try {
      await logout();
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <List.Section>
        <List.Subheader>Account</List.Subheader>
        <List.Item
          title={name ?? user?.email ?? 'Loading...'}
          description={role === 'owner' ? 'Owner' : 'Delivery Staff'}
          left={(props) => <List.Icon {...props} icon="account-circle-outline" />}
        />
      </List.Section>

      {isOwner ? (
        <>
          <Divider />
          <Text variant="titleMedium" style={styles.sectionTitle}>
            Shop Settings
          </Text>

          {isLoadingSettings ? (
            <LoadingScreen message="Loading settings..." />
          ) : (
            <View style={styles.form}>
              {loadError ? <Text style={styles.fieldError}>{loadError}</Text> : null}

              <Controller
                control={control}
                name="shopName"
                render={({ field: { value, onChange, onBlur } }) => (
                  <TextInput
                    label="Shop Name"
                    mode="outlined"
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    error={Boolean(errors.shopName)}
                  />
                )}
              />
              {errors.shopName ? <Text style={styles.fieldError}>{errors.shopName.message}</Text> : null}

              <Controller
                control={control}
                name="ownerName"
                render={({ field: { value, onChange, onBlur } }) => (
                  <TextInput label="Owner Name" mode="outlined" value={value} onChangeText={onChange} onBlur={onBlur} />
                )}
              />

              <Controller
                control={control}
                name="address"
                render={({ field: { value, onChange, onBlur } }) => (
                  <TextInput
                    label="Address"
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
                name="phone"
                render={({ field: { value, onChange, onBlur } }) => (
                  <TextInput
                    label="Phone Number"
                    mode="outlined"
                    keyboardType="phone-pad"
                    maxLength={10}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    error={Boolean(errors.phone)}
                  />
                )}
              />
              {errors.phone ? <Text style={styles.fieldError}>{errors.phone.message}</Text> : null}

              <Controller
                control={control}
                name="whatsappNumber"
                render={({ field: { value, onChange, onBlur } }) => (
                  <TextInput
                    label="WhatsApp Number"
                    mode="outlined"
                    keyboardType="phone-pad"
                    maxLength={10}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    error={Boolean(errors.whatsappNumber)}
                  />
                )}
              />
              {errors.whatsappNumber ? (
                <Text style={styles.fieldError}>{errors.whatsappNumber.message}</Text>
              ) : null}

              <Controller
                control={control}
                name="upiId"
                render={({ field: { value, onChange, onBlur } }) => (
                  <TextInput label="UPI ID" mode="outlined" value={value} onChangeText={onChange} onBlur={onBlur} />
                )}
              />

              <Controller
                control={control}
                name="bankDetails"
                render={({ field: { value, onChange, onBlur } }) => (
                  <TextInput
                    label="Bank Details"
                    mode="outlined"
                    multiline
                    numberOfLines={4}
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
                style={styles.saveButton}
              >
                Save
              </Button>
            </View>
          )}
        </>
      ) : null}

      <Divider style={styles.divider} />

      <List.Item
        title="Change Password"
        left={(props) => <List.Icon {...props} icon="lock-outline" />}
        right={(props) => <List.Icon {...props} icon="chevron-right" />}
        onPress={() => router.push('/change-password')}
      />

      <Button
        mode="contained-tonal"
        onPress={() => setIsLogoutConfirmVisible(true)}
        loading={isSigningOut}
        disabled={isSigningOut}
        style={styles.signOut}
      >
        Logout
      </Button>

      <Text variant="bodySmall" style={styles.version}>
        App version {Constants.expoConfig?.version ?? '1.0.0'}
      </Text>

      <ConfirmDialog
        visible={isLogoutConfirmVisible}
        title="Log out"
        message="Are you sure you want to log out?"
        confirmLabel="Logout"
        destructive
        onDismiss={() => setIsLogoutConfirmVisible(false)}
        onConfirm={handleSignOut}
      />

      <Snackbar visible={toastMessage !== null} onDismiss={clearToast} duration={3000}>
        {toastMessage}
      </Snackbar>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 16,
    paddingBottom: 48,
  },
  sectionTitle: {
    marginTop: 16,
    marginBottom: 8,
  },
  form: {
    gap: 12,
  },
  fieldError: {
    color: '#B3261E',
    marginTop: -8,
  },
  saveButton: {
    marginTop: 8,
  },
  divider: {
    marginVertical: 16,
  },
  signOut: {
    marginTop: 24,
  },
  version: {
    textAlign: 'center',
    opacity: 0.5,
    marginTop: 16,
  },
});

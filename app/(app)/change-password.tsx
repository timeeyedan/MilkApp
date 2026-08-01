import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Text, TextInput } from 'react-native-paper';
import { useAuth } from '../../src/hooks/useAuth';
import { useToastStore } from '../../src/stores/toastStore';

const changePasswordSchema = z
  .object({
    newPassword: z.string().min(6, 'Password must be at least 6 characters'),
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;

export default function ChangePasswordScreen() {
  const router = useRouter();
  const { changePassword } = useAuth();
  const showToast = useToastStore((state) => state.show);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isNewPasswordVisible, setIsNewPasswordVisible] = useState(false);
  const [isConfirmPasswordVisible, setIsConfirmPasswordVisible] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  const onSubmit = async (values: ChangePasswordFormValues) => {
    setSubmitError(null);
    try {
      await changePassword(values.newPassword);
      showToast('Password updated');
      router.back();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Unable to change password');
    }
  };

  return (
    <View style={styles.container}>
      <Text variant="titleLarge" style={styles.title}>
        Change Password
      </Text>

      <View style={styles.form}>
        <Controller
          control={control}
          name="newPassword"
          render={({ field: { value, onChange, onBlur } }) => (
            <TextInput
              label="New Password"
              mode="outlined"
              secureTextEntry={!isNewPasswordVisible}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={Boolean(errors.newPassword)}
              right={
                <TextInput.Icon
                  icon={isNewPasswordVisible ? 'eye-off' : 'eye'}
                  onPress={() => setIsNewPasswordVisible((visible) => !visible)}
                />
              }
            />
          )}
        />
        {errors.newPassword ? (
          <Text style={styles.fieldError}>{errors.newPassword.message}</Text>
        ) : null}

        <Controller
          control={control}
          name="confirmPassword"
          render={({ field: { value, onChange, onBlur } }) => (
            <TextInput
              label="Confirm New Password"
              mode="outlined"
              secureTextEntry={!isConfirmPasswordVisible}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={Boolean(errors.confirmPassword)}
              right={
                <TextInput.Icon
                  icon={isConfirmPasswordVisible ? 'eye-off' : 'eye'}
                  onPress={() => setIsConfirmPasswordVisible((visible) => !visible)}
                />
              }
            />
          )}
        />
        {errors.confirmPassword ? (
          <Text style={styles.fieldError}>{errors.confirmPassword.message}</Text>
        ) : null}

        {submitError ? <Text style={styles.fieldError}>{submitError}</Text> : null}

        <Button
          mode="contained"
          onPress={handleSubmit(onSubmit)}
          loading={isSubmitting}
          disabled={isSubmitting}
          style={styles.submit}
        >
          Update Password
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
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

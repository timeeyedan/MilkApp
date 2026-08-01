import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Text, TextInput } from 'react-native-paper';
import { resetPassword } from '../src/services/auth.service';

const forgotPasswordSchema = z.object({
  email: z.string().min(1, 'Email is required').email('Enter a valid email'),
});

type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;

export default function ForgotPasswordScreen() {
  const [status, setStatus] = useState<'idle' | 'sent' | 'error'>('idle');
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values: ForgotPasswordValues) => {
    try {
      await resetPassword(values.email);
      setStatus('sent');
    } catch {
      setStatus('error');
    }
  };

  return (
    <View style={styles.container}>
      <Text variant="headlineSmall" style={styles.title}>
        Reset Password
      </Text>
      <Text variant="bodyMedium" style={styles.subtitle}>
        Enter your email and we will send you a reset link
      </Text>

      <View style={styles.form}>
        <Controller
          control={control}
          name="email"
          render={({ field: { value, onChange, onBlur } }) => (
            <TextInput
              label="Email"
              mode="outlined"
              autoCapitalize="none"
              keyboardType="email-address"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={Boolean(errors.email)}
            />
          )}
        />
        {errors.email ? <Text style={styles.fieldError}>{errors.email.message}</Text> : null}

        {status === 'sent' ? (
          <Text style={styles.success}>Check your email for the reset link.</Text>
        ) : null}
        {status === 'error' ? (
          <Text style={styles.fieldError}>Unable to send reset link. Try again.</Text>
        ) : null}

        <Button
          mode="contained"
          onPress={handleSubmit(onSubmit)}
          loading={isSubmitting}
          disabled={isSubmitting}
          style={styles.submit}
        >
          Send Reset Link
        </Button>

        <Button mode="text" onPress={() => router.back()}>
          Back to Login
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    textAlign: 'center',
  },
  subtitle: {
    textAlign: 'center',
    opacity: 0.7,
    marginTop: 4,
    marginBottom: 32,
  },
  form: {
    gap: 12,
  },
  fieldError: {
    color: '#B3261E',
    marginTop: -8,
  },
  success: {
    color: '#146B4F',
    textAlign: 'center',
  },
  submit: {
    marginTop: 8,
  },
});

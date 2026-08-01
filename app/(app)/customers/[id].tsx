import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Card, Divider, IconButton, Menu, Snackbar, Text } from 'react-native-paper';
import { useAuth } from '../../../src/hooks/useAuth';
import { useCustomer } from '../../../src/hooks/useCustomers';
import * as customersService from '../../../src/services/customers.service';
import * as outstandingService from '../../../src/services/outstanding.service';
import { useToastStore } from '../../../src/stores/toastStore';
import { sendWhatsApp } from '../../../src/utils/whatsapp';
import { StatusBadge } from '../../../src/components/StatusBadge';
import { CurrencyText } from '../../../src/components/CurrencyText';
import { LoadingScreen } from '../../../src/components/LoadingScreen';
import { ErrorView } from '../../../src/components/ErrorView';
import { ConfirmDialog } from '../../../src/components/ConfirmDialog';
import { colors } from '../../../src/constants/colors';

export default function CustomerDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { isOwner } = useAuth();
  const { customer, outstanding, isLoading, error, refetch } = useCustomer(id);
  const showToast = useToastStore((state) => state.show);
  const toastMessage = useToastStore((state) => state.message);
  const clearToast = useToastStore((state) => state.clear);

  const [menuTargetSubscriptionId, setMenuTargetSubscriptionId] = useState<string | null>(null);
  const [removeTargetSubscriptionId, setRemoveTargetSubscriptionId] = useState<string | null>(
    null
  );
  const [isTogglingPause, setIsTogglingPause] = useState(false);
  const [isSendingReminder, setIsSendingReminder] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (isLoading) return <LoadingScreen message="Loading customer..." />;
  if (error) return <ErrorView message={error} onRetry={refetch} />;
  if (!customer) return <ErrorView message="Customer not found" />;

  const handleTogglePause = async () => {
    setIsTogglingPause(true);
    setActionError(null);
    try {
      if (customer.is_active) {
        await customersService.pauseCustomer(customer.id);
        showToast('Customer paused');
      } else {
        await customersService.resumeCustomer(customer.id);
        showToast('Customer resumed');
      }
      await refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update customer');
    } finally {
      setIsTogglingPause(false);
    }
  };

  const handleSendReminder = async () => {
    setIsSendingReminder(true);
    setActionError(null);
    try {
      await outstandingService.sendReminder(customer.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to send reminder');
    } finally {
      setIsSendingReminder(false);
    }
  };

  const handleRemoveSubscription = async () => {
    if (!removeTargetSubscriptionId) return;
    try {
      await customersService.removeSubscription(removeTargetSubscriptionId);
      showToast('Subscription removed');
      await refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to remove subscription');
    } finally {
      setRemoveTargetSubscriptionId(null);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Card style={styles.card}>
        <Card.Content>
          <View style={styles.headerRow}>
            <Text variant="headlineSmall">{customer.name}</Text>
            {isOwner ? (
              <IconButton
                icon="pencil-outline"
                onPress={() => router.push({ pathname: '/customers/add', params: { id: customer.id } })}
              />
            ) : null}
          </View>
          <StatusBadge
            label={customer.is_active ? 'Active' : 'Paused'}
            variant={customer.is_active ? 'success' : 'neutral'}
          />
          <View style={styles.infoBlock}>
            <Text variant="bodyMedium">{customer.mobile}</Text>
            {customer.address ? <Text variant="bodyMedium">{customer.address}</Text> : null}
            {customer.area ? (
              <Text variant="bodyMedium" style={styles.muted}>
                {customer.area}
              </Text>
            ) : null}
          </View>
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content style={styles.outstandingRow}>
          <Text variant="titleMedium">Outstanding</Text>
          <CurrencyText
            amount={outstanding}
            variant="titleLarge"
            style={outstanding > 0 ? styles.outstandingAmount : styles.settledAmount}
          />
        </Card.Content>
      </Card>

      <View style={styles.sectionHeader}>
        <Text variant="titleMedium">Subscriptions</Text>
        {isOwner ? (
          <Button
            compact
            icon="plus"
            onPress={() => router.push(`/customers/${customer.id}/subscription`)}
          >
            Add
          </Button>
        ) : null}
      </View>

      {customer.subscriptions.length === 0 ? (
        <Text style={styles.muted}>No subscriptions yet.</Text>
      ) : (
        customer.subscriptions.map((subscription, index) => (
          <Card key={subscription.id} style={styles.card}>
            <Card.Content style={styles.subscriptionRow}>
              <View style={styles.cardInfo}>
                <Text variant="titleSmall">
                  {subscription.milk_pack.brand_name} {subscription.milk_pack.pack_name}
                </Text>
                <Text variant="bodyMedium" style={styles.muted}>
                  Morning: {subscription.morning_qty} · Evening: {subscription.evening_qty}
                </Text>
              </View>
              <View style={styles.subscriptionTrailing}>
                <StatusBadge
                  label={subscription.is_active ? 'Active' : 'Inactive'}
                  variant={subscription.is_active ? 'success' : 'neutral'}
                />
                {isOwner ? (
                  <Menu
                    visible={menuTargetSubscriptionId === subscription.id}
                    onDismiss={() => setMenuTargetSubscriptionId(null)}
                    anchor={
                      <IconButton
                        icon="dots-vertical"
                        onPress={() => setMenuTargetSubscriptionId(subscription.id)}
                      />
                    }
                  >
                    <Menu.Item
                      leadingIcon="pencil-outline"
                      title="Edit"
                      onPress={() => {
                        setMenuTargetSubscriptionId(null);
                        router.push({
                          pathname: `/customers/${customer.id}/subscription`,
                          params: {
                            subscriptionId: subscription.id,
                            milkPackId: subscription.milk_pack_id,
                            morningQty: String(subscription.morning_qty),
                            eveningQty: String(subscription.evening_qty),
                            startDate: subscription.start_date,
                          },
                        });
                      }}
                    />
                    <Menu.Item
                      leadingIcon="close-circle-outline"
                      title="Remove"
                      onPress={() => {
                        setMenuTargetSubscriptionId(null);
                        setRemoveTargetSubscriptionId(subscription.id);
                      }}
                    />
                  </Menu>
                ) : null}
              </View>
            </Card.Content>
            {index < customer.subscriptions.length - 1 ? <Divider /> : null}
          </Card>
        ))
      )}

      {actionError ? <Text style={styles.errorText}>{actionError}</Text> : null}

      <View style={styles.quickActions}>
        {isOwner ? (
          <Button
            mode="outlined"
            icon={customer.is_active ? 'pause-circle-outline' : 'play-circle-outline'}
            onPress={handleTogglePause}
            loading={isTogglingPause}
            disabled={isTogglingPause}
            style={styles.actionButton}
          >
            {customer.is_active ? 'Pause' : 'Resume'}
          </Button>
        ) : null}
        <Button
          mode="outlined"
          icon="whatsapp"
          onPress={() => sendWhatsApp(customer.mobile, `Hi ${customer.name}, `)}
          style={styles.actionButton}
        >
          WhatsApp
        </Button>
        {outstanding > 0 ? (
          <Button
            mode="outlined"
            icon="bell-alert-outline"
            onPress={handleSendReminder}
            loading={isSendingReminder}
            disabled={isSendingReminder}
            style={styles.actionButton}
          >
            Send Reminder
          </Button>
        ) : null}
        {isOwner ? (
          <Button
            mode="outlined"
            icon="book-outline"
            onPress={() => router.push(`/outstanding/${customer.id}`)}
            style={styles.actionButton}
          >
            View Ledger
          </Button>
        ) : null}
      </View>

      <ConfirmDialog
        visible={removeTargetSubscriptionId !== null}
        title="Remove subscription"
        message="This will deactivate the subscription. Past deliveries and invoices are kept."
        confirmLabel="Remove"
        destructive
        onDismiss={() => setRemoveTargetSubscriptionId(null)}
        onConfirm={handleRemoveSubscription}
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
    gap: 12,
    paddingBottom: 48,
  },
  card: {
    backgroundColor: colors.surface,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  infoBlock: {
    marginTop: 8,
    gap: 4,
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
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  cardInfo: {
    flex: 1,
    gap: 4,
  },
  subscriptionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  subscriptionTrailing: {
    alignItems: 'flex-end',
  },
  muted: {
    opacity: 0.7,
  },
  errorText: {
    color: colors.error,
  },
  quickActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  actionButton: {
    flexGrow: 1,
  },
});

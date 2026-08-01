import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card, ProgressBar, Text } from 'react-native-paper';
import { useAuth } from '../../src/hooks/useAuth';
import * as customersService from '../../src/services/customers.service';
import * as deliveriesService from '../../src/services/deliveries.service';
import * as extraMilkService from '../../src/services/extraMilk.service';
import * as paymentsService from '../../src/services/payments.service';
import * as outstandingService from '../../src/services/outstanding.service';
import type { DeliveryStats } from '../../src/services/deliveries.service';
import { CurrencyText } from '../../src/components/CurrencyText';
import { LoadingScreen } from '../../src/components/LoadingScreen';
import { ErrorView } from '../../src/components/ErrorView';
import { colors } from '../../src/constants/colors';
import { formatDate, toISODateString } from '../../src/utils/date';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

interface MetricCardProps {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  value: ReactNode;
  color?: string;
  progress?: number;
}

function MetricCard({ icon, label, value, color, progress }: MetricCardProps) {
  return (
    <Card style={styles.metricCard}>
      <Card.Content>
        <MaterialCommunityIcons name={icon} size={22} color={color ?? colors.primary} />
        <Text variant="headlineSmall" style={styles.metricValue}>
          {value}
        </Text>
        <Text variant="bodySmall" style={styles.metricLabel}>
          {label}
        </Text>
        {progress !== undefined ? (
          <ProgressBar progress={progress} color={color ?? colors.primary} style={styles.progressBar} />
        ) : null}
      </Card.Content>
    </Card>
  );
}

interface QuickActionProps {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  href: Href;
}

function QuickActionCard({ icon, label, href }: QuickActionProps) {
  const router = useRouter();
  return (
    <Card style={styles.actionCard} onPress={() => router.push(href)}>
      <Card.Content style={styles.actionCardContent}>
        <MaterialCommunityIcons name={icon} size={28} color={colors.primary} />
        <Text variant="titleSmall" style={styles.actionCardLabel}>
          {label}
        </Text>
      </Card.Content>
    </Card>
  );
}

interface OwnerMetrics {
  totalCustomers: number;
  activeCustomers: number;
  deliveryStats: DeliveryStats;
  extraMilkCount: number;
  extraMilkAmount: number;
  collectionToday: number;
  totalOutstanding: number;
}

export default function DashboardScreen() {
  const { name, user, isOwner } = useAuth();
  const [ownerMetrics, setOwnerMetrics] = useState<OwnerMetrics | null>(null);
  const [staffDeliveryStats, setStaffDeliveryStats] = useState<DeliveryStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const today = toISODateString(new Date());

    try {
      if (isOwner) {
        const [counts, deliveryStats, extraMilkToday, paymentsToday, totalOutstanding] =
          await Promise.all([
            customersService.getCounts(),
            deliveriesService.getStats(today),
            extraMilkService.getByDate(today),
            paymentsService.getPayments({ from: today, to: today }),
            outstandingService.getTotalOutstanding(),
          ]);

        setOwnerMetrics({
          totalCustomers: counts.total,
          activeCustomers: counts.active,
          deliveryStats,
          extraMilkCount: extraMilkToday.length,
          extraMilkAmount: extraMilkToday.reduce((sum, e) => sum + e.price * e.quantity, 0),
          collectionToday: paymentsToday.reduce((sum, p) => sum + p.amount, 0),
          totalOutstanding,
        });
      } else {
        const deliveryStats = await deliveriesService.getStats(today);
        setStaffDeliveryStats(deliveryStats);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setIsLoading(false);
    }
  }, [isOwner]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  if (isLoading && !ownerMetrics && !staffDeliveryStats) {
    return <LoadingScreen message="Loading dashboard..." />;
  }
  if (error) return <ErrorView message={error} onRetry={refetch} />;

  const displayName = name ?? user?.email ?? '';

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch} />}
    >
      <Text variant="headlineSmall">
        {getGreeting()}
        {displayName ? `, ${displayName}` : ''}
      </Text>
      <Text variant="bodyMedium" style={styles.muted}>
        {formatDate(new Date())}
      </Text>

      {isOwner && ownerMetrics ? (
        <>
          <View style={styles.metricsGrid}>
            <MetricCard
              icon="account-group-outline"
              label={`Customers (${ownerMetrics.activeCustomers} active)`}
              value={ownerMetrics.totalCustomers}
            />
            <MetricCard
              icon="truck-delivery-outline"
              label={`Delivered / Pending`}
              value={`${ownerMetrics.deliveryStats.delivered} / ${ownerMetrics.deliveryStats.pending}`}
              color={colors.primary}
              progress={
                ownerMetrics.deliveryStats.total > 0
                  ? ownerMetrics.deliveryStats.delivered / ownerMetrics.deliveryStats.total
                  : 0
              }
            />
            <MetricCard
              icon="cup-water"
              label="Extra Milk Today"
              value={`${ownerMetrics.extraMilkCount}`}
              color={colors.secondary}
            />
            <MetricCard
              icon="cash-multiple"
              label="Today's Collection"
              value={<CurrencyText amount={ownerMetrics.collectionToday} variant="headlineSmall" />}
              color={colors.paid}
            />
            <MetricCard
              icon="alert-circle-outline"
              label="Total Outstanding"
              value={<CurrencyText amount={ownerMetrics.totalOutstanding} variant="headlineSmall" />}
              color={colors.outstanding}
            />
          </View>

          <Text variant="titleMedium" style={styles.sectionLabel}>
            Quick Actions
          </Text>
          <View style={styles.actionsGrid}>
            <QuickActionCard icon="truck-delivery-outline" label="Start Delivery" href="/deliveries" />
            <QuickActionCard icon="account-plus-outline" label="Add Customer" href="/customers/add" />
            <QuickActionCard icon="cash-plus" label="Add Payment" href="/payments/add" />
            <QuickActionCard icon="receipt-text-plus" label="Generate Bill" href="/billing" />
            <QuickActionCard icon="chart-bar" label="Reports" href="/reports" />
          </View>
        </>
      ) : null}

      {!isOwner && staffDeliveryStats ? (
        <>
          <View style={styles.metricsGrid}>
            <MetricCard
              icon="truck-delivery-outline"
              label="Delivered / Pending"
              value={`${staffDeliveryStats.delivered} / ${staffDeliveryStats.pending}`}
              color={colors.primary}
              progress={
                staffDeliveryStats.total > 0
                  ? staffDeliveryStats.delivered / staffDeliveryStats.total
                  : 0
              }
            />
            <MetricCard
              icon="close-circle-outline"
              label="Not Delivered"
              value={staffDeliveryStats.notDelivered}
              color={colors.error}
            />
          </View>

          <View style={styles.actionsGrid}>
            <QuickActionCard icon="truck-delivery-outline" label="Start Delivery" href="/deliveries" />
            <QuickActionCard icon="cup-water" label="Add Extra Milk" href="/extra-milk/add" />
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 16,
    gap: 8,
    paddingBottom: 48,
  },
  muted: {
    opacity: 0.7,
    marginBottom: 8,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 8,
  },
  metricCard: {
    width: '47%',
    backgroundColor: colors.surface,
  },
  metricValue: {
    marginTop: 8,
  },
  metricLabel: {
    opacity: 0.7,
  },
  progressBar: {
    marginTop: 8,
    borderRadius: 4,
  },
  sectionLabel: {
    marginTop: 24,
    marginBottom: 4,
  },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 8,
  },
  actionCard: {
    width: '47%',
    backgroundColor: colors.surface,
  },
  actionCardContent: {
    alignItems: 'center',
    gap: 8,
    minHeight: 88,
    justifyContent: 'center',
  },
  actionCardLabel: {
    textAlign: 'center',
  },
});

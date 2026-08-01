import { useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card, Chip, FAB, Text } from 'react-native-paper';
import { useAuth } from '../../../src/hooks/useAuth';
import { useCustomers } from '../../../src/hooks/useCustomers';
import { SearchBar } from '../../../src/components/SearchBar';
import { StatusBadge } from '../../../src/components/StatusBadge';
import { CurrencyText } from '../../../src/components/CurrencyText';
import { EmptyState } from '../../../src/components/EmptyState';
import { LoadingScreen } from '../../../src/components/LoadingScreen';
import { ErrorView } from '../../../src/components/ErrorView';
import { colors } from '../../../src/constants/colors';
import type { CustomerWithSubscriptions } from '../../../src/types';

type StatusFilter = 'all' | 'active' | 'paused';

function subscriptionSummary(customer: CustomerWithSubscriptions): string {
  const active = customer.subscriptions.filter((sub) => sub.is_active);
  if (active.length === 0) return 'No active subscriptions';

  const morningTotal = active.reduce((sum, sub) => sum + sub.morning_qty, 0);
  const eveningTotal = active.reduce((sum, sub) => sum + sub.evening_qty, 0);
  const packLabel = `${active.length} pack${active.length === 1 ? '' : 's'}`;
  return `${packLabel} · M:${morningTotal} E:${eveningTotal}`;
}

export default function CustomersScreen() {
  const router = useRouter();
  const { isOwner } = useAuth();
  const { customers, outstandingByCustomerId, isLoading, error, refetch } = useCustomers();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [areaFilter, setAreaFilter] = useState<string | null>(null);

  const areas = useMemo(() => {
    const unique = new Set<string>();
    for (const customer of customers) {
      if (customer.area) unique.add(customer.area);
    }
    return Array.from(unique).sort();
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    const normalized = query.trim().toLowerCase();

    return customers.filter((customer) => {
      if (statusFilter === 'active' && !customer.is_active) return false;
      if (statusFilter === 'paused' && customer.is_active) return false;
      if (areaFilter && customer.area !== areaFilter) return false;
      if (
        normalized &&
        !customer.name.toLowerCase().includes(normalized) &&
        !customer.mobile.toLowerCase().includes(normalized) &&
        !(customer.area ?? '').toLowerCase().includes(normalized)
      ) {
        return false;
      }
      return true;
    });
  }, [customers, query, statusFilter, areaFilter]);

  if (isLoading && customers.length === 0) return <LoadingScreen message="Loading customers..." />;
  if (error) return <ErrorView message={error} onRetry={refetch} />;

  return (
    <View style={styles.container}>
      <View style={styles.searchWrap}>
        <SearchBar value={query} onChangeText={setQuery} placeholder="Search name, mobile, area" />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        <Chip selected={statusFilter === 'all'} onPress={() => setStatusFilter('all')} style={styles.chip}>
          All
        </Chip>
        <Chip
          selected={statusFilter === 'active'}
          onPress={() => setStatusFilter('active')}
          style={styles.chip}
        >
          Active
        </Chip>
        <Chip
          selected={statusFilter === 'paused'}
          onPress={() => setStatusFilter('paused')}
          style={styles.chip}
        >
          Paused
        </Chip>
        {areas.map((area) => (
          <Chip
            key={area}
            selected={areaFilter === area}
            onPress={() => setAreaFilter((current) => (current === area ? null : area))}
            style={styles.chip}
          >
            {area}
          </Chip>
        ))}
      </ScrollView>

      {filteredCustomers.length === 0 ? (
        <EmptyState
          icon="account-group-outline"
          title="No customers found"
          description={
            query || areaFilter || statusFilter !== 'all'
              ? 'Try a different search or filter.'
              : 'Add your first customer to get started.'
          }
        />
      ) : (
        <FlatList
          data={filteredCustomers}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          refreshing={isLoading}
          onRefresh={refetch}
          renderItem={({ item }) => (
            <Card style={styles.card} onPress={() => router.push(`/customers/${item.id}`)}>
              <Card.Content style={styles.cardContent}>
                <View style={styles.cardInfo}>
                  <Text variant="titleMedium">{item.name}</Text>
                  <Text variant="bodyMedium" style={styles.muted}>
                    {item.mobile}
                    {item.area ? ` · ${item.area}` : ''}
                  </Text>
                  <Text variant="bodySmall" style={styles.muted}>
                    {subscriptionSummary(item)}
                  </Text>
                </View>
                <View style={styles.cardTrailing}>
                  <StatusBadge
                    label={item.is_active ? 'Active' : 'Paused'}
                    variant={item.is_active ? 'success' : 'neutral'}
                  />
                  <CurrencyText
                    amount={outstandingByCustomerId.get(item.id) ?? 0}
                    variant="bodyMedium"
                    style={
                      (outstandingByCustomerId.get(item.id) ?? 0) > 0
                        ? styles.outstanding
                        : styles.settled
                    }
                  />
                </View>
              </Card.Content>
            </Card>
          )}
        />
      )}

      {isOwner ? (
        <FAB icon="plus" style={styles.fab} onPress={() => router.push('/customers/add')} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  searchWrap: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  chipRow: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  chip: {
    marginRight: 4,
  },
  listContent: {
    padding: 16,
    paddingBottom: 96,
  },
  separator: {
    height: 12,
  },
  card: {
    backgroundColor: colors.surface,
  },
  cardContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardInfo: {
    flex: 1,
    gap: 2,
  },
  cardTrailing: {
    alignItems: 'flex-end',
    gap: 6,
  },
  muted: {
    opacity: 0.7,
  },
  outstanding: {
    color: colors.outstanding,
  },
  settled: {
    color: colors.paid,
  },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
  },
});

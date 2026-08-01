import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card, FAB, IconButton, Menu, Snackbar, Text } from 'react-native-paper';
import { useAuth } from '../../../src/hooks/useAuth';
import { useMilkPacks } from '../../../src/hooks/useMilkPacks';
import { useToastStore } from '../../../src/stores/toastStore';
import { SearchBar } from '../../../src/components/SearchBar';
import { StatusBadge } from '../../../src/components/StatusBadge';
import { CurrencyText } from '../../../src/components/CurrencyText';
import { EmptyState } from '../../../src/components/EmptyState';
import { LoadingScreen } from '../../../src/components/LoadingScreen';
import { ErrorView } from '../../../src/components/ErrorView';
import { ConfirmDialog } from '../../../src/components/ConfirmDialog';
import { colors } from '../../../src/constants/colors';
import type { MilkPack } from '../../../src/types';

export default function MilkPacksScreen() {
  const router = useRouter();
  const { isOwner } = useAuth();
  const { milkPacks, isLoading, error, refetch, toggleStatus, remove } = useMilkPacks();
  const toastMessage = useToastStore((state) => state.message);
  const clearToast = useToastStore((state) => state.clear);

  const [query, setQuery] = useState('');
  const [menuTargetId, setMenuTargetId] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const filteredPacks = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return milkPacks;
    return milkPacks.filter(
      (pack) =>
        pack.brand_name.toLowerCase().includes(normalized) ||
        pack.pack_name.toLowerCase().includes(normalized)
    );
  }, [milkPacks, query]);

  if (isLoading && milkPacks.length === 0) return <LoadingScreen message="Loading milk packs..." />;
  if (error) return <ErrorView message={error} onRetry={refetch} />;

  const deleteTarget = milkPacks.find((pack) => pack.id === deleteTargetId) ?? null;

  const renderItem = ({ item }: { item: MilkPack }) => (
    <Card
      style={styles.card}
      onLongPress={isOwner ? () => setMenuTargetId(item.id) : undefined}
    >
      <Card.Content style={styles.cardContent}>
        <View style={styles.cardInfo}>
          <Text variant="titleMedium">{item.brand_name}</Text>
          <Text variant="bodyMedium" style={styles.packName}>
            {item.pack_name} · {item.size}
            {item.unit}
          </Text>
          <CurrencyText amount={item.selling_price} variant="titleSmall" />
        </View>

        <View style={styles.cardActions}>
          <StatusBadge
            label={item.is_active ? 'Active' : 'Inactive'}
            variant={item.is_active ? 'success' : 'neutral'}
          />
          {isOwner ? (
            <Menu
              visible={menuTargetId === item.id}
              onDismiss={() => setMenuTargetId(null)}
              anchor={
                <IconButton
                  icon="dots-vertical"
                  onPress={() => setMenuTargetId(item.id)}
                />
              }
            >
              <Menu.Item
                leadingIcon="pencil-outline"
                title="Edit"
                onPress={() => {
                  setMenuTargetId(null);
                  router.push({ pathname: '/milk-packs/add', params: { id: item.id } });
                }}
              />
              <Menu.Item
                leadingIcon={item.is_active ? 'eye-off-outline' : 'eye-outline'}
                title={item.is_active ? 'Deactivate' : 'Activate'}
                onPress={() => {
                  setMenuTargetId(null);
                  toggleStatus(item.id, !item.is_active);
                }}
              />
              <Menu.Item
                leadingIcon="delete-outline"
                title="Delete"
                onPress={() => {
                  setMenuTargetId(null);
                  setDeleteTargetId(item.id);
                }}
              />
            </Menu>
          ) : null}
        </View>
      </Card.Content>
    </Card>
  );

  return (
    <View style={styles.container}>
      <View style={styles.searchWrap}>
        <SearchBar value={query} onChangeText={setQuery} placeholder="Search milk packs" />
      </View>

      {filteredPacks.length === 0 ? (
        <EmptyState
          icon="cup-outline"
          title="No milk packs found"
          description={
            query ? 'Try a different search term.' : 'Add your first milk pack to get started.'
          }
        />
      ) : (
        <FlatList
          data={filteredPacks}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={renderItem}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          refreshing={isLoading}
          onRefresh={refetch}
        />
      )}

      {isOwner ? (
        <FAB icon="plus" style={styles.fab} onPress={() => router.push('/milk-packs/add')} />
      ) : null}

      <ConfirmDialog
        visible={deleteTargetId !== null}
        title="Delete milk pack"
        message={`Remove "${deleteTarget?.brand_name ?? ''} ${deleteTarget?.pack_name ?? ''}"? It will be deactivated and hidden from new subscriptions.`}
        confirmLabel="Delete"
        destructive
        onDismiss={() => setDeleteTargetId(null)}
        onConfirm={async () => {
          if (deleteTargetId) await remove(deleteTargetId);
          setDeleteTargetId(null);
        }}
      />

      <Snackbar visible={toastMessage !== null} onDismiss={clearToast} duration={3000}>
        {toastMessage}
      </Snackbar>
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
    gap: 4,
  },
  cardActions: {
    alignItems: 'flex-end',
    gap: 4,
  },
  packName: {
    opacity: 0.7,
  },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
  },
});

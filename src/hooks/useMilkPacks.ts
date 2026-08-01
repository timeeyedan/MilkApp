import { useCallback, useEffect, useState } from 'react';
import * as milkPacksService from '../services/milkPacks.service';
import type { MilkPack, MilkPackInsert, MilkPackUpdate } from '../types';

function sortPacks(a: MilkPack, b: MilkPack): number {
  return a.brand_name.localeCompare(b.brand_name) || a.pack_name.localeCompare(b.pack_name);
}

export function useMilkPacks() {
  const [milkPacks, setMilkPacks] = useState<MilkPack[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isTogglingStatus, setIsTogglingStatus] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await milkPacksService.getAll();
      setMilkPacks(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load milk packs');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const add = useCallback(async (input: MilkPackInsert) => {
    setIsAdding(true);
    try {
      const created = await milkPacksService.create(input);
      setMilkPacks((prev) => [...prev, created].sort(sortPacks));
      return created;
    } finally {
      setIsAdding(false);
    }
  }, []);

  const update = useCallback(async (id: string, input: MilkPackUpdate) => {
    setIsUpdating(true);
    try {
      const updated = await milkPacksService.update(id, input);
      setMilkPacks((prev) => prev.map((pack) => (pack.id === id ? updated : pack)).sort(sortPacks));
      return updated;
    } finally {
      setIsUpdating(false);
    }
  }, []);

  const toggleStatus = useCallback(async (id: string, isActive: boolean) => {
    setIsTogglingStatus(true);
    try {
      const updated = await milkPacksService.toggleStatus(id, isActive);
      setMilkPacks((prev) => prev.map((pack) => (pack.id === id ? updated : pack)));
      return updated;
    } finally {
      setIsTogglingStatus(false);
    }
  }, []);

  const remove = useCallback(async (id: string) => {
    setIsRemoving(true);
    try {
      await milkPacksService.softDelete(id);
      setMilkPacks((prev) => prev.filter((pack) => pack.id !== id));
    } finally {
      setIsRemoving(false);
    }
  }, []);

  return {
    milkPacks,
    isLoading,
    error,
    refetch,
    add,
    isAdding,
    update,
    isUpdating,
    toggleStatus,
    isTogglingStatus,
    remove,
    isRemoving,
  };
}

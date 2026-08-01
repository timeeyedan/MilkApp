import { create } from 'zustand';
import * as deliveriesService from '../services/deliveries.service';
import type { DeliveryStats, DeliveryWithRelations } from '../services/deliveries.service';
import type { DeliveryStatus } from '../types';
import { toISODateString } from '../utils/date';

const EMPTY_STATS: DeliveryStats = {
  total: 0,
  delivered: 0,
  pending: 0,
  notDelivered: 0,
  holiday: 0,
  cancelled: 0,
};

function recomputeStats(deliveries: DeliveryWithRelations[]): DeliveryStats {
  const stats: DeliveryStats = { ...EMPTY_STATS, total: deliveries.length };
  for (const delivery of deliveries) {
    switch (delivery.status) {
      case 'delivered':
        stats.delivered += 1;
        break;
      case 'pending':
        stats.pending += 1;
        break;
      case 'not_delivered':
        stats.notDelivered += 1;
        break;
      case 'holiday':
        stats.holiday += 1;
        break;
      case 'cancelled':
        stats.cancelled += 1;
        break;
    }
  }
  return stats;
}

interface DeliveryState {
  selectedDate: string;
  deliveries: DeliveryWithRelations[];
  stats: DeliveryStats;
  isLoading: boolean;
  isGenerating: boolean;
  error: string | null;
  setDate: (date: string) => void;
  fetchDeliveries: () => Promise<void>;
  generateDeliveries: () => Promise<number>;
  updateStatus: (
    id: string,
    status: DeliveryStatus,
    deliveredBy?: string,
    notes?: string
  ) => Promise<void>;
}

export const useDeliveryStore = create<DeliveryState>((set, get) => ({
  selectedDate: toISODateString(new Date()),
  deliveries: [],
  stats: EMPTY_STATS,
  isLoading: false,
  isGenerating: false,
  error: null,

  setDate: (date) => {
    set({ selectedDate: date });
    get().fetchDeliveries();
  },

  fetchDeliveries: async () => {
    const date = get().selectedDate;
    set({ isLoading: true, error: null });
    try {
      const [deliveries, stats] = await Promise.all([
        deliveriesService.getByDate(date),
        deliveriesService.getStats(date),
      ]);
      set({ deliveries, stats, isLoading: false });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to load deliveries',
        isLoading: false,
      });
    }
  },

  generateDeliveries: async () => {
    const date = get().selectedDate;
    set({ isGenerating: true, error: null });
    try {
      const count = await deliveriesService.generateDeliveries(date);
      await get().fetchDeliveries();
      return count;
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to generate deliveries' });
      throw err;
    } finally {
      set({ isGenerating: false });
    }
  },

  updateStatus: async (id, status, deliveredBy, notes) => {
    const previousDeliveries = get().deliveries;
    const previousStats = get().stats;

    const optimistic = previousDeliveries.map((delivery) =>
      delivery.id === id
        ? { ...delivery, status, ...(notes !== undefined ? { notes } : {}) }
        : delivery
    );
    set({ deliveries: optimistic, stats: recomputeStats(optimistic), error: null });

    try {
      await deliveriesService.updateStatus(id, status, deliveredBy, notes);
    } catch (err) {
      set({
        deliveries: previousDeliveries,
        stats: previousStats,
        error: err instanceof Error ? err.message : 'Failed to update status',
      });
      throw err;
    }
  },
}));

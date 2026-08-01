import { useCallback, useEffect, useState } from 'react';
import * as customersService from '../services/customers.service';
import type {
  CustomerInsert,
  CustomerSubscriptionInsert,
  CustomerUpdate,
  CustomerWithSubscriptions,
} from '../types';

function sortCustomers(a: CustomerWithSubscriptions, b: CustomerWithSubscriptions): number {
  return a.name.localeCompare(b.name);
}

export function useCustomers() {
  const [customers, setCustomers] = useState<CustomerWithSubscriptions[]>([]);
  const [outstandingByCustomerId, setOutstandingByCustomerId] = useState<Map<string, number>>(
    new Map()
  );
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await customersService.getAll();
      setCustomers(data);
      const outstanding = await customersService.getOutstandingMap(data.map((c) => c.id));
      setOutstandingByCustomerId(outstanding);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load customers');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const add = useCallback(
    async (
      customer: CustomerInsert,
      subscriptions: Omit<CustomerSubscriptionInsert, 'customer_id'>[]
    ) => {
      setIsMutating(true);
      try {
        const created = await customersService.create(customer, subscriptions);
        setCustomers((prev) => [...prev, created].sort(sortCustomers));
        return created;
      } finally {
        setIsMutating(false);
      }
    },
    []
  );

  const update = useCallback(async (id: string, data: CustomerUpdate) => {
    setIsMutating(true);
    try {
      const updated = await customersService.update(id, data);
      setCustomers((prev) =>
        prev.map((customer) => (customer.id === id ? { ...customer, ...updated } : customer))
      );
      return updated;
    } finally {
      setIsMutating(false);
    }
  }, []);

  const pause = useCallback(
    async (id: string) => {
      setIsMutating(true);
      try {
        await customersService.pauseCustomer(id);
        await refetch();
      } finally {
        setIsMutating(false);
      }
    },
    [refetch]
  );

  const resume = useCallback(
    async (id: string) => {
      setIsMutating(true);
      try {
        await customersService.resumeCustomer(id);
        await refetch();
      } finally {
        setIsMutating(false);
      }
    },
    [refetch]
  );

  const remove = useCallback(async (id: string) => {
    setIsMutating(true);
    try {
      await customersService.softDelete(id);
      setCustomers((prev) => prev.filter((customer) => customer.id !== id));
    } finally {
      setIsMutating(false);
    }
  }, []);

  return {
    customers,
    outstandingByCustomerId,
    isLoading,
    error,
    refetch,
    add,
    update,
    pause,
    resume,
    remove,
    isMutating,
  };
}

export function useCustomer(id: string | undefined) {
  const [customer, setCustomer] = useState<CustomerWithSubscriptions | null>(null);
  const [outstanding, setOutstanding] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    if (!id) return;
    setIsLoading(true);
    setError(null);
    try {
      const [data, outstandingAmount] = await Promise.all([
        customersService.getById(id),
        customersService.getOutstanding(id),
      ]);
      setCustomer(data);
      setOutstanding(outstandingAmount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load customer');
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { customer, outstanding, isLoading, error, refetch };
}

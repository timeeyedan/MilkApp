import { useCallback, useEffect, useState } from 'react';
import * as billingService from '../services/billing.service';
import type { GenerateBillsResult, InvoiceWithCustomer } from '../services/billing.service';

export function useBilling(month: number, year: number) {
  const [invoices, setInvoices] = useState<InvoiceWithCustomer[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await billingService.getInvoices(month, year);
      setInvoices(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load invoices');
    } finally {
      setIsLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const generate = useCallback(async (): Promise<GenerateBillsResult> => {
    setIsGenerating(true);
    setError(null);
    try {
      const result = await billingService.generateBills(month, year);
      await refetch();
      return result;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate bills');
      throw err;
    } finally {
      setIsGenerating(false);
    }
  }, [month, year, refetch]);

  return { invoices, isLoading, error, refetch, generate, isGenerating };
}

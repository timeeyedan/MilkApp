import { differenceInCalendarDays, parseISO } from 'date-fns';
import { supabase } from './supabase';
import * as billingService from './billing.service';
import * as settingsService from './settings.service';
import { buildReminderMessage, sendWhatsApp } from '../utils/whatsapp';
import { MONTH_NAMES } from '../utils/date';
import type { Customer, OutstandingLedgerEntry } from '../types';

export interface OutstandingCustomer {
  customer: Pick<Customer, 'id' | 'name' | 'mobile' | 'area'>;
  outstanding: number;
  lastPaymentDate: string | null;
  daysSinceLastPayment: number | null;
}

export type OutstandingSeverity = 'settled' | 'warning' | 'overdue';

export function getOutstandingSeverity(
  amount: number,
  daysSinceLastPayment: number | null
): OutstandingSeverity {
  if (amount <= 0) return 'settled';
  if (daysSinceLastPayment === null) return 'overdue';
  return daysSinceLastPayment > 30 ? 'overdue' : 'warning';
}

async function getLatestOutstandingByCustomer(customerIds: string[]): Promise<Map<string, number>> {
  if (customerIds.length === 0) return new Map();

  const { data, error } = await supabase
    .from('outstanding_ledger')
    .select('customer_id, year, month, current_outstanding')
    .in('customer_id', customerIds)
    .order('year', { ascending: false })
    .order('month', { ascending: false });

  if (error) throw error;

  const map = new Map<string, number>();
  for (const row of data ?? []) {
    if (!map.has(row.customer_id)) map.set(row.customer_id, row.current_outstanding);
  }
  return map;
}

async function getActiveCustomerIds(): Promise<Customer[]> {
  const { data, error } = await supabase
    .from('customers')
    .select('id, name, mobile, area')
    .eq('is_active', true)
    .eq('is_deleted', false);

  if (error) throw error;
  return data as unknown as Customer[];
}

export async function getAllWithDues(): Promise<OutstandingCustomer[]> {
  const customers = await getActiveCustomerIds();
  const customerIds = customers.map((c) => c.id);
  if (customerIds.length === 0) return [];

  const outstandingByCustomer = await getLatestOutstandingByCustomer(customerIds);
  const dueCustomers = customers.filter((c) => (outstandingByCustomer.get(c.id) ?? 0) > 0);
  if (dueCustomers.length === 0) return [];

  const { data: paymentRows, error: paymentsError } = await supabase
    .from('payments')
    .select('customer_id, payment_date')
    .in('customer_id', dueCustomers.map((c) => c.id))
    .order('payment_date', { ascending: false });
  if (paymentsError) throw paymentsError;

  const lastPaymentByCustomer = new Map<string, string>();
  for (const row of paymentRows ?? []) {
    if (!lastPaymentByCustomer.has(row.customer_id)) {
      lastPaymentByCustomer.set(row.customer_id, row.payment_date);
    }
  }

  const today = new Date();

  const result: OutstandingCustomer[] = dueCustomers.map((customer) => {
    const lastPaymentDate = lastPaymentByCustomer.get(customer.id) ?? null;
    return {
      customer,
      outstanding: outstandingByCustomer.get(customer.id) ?? 0,
      lastPaymentDate,
      daysSinceLastPayment: lastPaymentDate
        ? differenceInCalendarDays(today, parseISO(lastPaymentDate))
        : null,
    };
  });

  return result.sort((a, b) => b.outstanding - a.outstanding);
}

export async function getCustomerLedger(customerId: string): Promise<OutstandingLedgerEntry[]> {
  const { data, error } = await supabase
    .from('outstanding_ledger')
    .select('*')
    .eq('customer_id', customerId)
    .order('year', { ascending: false })
    .order('month', { ascending: false });

  if (error) throw error;
  return data;
}

export async function getTotalOutstanding(): Promise<number> {
  const customers = await getActiveCustomerIds();
  const outstandingByCustomer = await getLatestOutstandingByCustomer(customers.map((c) => c.id));

  let total = 0;
  for (const amount of outstandingByCustomer.values()) {
    total += amount;
  }
  return total;
}

/**
 * Sends a WhatsApp payment reminder using the customer's latest invoice for
 * the figures. Falls back to a generic message if they have no invoice yet
 * (e.g. an outstanding balance carried over before this app tracked bills).
 */
export async function sendReminder(customerId: string): Promise<void> {
  const { data: customer, error: customerError } = await supabase
    .from('customers')
    .select('id, name, mobile')
    .eq('id', customerId)
    .single();
  if (customerError) throw customerError;

  const [invoice, settings] = await Promise.all([
    billingService.getLatestInvoiceByCustomer(customerId),
    settingsService.getSettings(),
  ]);

  const shopName = settings?.shop_name || 'Milk Delivery';

  const message = invoice
    ? buildReminderMessage({
        customerName: customer.name,
        monthLabel: `${MONTH_NAMES[invoice.month - 1]} ${invoice.year}`,
        regularAmount: invoice.regular_amount,
        extraAmount: invoice.extra_amount,
        previousOutstanding: invoice.previous_outstanding,
        grandTotal: invoice.grand_total,
        shopName,
      })
    : `Hello ${customer.name}, you have an outstanding balance with us. Please contact us for details.\n- ${shopName}`;

  await sendWhatsApp(customer.mobile, message);
}

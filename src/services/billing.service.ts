import { supabase } from './supabase';
import { monthDateRange, previousMonthYear } from '../utils/date';
import type { Customer, Invoice, InvoiceItem, InvoiceItemType, InvoiceStatus, MilkPack } from '../types';

export interface InvoiceWithCustomer extends Invoice {
  customer: Pick<Customer, 'id' | 'name' | 'mobile' | 'area'>;
}

export interface InvoiceItemWithPack extends InvoiceItem {
  milk_pack: Pick<MilkPack, 'id' | 'brand_name' | 'pack_name' | 'size' | 'unit'>;
}

export interface InvoiceWithItems extends InvoiceWithCustomer {
  items: InvoiceItemWithPack[];
}

export interface GenerateBillsResult {
  created: number;
  skipped: number;
}

interface DraftLineItem {
  date: string;
  milk_pack_id: string;
  quantity: number;
  unit_price: number;
  amount: number;
  type: InvoiceItemType;
}

/**
 * Generates one invoice per active, non-deleted customer for the given
 * month/year. Regular and cancelled delivery lines are priced using
 * get_milk_price_on_date (the historical price_history price, NEVER the
 * milk pack's current selling_price) resolved once per unique
 * (milk_pack_id, date) pair rather than once per delivery row, to keep RPC
 * round trips proportional to distinct pack/day combinations instead of
 * total delivery count. Extra milk lines use the price already captured on
 * the extra_milk row itself. Customers who already have an invoice for this
 * month/year are skipped (safe to re-run). Customers with no activity and
 * no carried-forward balance get no invoice at all.
 */
export async function generateBills(month: number, year: number): Promise<GenerateBillsResult> {
  const { start, end } = monthDateRange(month, year);
  const { month: prevMonth, year: prevYear } = previousMonthYear(month, year);

  const { data: customers, error: customersError } = await supabase
    .from('customers')
    .select('id')
    .eq('is_active', true)
    .eq('is_deleted', false);
  if (customersError) throw customersError;

  const customerIds = (customers ?? []).map((row) => row.id);
  if (customerIds.length === 0) return { created: 0, skipped: 0 };

  const { data: deliveries, error: deliveriesError } = await supabase
    .from('daily_deliveries')
    .select('customer_id, milk_pack_id, date, quantity, status')
    .in('customer_id', customerIds)
    .gte('date', start)
    .lte('date', end)
    .in('status', ['delivered', 'cancelled']);
  if (deliveriesError) throw deliveriesError;

  const { data: extraMilkRows, error: extraMilkError } = await supabase
    .from('extra_milk')
    .select('customer_id, milk_pack_id, date, quantity, price')
    .in('customer_id', customerIds)
    .gte('date', start)
    .lte('date', end);
  if (extraMilkError) throw extraMilkError;

  const { data: previousLedger, error: previousLedgerError } = await supabase
    .from('outstanding_ledger')
    .select('customer_id, current_outstanding')
    .in('customer_id', customerIds)
    .eq('month', prevMonth)
    .eq('year', prevYear);
  if (previousLedgerError) throw previousLedgerError;

  const previousOutstandingByCustomer = new Map(
    (previousLedger ?? []).map((row) => [row.customer_id, row.current_outstanding])
  );

  const { data: existingInvoices, error: existingInvoicesError } = await supabase
    .from('invoices')
    .select('customer_id')
    .in('customer_id', customerIds)
    .eq('month', month)
    .eq('year', year);
  if (existingInvoicesError) throw existingInvoicesError;

  const alreadyBilled = new Set((existingInvoices ?? []).map((row) => row.customer_id));

  const priceByKey = await resolvePricesForDeliveries(deliveries ?? []);

  const deliveriesByCustomer = new Map<string, typeof deliveries>();
  for (const delivery of deliveries ?? []) {
    const bucket = deliveriesByCustomer.get(delivery.customer_id);
    if (bucket) bucket.push(delivery);
    else deliveriesByCustomer.set(delivery.customer_id, [delivery]);
  }

  const extraByCustomer = new Map<string, typeof extraMilkRows>();
  for (const extra of extraMilkRows ?? []) {
    const bucket = extraByCustomer.get(extra.customer_id);
    if (bucket) bucket.push(extra);
    else extraByCustomer.set(extra.customer_id, [extra]);
  }

  let created = 0;
  let skipped = 0;

  for (const customerId of customerIds) {
    if (alreadyBilled.has(customerId)) {
      skipped += 1;
      continue;
    }

    const customerDeliveries = deliveriesByCustomer.get(customerId) ?? [];
    const customerExtras = extraByCustomer.get(customerId) ?? [];
    const previousOutstanding = previousOutstandingByCustomer.get(customerId) ?? 0;

    const regularItems: DraftLineItem[] = customerDeliveries
      .filter((delivery) => delivery.status === 'delivered')
      .map((delivery) => {
        const unitPrice = priceByKey.get(`${delivery.milk_pack_id}:${delivery.date}`) ?? 0;
        return {
          date: delivery.date,
          milk_pack_id: delivery.milk_pack_id,
          quantity: delivery.quantity,
          unit_price: unitPrice,
          amount: unitPrice * delivery.quantity,
          type: 'regular',
        };
      });

    const cancelledItems: DraftLineItem[] = customerDeliveries
      .filter((delivery) => delivery.status === 'cancelled')
      .map((delivery) => {
        const unitPrice = priceByKey.get(`${delivery.milk_pack_id}:${delivery.date}`) ?? 0;
        return {
          date: delivery.date,
          milk_pack_id: delivery.milk_pack_id,
          quantity: delivery.quantity,
          unit_price: unitPrice,
          amount: unitPrice * delivery.quantity,
          type: 'cancelled',
        };
      });

    const extraItems: DraftLineItem[] = customerExtras.map((extra) => ({
      date: extra.date,
      milk_pack_id: extra.milk_pack_id,
      quantity: extra.quantity,
      unit_price: extra.price,
      amount: extra.price * extra.quantity,
      type: 'extra',
    }));

    const regularAmount = regularItems.reduce((sum, item) => sum + item.amount, 0);
    const cancelledAmount = cancelledItems.reduce((sum, item) => sum + item.amount, 0);
    const extraAmount = extraItems.reduce((sum, item) => sum + item.amount, 0);
    const currentBill = regularAmount + extraAmount - cancelledAmount;
    const grandTotal = currentBill + previousOutstanding;

    const allItems = [...regularItems, ...cancelledItems, ...extraItems];

    if (allItems.length === 0 && previousOutstanding === 0) {
      continue;
    }

    const { data: invoice, error: invoiceError } = await supabase
      .from('invoices')
      .insert({
        customer_id: customerId,
        month,
        year,
        regular_amount: regularAmount,
        extra_amount: extraAmount,
        cancelled_amount: cancelledAmount,
        previous_outstanding: previousOutstanding,
        grand_total: grandTotal,
        status: 'unpaid',
      })
      .select('id')
      .single();
    if (invoiceError) throw invoiceError;

    if (allItems.length > 0) {
      const { error: itemsError } = await supabase
        .from('invoice_items')
        .insert(allItems.map((item) => ({ ...item, invoice_id: invoice.id })));
      if (itemsError) throw itemsError;
    }

    const { data: existingLedgerRow, error: ledgerLookupError } = await supabase
      .from('outstanding_ledger')
      .select('id, paid_amount')
      .eq('customer_id', customerId)
      .eq('month', month)
      .eq('year', year)
      .maybeSingle();
    if (ledgerLookupError) throw ledgerLookupError;

    if (existingLedgerRow) {
      const { error: ledgerUpdateError } = await supabase
        .from('outstanding_ledger')
        .update({
          previous_outstanding: previousOutstanding,
          current_bill: currentBill,
          current_outstanding: currentBill + previousOutstanding - existingLedgerRow.paid_amount,
        })
        .eq('id', existingLedgerRow.id);
      if (ledgerUpdateError) throw ledgerUpdateError;
    } else {
      const { error: ledgerInsertError } = await supabase.from('outstanding_ledger').insert({
        customer_id: customerId,
        month,
        year,
        previous_outstanding: previousOutstanding,
        current_bill: currentBill,
        paid_amount: 0,
        current_outstanding: grandTotal,
      });
      if (ledgerInsertError) throw ledgerInsertError;
    }

    created += 1;
  }

  return { created, skipped };
}

export async function getInvoices(month: number, year: number): Promise<InvoiceWithCustomer[]> {
  const { data, error } = await supabase
    .from('invoices')
    .select('*, customer:customers(id, name, mobile, area)')
    .eq('month', month)
    .eq('year', year)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data as unknown as InvoiceWithCustomer[];
}

export async function getInvoiceById(id: string): Promise<InvoiceWithItems | null> {
  const { data, error } = await supabase
    .from('invoices')
    .select(
      '*, customer:customers(id, name, mobile, area), items:invoice_items(*, milk_pack:milk_packs(id, brand_name, pack_name, size, unit))'
    )
    .eq('id', id)
    .maybeSingle();

  if (error) throw error;
  return data as unknown as InvoiceWithItems | null;
}

export async function getUnpaidInvoicesByCustomer(customerId: string): Promise<Invoice[]> {
  const { data, error } = await supabase
    .from('invoices')
    .select('*')
    .eq('customer_id', customerId)
    .in('status', ['unpaid', 'partially_paid'] satisfies InvoiceStatus[])
    .order('year', { ascending: false })
    .order('month', { ascending: false });

  if (error) throw error;
  return data;
}

export async function getLatestInvoiceByCustomer(customerId: string): Promise<Invoice | null> {
  const { data, error } = await supabase
    .from('invoices')
    .select('*')
    .eq('customer_id', customerId)
    .order('year', { ascending: false })
    .order('month', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * Resolves the historical price_history price for a set of delivery rows,
 * calling get_milk_price_on_date once per unique (milk_pack_id, date) pair
 * (in parallel) rather than once per row, so the RPC round trips scale with
 * distinct pack/day combinations instead of total delivery count. Used by
 * generateBills and by reports that need historically-accurate revenue.
 */
export async function resolvePricesForDeliveries(
  deliveries: { milk_pack_id: string; date: string }[]
): Promise<Map<string, number>> {
  const priceKeys = new Set<string>();
  for (const delivery of deliveries) {
    priceKeys.add(`${delivery.milk_pack_id}:${delivery.date}`);
  }

  const priceEntries = await Promise.all(
    Array.from(priceKeys).map(async (key) => {
      const [milkPackId, date] = key.split(':');
      const { data, error } = await supabase.rpc('get_milk_price_on_date', {
        p_milk_pack_id: milkPackId,
        p_date: date,
      });
      if (error) throw error;
      return [key, Number(data ?? 0)] as const;
    })
  );

  return new Map(priceEntries);
}

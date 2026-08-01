import { supabase } from './supabase';
import type { Customer, Delivery, DeliveryInsert, DeliveryStatus, DeliveryUpdate, MilkPack } from '../types';

export interface DeliveryWithRelations extends Delivery {
  customer: Pick<Customer, 'id' | 'name' | 'mobile' | 'area'>;
  milk_pack: Pick<MilkPack, 'id' | 'brand_name' | 'pack_name' | 'size' | 'unit'>;
}

export interface DeliveryStats {
  total: number;
  delivered: number;
  pending: number;
  notDelivered: number;
  holiday: number;
  cancelled: number;
}

interface EligibleSubscriptionRow {
  id: string;
  customer_id: string;
  milk_pack_id: string;
  morning_qty: number;
  evening_qty: number;
  start_date: string;
  end_date: string | null;
}

/**
 * Creates delivery records for every active subscription of every active,
 * non-deleted customer, for the given date. Subscriptions that haven't
 * started yet (start_date > date) or have already ended (end_date < date)
 * are skipped. A morning row is created only if morning_qty > 0, an evening
 * row only if evening_qty > 0. Existing date+subscription+morning/evening
 * rows are left untouched (safe to call more than once for the same date).
 * Returns the number of rows actually created.
 */
export async function generateDeliveries(date: string): Promise<number> {
  const { data: subscriptions, error: subscriptionsError } = await supabase
    .from('customer_subscriptions')
    .select('id, customer_id, milk_pack_id, morning_qty, evening_qty, start_date, end_date, customers!inner(is_active, is_deleted)')
    .eq('is_active', true)
    .eq('customers.is_active', true)
    .eq('customers.is_deleted', false)
    .lte('start_date', date);

  if (subscriptionsError) throw subscriptionsError;

  const eligible = (subscriptions ?? []).filter(
    (sub) => !sub.end_date || sub.end_date >= date
  ) as unknown as EligibleSubscriptionRow[];

  if (eligible.length === 0) return 0;

  const { data: existing, error: existingError } = await supabase
    .from('daily_deliveries')
    .select('subscription_id, is_morning')
    .eq('date', date);

  if (existingError) throw existingError;

  const existingKeys = new Set(
    (existing ?? []).map((row) => `${row.subscription_id}:${row.is_morning}`)
  );

  const rowsToInsert: DeliveryInsert[] = [];

  for (const sub of eligible) {
    if (sub.morning_qty > 0 && !existingKeys.has(`${sub.id}:true`)) {
      rowsToInsert.push({
        customer_id: sub.customer_id,
        subscription_id: sub.id,
        milk_pack_id: sub.milk_pack_id,
        date,
        quantity: sub.morning_qty,
        is_morning: true,
        status: 'pending',
      });
    }
    if (sub.evening_qty > 0 && !existingKeys.has(`${sub.id}:false`)) {
      rowsToInsert.push({
        customer_id: sub.customer_id,
        subscription_id: sub.id,
        milk_pack_id: sub.milk_pack_id,
        date,
        quantity: sub.evening_qty,
        is_morning: false,
        status: 'pending',
      });
    }
  }

  if (rowsToInsert.length === 0) return 0;

  const { error: insertError } = await supabase.from('daily_deliveries').insert(rowsToInsert);
  if (insertError) throw insertError;

  return rowsToInsert.length;
}

const DELIVERY_WITH_RELATIONS_SELECT =
  '*, customer:customers(id, name, mobile, area), milk_pack:milk_packs(id, brand_name, pack_name, size, unit)';

export async function getByDate(date: string): Promise<DeliveryWithRelations[]> {
  const { data, error } = await supabase
    .from('daily_deliveries')
    .select(DELIVERY_WITH_RELATIONS_SELECT)
    .eq('date', date);

  if (error) throw error;
  return data as unknown as DeliveryWithRelations[];
}

export async function getByDateRange(from: string, to: string): Promise<DeliveryWithRelations[]> {
  const { data, error } = await supabase
    .from('daily_deliveries')
    .select(DELIVERY_WITH_RELATIONS_SELECT)
    .gte('date', from)
    .lte('date', to);

  if (error) throw error;
  return data as unknown as DeliveryWithRelations[];
}

export async function updateStatus(
  id: string,
  status: DeliveryStatus,
  deliveredBy?: string,
  notes?: string
): Promise<Delivery> {
  const updates: DeliveryUpdate = { status };
  if (deliveredBy !== undefined) updates.delivered_by = deliveredBy;
  if (notes !== undefined) updates.notes = notes;

  const { data, error } = await supabase
    .from('daily_deliveries')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function getStats(date: string): Promise<DeliveryStats> {
  const { data, error } = await supabase.from('daily_deliveries').select('status').eq('date', date);
  if (error) throw error;

  const stats: DeliveryStats = {
    total: data.length,
    delivered: 0,
    pending: 0,
    notDelivered: 0,
    holiday: 0,
    cancelled: 0,
  };

  for (const row of data) {
    switch (row.status) {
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

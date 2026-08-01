import { supabase } from './supabase';
import type {
  Customer,
  CustomerFilters,
  CustomerInsert,
  CustomerSubscription,
  CustomerSubscriptionInsert,
  CustomerSubscriptionUpdate,
  CustomerUpdate,
  CustomerWithSubscriptions,
} from '../types';

const CUSTOMER_WITH_SUBSCRIPTIONS_SELECT =
  '*, subscriptions:customer_subscriptions(*, milk_pack:milk_packs(*))';

export interface CustomerCounts {
  total: number;
  active: number;
}

export async function getCounts(): Promise<CustomerCounts> {
  const { count: total, error: totalError } = await supabase
    .from('customers')
    .select('*', { count: 'exact', head: true })
    .eq('is_deleted', false);
  if (totalError) throw totalError;

  const { count: active, error: activeError } = await supabase
    .from('customers')
    .select('*', { count: 'exact', head: true })
    .eq('is_deleted', false)
    .eq('is_active', true);
  if (activeError) throw activeError;

  return { total: total ?? 0, active: active ?? 0 };
}

export async function getAll(filters?: CustomerFilters): Promise<CustomerWithSubscriptions[]> {
  let query = supabase
    .from('customers')
    .select(CUSTOMER_WITH_SUBSCRIPTIONS_SELECT)
    .eq('is_deleted', false);

  if (filters?.isActive !== undefined) {
    query = query.eq('is_active', filters.isActive);
  }
  if (filters?.area) {
    query = query.eq('area', filters.area);
  }

  const { data, error } = await query.order('name', { ascending: true });
  if (error) throw error;
  return data as unknown as CustomerWithSubscriptions[];
}

export async function getById(id: string): Promise<CustomerWithSubscriptions | null> {
  const { data, error } = await supabase
    .from('customers')
    .select(CUSTOMER_WITH_SUBSCRIPTIONS_SELECT)
    .eq('id', id)
    .eq('is_deleted', false)
    .maybeSingle();

  if (error) throw error;
  return data as unknown as CustomerWithSubscriptions | null;
}

export async function create(
  customer: CustomerInsert,
  subscriptions: Omit<CustomerSubscriptionInsert, 'customer_id'>[]
): Promise<CustomerWithSubscriptions> {
  const { data: createdCustomer, error: customerError } = await supabase
    .from('customers')
    .insert(customer)
    .select('*')
    .single();

  if (customerError) throw customerError;

  if (subscriptions.length > 0) {
    const { error: subscriptionError } = await supabase
      .from('customer_subscriptions')
      .insert(subscriptions.map((sub) => ({ ...sub, customer_id: createdCustomer.id })));

    if (subscriptionError) throw subscriptionError;
  }

  const withSubscriptions = await getById(createdCustomer.id);
  if (!withSubscriptions) throw new Error('Failed to load newly created customer');
  return withSubscriptions;
}

export async function update(id: string, data: CustomerUpdate): Promise<Customer> {
  const { data: updated, error } = await supabase
    .from('customers')
    .update(data)
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return updated;
}

export async function addSubscription(
  customerId: string,
  subscription: Omit<CustomerSubscriptionInsert, 'customer_id'>
): Promise<CustomerSubscription> {
  const { data, error } = await supabase
    .from('customer_subscriptions')
    .insert({ ...subscription, customer_id: customerId })
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function updateSubscription(
  id: string,
  data: CustomerSubscriptionUpdate
): Promise<CustomerSubscription> {
  const { data: updated, error } = await supabase
    .from('customer_subscriptions')
    .update(data)
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return updated;
}

/** Soft deactivate — sets is_active=false rather than deleting the row, preserving delivery/invoice history. */
export async function removeSubscription(id: string): Promise<void> {
  const { error } = await supabase
    .from('customer_subscriptions')
    .update({ is_active: false })
    .eq('id', id);

  if (error) throw error;
}

/**
 * Pauses the customer and every subscription they have, so nothing generates
 * deliveries while paused. See resumeCustomer for the symmetric reactivation.
 */
export async function pauseCustomer(id: string): Promise<void> {
  const { error: customerError } = await supabase
    .from('customers')
    .update({ is_active: false })
    .eq('id', id);

  if (customerError) throw customerError;

  const { error: subscriptionError } = await supabase
    .from('customer_subscriptions')
    .update({ is_active: false })
    .eq('customer_id', id);

  if (subscriptionError) throw subscriptionError;
}

/**
 * Reactivates the customer and every one of their subscriptions. Note this
 * will also re-enable subscriptions that were individually removed (soft
 * deactivated) before the pause — there is no separate flag to distinguish
 * "removed" from "paused-by-customer-pause" in the current schema.
 */
export async function resumeCustomer(id: string): Promise<void> {
  const { error: customerError } = await supabase
    .from('customers')
    .update({ is_active: true })
    .eq('id', id);

  if (customerError) throw customerError;

  const { error: subscriptionError } = await supabase
    .from('customer_subscriptions')
    .update({ is_active: true })
    .eq('customer_id', id);

  if (subscriptionError) throw subscriptionError;
}

export async function softDelete(id: string): Promise<void> {
  const { error } = await supabase.from('customers').update({ is_deleted: true }).eq('id', id);
  if (error) throw error;
}

export async function search(query: string): Promise<Customer[]> {
  const pattern = `%${query}%`;
  const { data, error } = await supabase
    .from('customers')
    .select('*')
    .eq('is_deleted', false)
    .or(`name.ilike.${pattern},mobile.ilike.${pattern},area.ilike.${pattern}`)
    .order('name', { ascending: true });

  if (error) throw error;
  return data;
}

export async function getOutstandingMap(customerIds: string[]): Promise<Map<string, number>> {
  if (customerIds.length === 0) return new Map();

  const { data, error } = await supabase
    .from('outstanding_ledger')
    .select('customer_id, year, month, current_outstanding')
    .in('customer_id', customerIds)
    .order('year', { ascending: false })
    .order('month', { ascending: false });

  if (error) throw error;

  const map = new Map<string, number>();
  for (const row of data) {
    if (!map.has(row.customer_id)) {
      map.set(row.customer_id, row.current_outstanding);
    }
  }
  return map;
}

export async function getOutstanding(customerId: string): Promise<number> {
  const map = await getOutstandingMap([customerId]);
  return map.get(customerId) ?? 0;
}

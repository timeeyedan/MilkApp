import { supabase } from './supabase';
import type { Customer, ExtraMilk, ExtraMilkInsert, MilkPack } from '../types';

export interface ExtraMilkWithRelations extends ExtraMilk {
  customer: Pick<Customer, 'id' | 'name' | 'mobile' | 'area'>;
  milk_pack: Pick<MilkPack, 'id' | 'brand_name' | 'pack_name' | 'size' | 'unit'>;
}

const EXTRA_MILK_WITH_RELATIONS_SELECT =
  '*, customer:customers(id, name, mobile, area), milk_pack:milk_packs(id, brand_name, pack_name, size, unit)';

/**
 * Price is always captured server-side from the milk pack's current
 * selling_price at creation time, rather than trusting a client-supplied
 * value, so a stale/tampered price on the form can never persist.
 */
export async function create(data: Omit<ExtraMilkInsert, 'price'>): Promise<ExtraMilk> {
  const { data: pack, error: packError } = await supabase
    .from('milk_packs')
    .select('selling_price')
    .eq('id', data.milk_pack_id)
    .single();

  if (packError) throw packError;

  const { data: created, error } = await supabase
    .from('extra_milk')
    .insert({ ...data, price: pack.selling_price })
    .select('*')
    .single();

  if (error) throw error;
  return created;
}

export async function getByDate(date: string): Promise<ExtraMilkWithRelations[]> {
  const { data, error } = await supabase
    .from('extra_milk')
    .select(EXTRA_MILK_WITH_RELATIONS_SELECT)
    .eq('date', date)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data as unknown as ExtraMilkWithRelations[];
}

export async function getByCustomer(customerId: string): Promise<ExtraMilkWithRelations[]> {
  const { data, error } = await supabase
    .from('extra_milk')
    .select(EXTRA_MILK_WITH_RELATIONS_SELECT)
    .eq('customer_id', customerId)
    .order('date', { ascending: false });

  if (error) throw error;
  return data as unknown as ExtraMilkWithRelations[];
}

export async function getByDateRange(from: string, to: string): Promise<ExtraMilkWithRelations[]> {
  const { data, error } = await supabase
    .from('extra_milk')
    .select(EXTRA_MILK_WITH_RELATIONS_SELECT)
    .gte('date', from)
    .lte('date', to)
    .order('date', { ascending: false });

  if (error) throw error;
  return data as unknown as ExtraMilkWithRelations[];
}

export async function remove(id: string): Promise<void> {
  const { error } = await supabase.from('extra_milk').delete().eq('id', id);
  if (error) throw error;
}

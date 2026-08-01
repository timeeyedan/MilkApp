import { supabase } from './supabase';
import type { MilkPack, MilkPackInsert, MilkPackUpdate } from '../types';

export async function getAll(): Promise<MilkPack[]> {
  const { data, error } = await supabase
    .from('milk_packs')
    .select('*')
    .order('brand_name', { ascending: true })
    .order('pack_name', { ascending: true });

  if (error) throw error;
  return data;
}

export async function getById(id: string): Promise<MilkPack | null> {
  const { data, error } = await supabase.from('milk_packs').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function create(input: MilkPackInsert): Promise<MilkPack> {
  const { data, error } = await supabase.from('milk_packs').insert(input).select('*').single();
  if (error) throw error;
  return data;
}

export async function update(id: string, input: MilkPackUpdate): Promise<MilkPack> {
  const { data, error } = await supabase
    .from('milk_packs')
    .update(input)
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function toggleStatus(id: string, isActive: boolean): Promise<MilkPack> {
  return update(id, { is_active: isActive });
}

/**
 * The live schema has no `is_deleted` column on milk_packs (only `is_active`),
 * so soft delete is implemented as deactivation to preserve FK integrity for
 * historical invoices/price history referencing this pack.
 */
export async function softDelete(id: string): Promise<void> {
  await update(id, { is_active: false });
}

import { supabase } from './supabase';
import type { ShopSettings, ShopSettingsUpdate } from '../types';

export async function getSettings(): Promise<ShopSettings | null> {
  const { data, error } = await supabase.from('settings').select('*').limit(1).maybeSingle();
  if (error) throw error;
  return data;
}

/** Updates the single settings row, creating it if it doesn't exist yet. */
export async function updateSettings(data: ShopSettingsUpdate): Promise<ShopSettings> {
  const existing = await getSettings();

  if (existing) {
    const { data: updated, error } = await supabase
      .from('settings')
      .update(data)
      .eq('id', existing.id)
      .select('*')
      .single();
    if (error) throw error;
    return updated;
  }

  const { data: created, error } = await supabase.from('settings').insert(data).select('*').single();
  if (error) throw error;
  return created;
}

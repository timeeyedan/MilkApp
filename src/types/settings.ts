import type { Database } from './database.types';

export type ShopSettings = Database['public']['Tables']['settings']['Row'];
export type ShopSettingsInsert = Database['public']['Tables']['settings']['Insert'];
export type ShopSettingsUpdate = Database['public']['Tables']['settings']['Update'];

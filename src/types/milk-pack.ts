import type { Database, MilkPackUnit } from './database.types';

export type MilkPack = Database['public']['Tables']['milk_packs']['Row'];
export type MilkPackInsert = Database['public']['Tables']['milk_packs']['Insert'];
export type MilkPackUpdate = Database['public']['Tables']['milk_packs']['Update'];

export type MilkPackPriceHistory = Database['public']['Tables']['milk_pack_price_history']['Row'];
export type MilkPackPriceHistoryInsert =
  Database['public']['Tables']['milk_pack_price_history']['Insert'];

export type { MilkPackUnit };

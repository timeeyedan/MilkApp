import type { Database, DeliveryStatus } from './database.types';

export type Delivery = Database['public']['Tables']['daily_deliveries']['Row'];
export type DeliveryInsert = Database['public']['Tables']['daily_deliveries']['Insert'];
export type DeliveryUpdate = Database['public']['Tables']['daily_deliveries']['Update'];

export type ExtraMilk = Database['public']['Tables']['extra_milk']['Row'];
export type ExtraMilkInsert = Database['public']['Tables']['extra_milk']['Insert'];

export type { DeliveryStatus };

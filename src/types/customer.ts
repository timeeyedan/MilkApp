import type { Database } from './database.types';
import type { MilkPack } from './milk-pack';

export type Customer = Database['public']['Tables']['customers']['Row'];
export type CustomerInsert = Database['public']['Tables']['customers']['Insert'];
export type CustomerUpdate = Database['public']['Tables']['customers']['Update'];

export type CustomerSubscription = Database['public']['Tables']['customer_subscriptions']['Row'];
export type CustomerSubscriptionInsert =
  Database['public']['Tables']['customer_subscriptions']['Insert'];
export type CustomerSubscriptionUpdate =
  Database['public']['Tables']['customer_subscriptions']['Update'];

export interface CustomerSubscriptionWithPack extends CustomerSubscription {
  milk_pack: MilkPack;
}

export interface CustomerWithSubscriptions extends Customer {
  subscriptions: CustomerSubscriptionWithPack[];
}

export interface CustomerFilters {
  isActive?: boolean;
  area?: string;
}

export type PreferredDeliveryTime = 'morning' | 'evening' | 'both';

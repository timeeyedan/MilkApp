export * from './database.types';
export * from './customer';
export * from './milk-pack';
export * from './delivery';
export * from './invoice';
export * from './payment';
export * from './settings';

import type { Database } from './database.types';

export type AppUser = Database['public']['Tables']['users']['Row'];

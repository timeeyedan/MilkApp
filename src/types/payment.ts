import type { Database, PaymentMethod } from './database.types';

export type Payment = Database['public']['Tables']['payments']['Row'];
export type PaymentInsert = Database['public']['Tables']['payments']['Insert'];
export type PaymentUpdate = Database['public']['Tables']['payments']['Update'];

export type OutstandingLedgerEntry = Database['public']['Tables']['outstanding_ledger']['Row'];

export type { PaymentMethod };

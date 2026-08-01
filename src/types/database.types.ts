export type UserRole = 'owner' | 'delivery_staff';

export type DeliveryStatus = 'pending' | 'delivered' | 'not_delivered' | 'holiday' | 'cancelled';

export type InvoiceStatus = 'unpaid' | 'partially_paid' | 'paid';

export type InvoiceItemType = 'regular' | 'extra' | 'cancelled';

export type PaymentMethod = 'cash' | 'upi' | 'bank_transfer';

export type MilkPackUnit = 'ml' | 'L';

type NoRelations = [];

export interface Database {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          email: string;
          name: string;
          role: UserRole;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['users']['Row']> & {
          id?: string;
          email: string;
        };
        Update: Partial<Database['public']['Tables']['users']['Row']>;
        Relationships: NoRelations;
      };
      customers: {
        Row: {
          id: string;
          name: string;
          mobile: string;
          alternate_number: string | null;
          address: string | null;
          area: string | null;
          lat: number | null;
          lng: number | null;
          preferred_delivery_time: string;
          is_active: boolean;
          is_deleted: boolean;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['customers']['Row']> & {
          id?: string;
          name: string;
          mobile: string;
        };
        Update: Partial<Database['public']['Tables']['customers']['Row']>;
        Relationships: NoRelations;
      };
      milk_packs: {
        Row: {
          id: string;
          brand_name: string;
          pack_name: string;
          size: string;
          unit: string;
          selling_price: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['milk_packs']['Row']> & {
          id?: string;
          brand_name: string;
          pack_name: string;
          size: string;
          unit: string;
          selling_price: number;
        };
        Update: Partial<Database['public']['Tables']['milk_packs']['Row']>;
        Relationships: NoRelations;
      };
      milk_pack_price_history: {
        Row: {
          id: string;
          milk_pack_id: string;
          price: number;
          effective_date: string;
          created_at: string;
        };
        Insert: Partial<Database['public']['Tables']['milk_pack_price_history']['Row']> & {
          id?: string;
          milk_pack_id: string;
          price: number;
        };
        Update: Partial<Database['public']['Tables']['milk_pack_price_history']['Row']>;
        Relationships: NoRelations;
      };
      customer_subscriptions: {
        Row: {
          id: string;
          customer_id: string;
          milk_pack_id: string;
          quantity: number;
          is_morning: boolean;
          is_evening: boolean;
          morning_qty: number;
          evening_qty: number;
          start_date: string;
          end_date: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['customer_subscriptions']['Row']> & {
          id?: string;
          customer_id: string;
          milk_pack_id: string;
        };
        Update: Partial<Database['public']['Tables']['customer_subscriptions']['Row']>;
        Relationships: NoRelations;
      };
      daily_deliveries: {
        Row: {
          id: string;
          customer_id: string;
          subscription_id: string | null;
          milk_pack_id: string;
          date: string;
          quantity: number;
          is_morning: boolean;
          status: DeliveryStatus;
          delivered_by: string | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['daily_deliveries']['Row']> & {
          id?: string;
          customer_id: string;
          milk_pack_id: string;
        };
        Update: Partial<Database['public']['Tables']['daily_deliveries']['Row']>;
        Relationships: NoRelations;
      };
      extra_milk: {
        Row: {
          id: string;
          customer_id: string;
          milk_pack_id: string;
          date: string;
          quantity: number;
          price: number;
          notes: string | null;
          created_at: string;
        };
        Insert: Partial<Database['public']['Tables']['extra_milk']['Row']> & {
          id?: string;
          customer_id: string;
          milk_pack_id: string;
          price: number;
        };
        Update: Partial<Database['public']['Tables']['extra_milk']['Row']>;
        Relationships: NoRelations;
      };
      invoices: {
        Row: {
          id: string;
          invoice_number: string;
          customer_id: string;
          month: number;
          year: number;
          regular_amount: number;
          extra_amount: number;
          cancelled_amount: number;
          previous_outstanding: number;
          grand_total: number;
          status: InvoiceStatus;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['invoices']['Row']> & {
          id?: string;
          // invoice_number is auto-generated by a DB trigger (INV-YYYY-MM-XXXX) — never set client-side.
          customer_id: string;
          month: number;
          year: number;
        };
        Update: Partial<Database['public']['Tables']['invoices']['Row']>;
        Relationships: NoRelations;
      };
      invoice_items: {
        Row: {
          id: string;
          invoice_id: string;
          date: string;
          milk_pack_id: string;
          quantity: number;
          unit_price: number;
          amount: number;
          type: InvoiceItemType;
          created_at: string;
        };
        Insert: Partial<Database['public']['Tables']['invoice_items']['Row']> & {
          id?: string;
          invoice_id: string;
          date: string;
          milk_pack_id: string;
          unit_price: number;
          amount: number;
        };
        Update: Partial<Database['public']['Tables']['invoice_items']['Row']>;
        Relationships: NoRelations;
      };
      payments: {
        Row: {
          id: string;
          customer_id: string;
          invoice_id: string | null;
          amount: number;
          payment_method: PaymentMethod;
          notes: string | null;
          payment_date: string;
          created_at: string;
        };
        Insert: Partial<Database['public']['Tables']['payments']['Row']> & {
          id?: string;
          customer_id: string;
          amount: number;
        };
        Update: Partial<Database['public']['Tables']['payments']['Row']>;
        Relationships: NoRelations;
      };
      outstanding_ledger: {
        Row: {
          id: string;
          customer_id: string;
          month: number;
          year: number;
          previous_outstanding: number;
          current_bill: number;
          paid_amount: number;
          current_outstanding: number;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['outstanding_ledger']['Row']> & {
          id?: string;
          customer_id: string;
          month: number;
          year: number;
        };
        Update: Partial<Database['public']['Tables']['outstanding_ledger']['Row']>;
        Relationships: NoRelations;
      };
      settings: {
        Row: {
          id: string;
          shop_name: string;
          owner_name: string;
          address: string;
          phone: string;
          whatsapp_number: string;
          upi_id: string;
          bank_details: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['settings']['Row']> & {
          id?: string;
        };
        Update: Partial<Database['public']['Tables']['settings']['Row']>;
        Relationships: NoRelations;
      };
      audit_logs: {
        Row: {
          id: string;
          user_id: string | null;
          action: string;
          table_name: string;
          record_id: string | null;
          old_values: Record<string, unknown> | null;
          new_values: Record<string, unknown> | null;
          created_at: string;
        };
        Insert: Partial<Database['public']['Tables']['audit_logs']['Row']> & {
          id?: string;
          action: string;
          table_name: string;
        };
        Update: Partial<Database['public']['Tables']['audit_logs']['Row']>;
        Relationships: NoRelations;
      };
    };
    Views: Record<string, never>;
    Functions: {
      is_owner: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      is_authenticated: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      get_milk_price_on_date: {
        Args: { p_milk_pack_id: string; p_date: string };
        Returns: number;
      };
    };
    Enums: {
      user_role: UserRole;
      delivery_status: DeliveryStatus;
      invoice_status: InvoiceStatus;
      invoice_item_type: InvoiceItemType;
      payment_method: PaymentMethod;
    };
    CompositeTypes: Record<string, never>;
  };
}

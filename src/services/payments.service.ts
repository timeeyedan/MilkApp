import { supabase } from './supabase';
import type { Customer, Invoice, InvoiceStatus, Payment, PaymentMethod } from '../types';

export interface PaymentWithRelations extends Payment {
  customer: Pick<Customer, 'id' | 'name' | 'mobile'>;
  invoice: Pick<Invoice, 'id' | 'invoice_number'> | null;
}

export interface PaymentFilters {
  from?: string;
  to?: string;
  customerId?: string;
  method?: PaymentMethod;
}

export interface RecordPaymentInput {
  customer_id: string;
  invoice_id?: string | null;
  amount: number;
  payment_method: PaymentMethod;
  payment_date: string;
  notes?: string | null;
}

/**
 * Records a payment, then:
 * - if tied to an invoice: recomputes that invoice's total paid and sets its
 *   status to 'paid' (totalPaid >= grand_total) or 'partially_paid';
 * - applies the payment to the outstanding_ledger row for the relevant
 *   month/year (the invoice's month/year if one was selected, otherwise the
 *   customer's most recent ledger period — payments aren't required to be
 *   tied to a specific invoice per the add-payment screen).
 */
export async function recordPayment(input: RecordPaymentInput): Promise<Payment> {
  const { data: payment, error: paymentError } = await supabase
    .from('payments')
    .insert(input)
    .select('*')
    .single();
  if (paymentError) throw paymentError;

  let targetMonth: number | null = null;
  let targetYear: number | null = null;

  if (input.invoice_id) {
    const { data: invoice, error: invoiceError } = await supabase
      .from('invoices')
      .select('id, grand_total, month, year')
      .eq('id', input.invoice_id)
      .single();
    if (invoiceError) throw invoiceError;

    targetMonth = invoice.month;
    targetYear = invoice.year;

    const { data: paymentsForInvoice, error: paymentsError } = await supabase
      .from('payments')
      .select('amount')
      .eq('invoice_id', input.invoice_id);
    if (paymentsError) throw paymentsError;

    const totalPaid = (paymentsForInvoice ?? []).reduce((sum, row) => sum + row.amount, 0);
    const newStatus: InvoiceStatus = totalPaid >= invoice.grand_total ? 'paid' : 'partially_paid';

    const { error: statusError } = await supabase
      .from('invoices')
      .update({ status: newStatus })
      .eq('id', invoice.id);
    if (statusError) throw statusError;
  } else {
    const { data: latestLedger, error: latestLedgerError } = await supabase
      .from('outstanding_ledger')
      .select('month, year')
      .eq('customer_id', input.customer_id)
      .order('year', { ascending: false })
      .order('month', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (latestLedgerError) throw latestLedgerError;

    if (latestLedger) {
      targetMonth = latestLedger.month;
      targetYear = latestLedger.year;
    }
  }

  if (targetMonth !== null && targetYear !== null) {
    const { data: ledgerRow, error: ledgerFetchError } = await supabase
      .from('outstanding_ledger')
      .select('id, paid_amount, current_outstanding')
      .eq('customer_id', input.customer_id)
      .eq('month', targetMonth)
      .eq('year', targetYear)
      .maybeSingle();
    if (ledgerFetchError) throw ledgerFetchError;

    if (ledgerRow) {
      const { error: ledgerUpdateError } = await supabase
        .from('outstanding_ledger')
        .update({
          paid_amount: ledgerRow.paid_amount + input.amount,
          current_outstanding: ledgerRow.current_outstanding - input.amount,
        })
        .eq('id', ledgerRow.id);
      if (ledgerUpdateError) throw ledgerUpdateError;
    }
  }

  return payment;
}

export async function getPayments(filters?: PaymentFilters): Promise<PaymentWithRelations[]> {
  let query = supabase
    .from('payments')
    .select('*, customer:customers(id, name, mobile), invoice:invoices(id, invoice_number)')
    .order('payment_date', { ascending: false });

  if (filters?.from) query = query.gte('payment_date', filters.from);
  if (filters?.to) query = query.lte('payment_date', filters.to);
  if (filters?.customerId) query = query.eq('customer_id', filters.customerId);
  if (filters?.method) query = query.eq('payment_method', filters.method);

  const { data, error } = await query;
  if (error) throw error;
  return data as unknown as PaymentWithRelations[];
}

export async function getByCustomer(customerId: string): Promise<Payment[]> {
  const { data, error } = await supabase
    .from('payments')
    .select('*')
    .eq('customer_id', customerId)
    .order('payment_date', { ascending: false });

  if (error) throw error;
  return data;
}

export async function getByInvoice(invoiceId: string): Promise<Payment[]> {
  const { data, error } = await supabase
    .from('payments')
    .select('*')
    .eq('invoice_id', invoiceId)
    .order('payment_date', { ascending: false });

  if (error) throw error;
  return data;
}

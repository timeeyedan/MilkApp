import { supabase } from './supabase';
import * as deliveriesService from './deliveries.service';
import * as billingService from './billing.service';
import * as paymentsService from './payments.service';
import * as outstandingService from './outstanding.service';
import * as extraMilkService from './extraMilk.service';
import { monthDateRange } from '../utils/date';
import type { PaymentMethod } from '../types';

export interface MilkSalesSummaryRow {
  milkPackId: string;
  brandName: string;
  packName: string;
  regularQuantity: number;
  extraQuantity: number;
  totalQuantity: number;
  totalRevenue: number;
}

export async function dailyDeliveryReport(date: string) {
  return deliveriesService.getByDate(date);
}

export async function monthlyDeliveryReport(month: number, year: number) {
  const { start, end } = monthDateRange(month, year);
  return deliveriesService.getByDateRange(start, end);
}

export async function monthlyBillingReport(month: number, year: number) {
  return billingService.getInvoices(month, year);
}

export async function paymentReport(fromDate: string, toDate: string, method?: PaymentMethod) {
  return paymentsService.getPayments({ from: fromDate, to: toDate, method });
}

export async function outstandingReport() {
  return outstandingService.getAllWithDues();
}

export async function customerLedger(customerId: string) {
  return outstandingService.getCustomerLedger(customerId);
}

export async function extraMilkReport(fromDate: string, toDate: string) {
  return extraMilkService.getByDateRange(fromDate, toDate);
}

/**
 * Total regular (delivered) + extra milk quantity and revenue per milk
 * pack for the month. Regular-delivery revenue uses the same historical
 * price_history lookup as billing (never the pack's current selling_price);
 * extra milk uses the price already captured on each extra_milk row.
 */
export async function milkSalesSummary(month: number, year: number): Promise<MilkSalesSummaryRow[]> {
  const { start, end } = monthDateRange(month, year);

  const { data: deliveries, error: deliveriesError } = await supabase
    .from('daily_deliveries')
    .select('milk_pack_id, date, quantity')
    .eq('status', 'delivered')
    .gte('date', start)
    .lte('date', end);
  if (deliveriesError) throw deliveriesError;

  const { data: extraRows, error: extraError } = await supabase
    .from('extra_milk')
    .select('milk_pack_id, date, quantity, price')
    .gte('date', start)
    .lte('date', end);
  if (extraError) throw extraError;

  const priceByKey = await billingService.resolvePricesForDeliveries(deliveries ?? []);

  const { data: milkPacks, error: packsError } = await supabase
    .from('milk_packs')
    .select('id, brand_name, pack_name');
  if (packsError) throw packsError;

  const packById = new Map((milkPacks ?? []).map((pack) => [pack.id, pack]));
  const summaryByPack = new Map<string, MilkSalesSummaryRow>();

  const ensureRow = (packId: string): MilkSalesSummaryRow => {
    let row = summaryByPack.get(packId);
    if (!row) {
      const pack = packById.get(packId);
      row = {
        milkPackId: packId,
        brandName: pack?.brand_name ?? 'Unknown',
        packName: pack?.pack_name ?? '',
        regularQuantity: 0,
        extraQuantity: 0,
        totalQuantity: 0,
        totalRevenue: 0,
      };
      summaryByPack.set(packId, row);
    }
    return row;
  };

  for (const delivery of deliveries ?? []) {
    const row = ensureRow(delivery.milk_pack_id);
    const price = priceByKey.get(`${delivery.milk_pack_id}:${delivery.date}`) ?? 0;
    row.regularQuantity += delivery.quantity;
    row.totalQuantity += delivery.quantity;
    row.totalRevenue += price * delivery.quantity;
  }

  for (const extra of extraRows ?? []) {
    const row = ensureRow(extra.milk_pack_id);
    row.extraQuantity += extra.quantity;
    row.totalQuantity += extra.quantity;
    row.totalRevenue += extra.price * extra.quantity;
  }

  return Array.from(summaryByPack.values()).sort((a, b) => b.totalRevenue - a.totalRevenue);
}

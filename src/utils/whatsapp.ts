import { Alert } from 'react-native';
import * as Linking from 'expo-linking';
import * as Clipboard from 'expo-clipboard';
import { formatINR } from './currency';

const INDIA_COUNTRY_CODE = '91';

export function buildWhatsAppUrl(mobile: string, message?: string): string {
  const digitsOnly = mobile.replace(/\D/g, '');
  const withCountryCode = digitsOnly.startsWith(INDIA_COUNTRY_CODE)
    ? digitsOnly
    : `${INDIA_COUNTRY_CODE}${digitsOnly}`;

  const query = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${withCountryCode}${query}`;
}

export interface ReminderMessageInput {
  customerName: string;
  monthLabel: string;
  regularAmount: number;
  extraAmount: number;
  previousOutstanding: number;
  grandTotal: number;
  shopName: string;
}

export function buildReminderMessage(input: ReminderMessageInput): string {
  return `Hello ${input.customerName},
Your milk bill for ${input.monthLabel} is ready.
Regular Milk: ${formatINR(input.regularAmount)}
Extra Milk: ${formatINR(input.extraAmount)}
Previous Outstanding: ${formatINR(input.previousOutstanding)}
Total Amount Payable: ${formatINR(input.grandTotal)}
Kindly make the payment at your earliest convenience.
Thank you.
- ${input.shopName}`;
}

function offerToCopyMessage(message: string): void {
  Alert.alert('WhatsApp not found', 'WhatsApp is not installed on this device.', [
    { text: 'Copy Message', onPress: () => void Clipboard.setStringAsync(message) },
    { text: 'Cancel', style: 'cancel' },
  ]);
}

/**
 * Opens WhatsApp with the given message pre-filled. Detects whether
 * WhatsApp is installed via the `whatsapp://` scheme first; if not (or if
 * opening fails for any reason), falls back to an alert offering to copy
 * the message to the clipboard instead.
 *
 * Note: on Android 11+, `Linking.canOpenURL('whatsapp://send')` can return
 * false even when WhatsApp IS installed unless the app's manifest declares
 * a `<queries>` entry for the whatsapp package — this project doesn't add
 * that native config, so the "not found" fallback may fire as a false
 * positive on some Android versions/builds.
 */
export async function sendWhatsApp(phone: string, message: string): Promise<void> {
  const isInstalled = await Linking.canOpenURL('whatsapp://send');

  if (!isInstalled) {
    offerToCopyMessage(message);
    return;
  }

  try {
    await Linking.openURL(buildWhatsAppUrl(phone, message));
  } catch {
    offerToCopyMessage(message);
  }
}

/** @deprecated use sendWhatsApp, which also handles WhatsApp not being installed. */
export async function openWhatsApp(mobile: string, message?: string): Promise<void> {
  await sendWhatsApp(mobile, message ?? '');
}

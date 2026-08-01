export function formatINR(amount: number): string {
  const isNegative = amount < 0;
  const absolute = Math.abs(amount);
  const [wholePart, decimalPart] = absolute.toFixed(2).split('.');

  const lastThree = wholePart.slice(-3);
  const otherDigits = wholePart.slice(0, -3);
  const grouped = otherDigits
    ? `${otherDigits.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${lastThree}`
    : lastThree;

  const formatted = decimalPart === '00' ? grouped : `${grouped}.${decimalPart}`;

  return `${isNegative ? '-' : ''}₹${formatted}`;
}

import type { ComponentProps } from 'react';
import { Text } from 'react-native-paper';
import { formatINR } from '../utils/currency';

interface CurrencyTextProps extends Omit<ComponentProps<typeof Text>, 'children'> {
  amount: number;
}

export function CurrencyText({ amount, style, ...rest }: CurrencyTextProps) {
  return (
    <Text {...rest} style={style}>
      {formatINR(amount)}
    </Text>
  );
}

import React, { useMemo } from 'react';
import { View, Text, type StyleProp, type ViewStyle } from 'react-native';
import {
  resolveProductDisplayPrices,
  productPriceTextStyles,
  type MoneyInput,
  type ProductPriceSize,
} from '@/utils/money';

type Props = MoneyInput & {
  size?: ProductPriceSize;
  style?: StyleProp<ViewStyle>;
};

export function ProductPriceDisplay({
  size = 'sm',
  style,
  price,
  compareAtPrice,
  priceAmount,
  compareAtPriceAmount,
  currencyCode,
  variants,
}: Props) {
  const { current, compareAt } = useMemo(
    () =>
      resolveProductDisplayPrices({
        price,
        compareAtPrice,
        priceAmount,
        compareAtPriceAmount,
        currencyCode,
        variants,
      }),
    [price, compareAtPrice, priceAmount, compareAtPriceAmount, currencyCode, variants]
  );
  const textStyles = productPriceTextStyles(size);

  return (
    <View style={[{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline' }, style]}>
      {compareAt ? (
        <Text style={textStyles.compare} accessibilityLabel={`Original price ${compareAt}`}>
          {compareAt}
        </Text>
      ) : null}
      <Text style={textStyles.current} accessibilityLabel={`Price ${current}`}>
        {current}
      </Text>
    </View>
  );
}

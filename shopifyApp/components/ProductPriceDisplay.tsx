import React, { useMemo } from 'react';
import { View, Text, type StyleProp, type ViewStyle } from 'react-native';
import {
  resolveProductDisplayPrices,
  productPriceTextStyles,
  type MoneyInput,
  type ProductPriceSize,
  formatMoney,
} from '@/utils/money';
import { priceRangeOf } from '@/utils/variantPricing';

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
  // Sizes with different prices: show "From <lowest in-stock price>" instead of one size's price.
  const range = useMemo(() => (variants ? priceRangeOf({ variants }) : null), [variants]);
  const textStyles = productPriceTextStyles(size);
  if (range?.varies) {
    const from = `From ${formatMoney(range.min, range.currencyCode)}`;
    return (
      <View style={[{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline' }, style]}>
        <Text style={textStyles.current} accessibilityLabel={`Price from ${formatMoney(range.min, range.currencyCode)}`}>
          {from}
        </Text>
      </View>
    );
  }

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

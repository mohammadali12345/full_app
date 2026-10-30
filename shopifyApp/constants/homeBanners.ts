import type { ImageSourcePropType } from 'react-native';

export type HomePromoBanner = {
  id: string;
  image: ImageSourcePropType;
  /** Shopify collection handle for tap navigation */
  collectionHandle: string;
};

/** Bundled home hero promos (Arencia, Celimax, Dr. Althea). */
export const HOME_PROMO_BANNERS: HomePromoBanner[] = [
  {
    id: 'promo-arencia',
    image: require('../assets/banners/home-promo-1.png'),
    collectionHandle: 'arencia',
  },
  {
    id: 'promo-celimax',
    image: require('../assets/banners/home-promo-2.png'),
    collectionHandle: 'celimax',
  },
  {
    id: 'promo-dr-althea',
    image: require('../assets/banners/home-promo-3.png'),
    collectionHandle: 'dr-althea',
  },
];

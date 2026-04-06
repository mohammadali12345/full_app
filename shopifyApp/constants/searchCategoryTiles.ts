import type { ImageSourcePropType } from 'react-native';

/** Bundled tiles for Search → Top Categories (matches `displayTitle` from search screen). */
export const SEARCH_CATEGORY_TILE_BY_LABEL: Record<string, ImageSourcePropType> = {
  'Featured Products': require('../assets/search-categories/category-featured.png'),
  Serums: require('../assets/search-categories/category-serums.png'),
  'Sun Care': require('../assets/search-categories/category-sun-care.png'),
  'Skincare Sets': require('../assets/search-categories/category-skincare-sets.png'),
};

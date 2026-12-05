const categories = ['Tops', 'Bottoms', 'Jackets & Outerwear', 'Sets', 'Footwear', 'Accessories'];

export function visibleShopCategories(products) {
  return categories.filter(category =>
    (category !== 'Footwear' && category !== 'Accessories') ||
    products.some(product => product.category === category && product.active !== false && !product.sold)
  );
}

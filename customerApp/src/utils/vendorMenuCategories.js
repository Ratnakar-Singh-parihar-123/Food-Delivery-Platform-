export const getVendorCategoryId = category =>
  category?.id || category?._id || null;

export const getVendorCategoryItemCount = category => {
  if (Number.isFinite(Number(category?.itemCount))) {
    const explicitCount = Number(category.itemCount);
    if (explicitCount >= 0) return explicitCount;
  }
  return Array.isArray(category?.items) ? category.items.length : 0;
};

export const getVisibleVendorCategories = categories => {
  if (!Array.isArray(categories)) return [];
  return categories
    .map(category => ({
      ...category,
      id: getVendorCategoryId(category),
      itemCount: getVendorCategoryItemCount(category),
    }))
    .filter(category => category.id && category.name && category.itemCount > 0);
};

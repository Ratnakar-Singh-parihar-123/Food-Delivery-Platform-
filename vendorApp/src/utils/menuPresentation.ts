export type MenuCategoryReference = {id: string; name: string};

export type MenuListFilters = {
  search: string;
  availability: 'all' | 'available' | 'unavailable';
  categoryId: string;
};

export const getMenuCategoryReference = (item: any): MenuCategoryReference | null => {
  const category = item?.categoryId ?? item?.foodCategory ?? item?.category;
  if (!category) return null;
  if (typeof category === 'string') return {id: category, name: category};
  const id = String(category._id || category.id || category.name || '');
  if (!id) return null;
  return {id, name: String(category.name || category.title || id)};
};

export const filterVendorMenuItems = (items: any[], filters: MenuListFilters) => {
  const query = filters.search.trim().toLowerCase();
  return items.filter(item => {
    const matchesSearch = !query ||
      `${item.name || ''} ${item.description || ''}`.toLowerCase().includes(query);
    const matchesAvailability =
      filters.availability === 'all' ||
      (filters.availability === 'available' && item.isAvailable !== false) ||
      (filters.availability === 'unavailable' && item.isAvailable === false);
    const category = getMenuCategoryReference(item);
    const matchesCategory = !filters.categoryId || category?.id === filters.categoryId;
    return matchesSearch && matchesAvailability && matchesCategory;
  });
};

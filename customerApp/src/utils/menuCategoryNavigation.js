export const getMenuCategoryScrollOffset = (
  categoryId,
  sectionOffsets,
  headerOffset = 0,
) => {
  const sectionOffset = sectionOffsets[String(categoryId)];
  if (!Number.isFinite(sectionOffset)) return null;
  return Math.max(sectionOffset - headerOffset, 0);
};

export const getActiveMenuCategoryId = (
  categories,
  sectionOffsets,
  scrollOffset,
  activationLine = 160,
  scrollMetrics = {},
) => {
  if (!Array.isArray(categories) || categories.length === 0) return null;

  const lastCategory = categories[categories.length - 1];
  const lastCategoryId = String(lastCategory.id || lastCategory._id || '');
  const { contentHeight, viewportHeight } = scrollMetrics;
  if (
    lastCategoryId &&
    Number.isFinite(contentHeight) &&
    Number.isFinite(viewportHeight) &&
    scrollOffset + viewportHeight >= contentHeight - 24
  ) {
    return lastCategoryId;
  }

  const probeOffset = scrollOffset + activationLine;
  let activeCategoryId = null;

  for (const category of categories) {
    const categoryId = String(category.id || category._id || '');
    const sectionOffset = sectionOffsets[categoryId];
    if (categoryId && Number.isFinite(sectionOffset) && sectionOffset <= probeOffset) {
      activeCategoryId = categoryId;
    }
  }

  return activeCategoryId || String(categories[0].id || categories[0]._id || '');
};

export const deduplicateSearchCategories = categories => {
  if (!Array.isArray(categories)) return [];

  const seenNames = new Set();
  return categories.filter(category => {
    const name = String(category?.name || '')
      .trim()
      .toLocaleLowerCase();

    if (!name || seenNames.has(name)) return false;
    seenNames.add(name);
    return true;
  });
};

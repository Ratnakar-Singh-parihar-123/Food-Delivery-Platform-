import {
  getActiveMenuCategoryId,
  getMenuCategoryScrollOffset,
} from '../src/utils/menuCategoryNavigation';

const categories = [
  { id: 'pizza' },
  { id: 'burgers' },
  { id: 'beverages' },
];
const sectionOffsets = { pizza: 200, burgers: 700, beverages: 1200 };

describe('menu category navigation', () => {
  it('scrolls to the section below the supplied sticky-header offset', () => {
    expect(getMenuCategoryScrollOffset('burgers', sectionOffsets, 24)).toBe(
      676,
    );
    expect(getMenuCategoryScrollOffset('missing', sectionOffsets)).toBeNull();
  });

  it('selects the category at the active scroll line without switching early', () => {
    expect(
      getActiveMenuCategoryId(categories, sectionOffsets, 0, 160),
    ).toBe('pizza');
    expect(
      getActiveMenuCategoryId(categories, sectionOffsets, 539, 160),
    ).toBe('pizza');
    expect(
      getActiveMenuCategoryId(categories, sectionOffsets, 540, 160),
    ).toBe('burgers');
    expect(
      getActiveMenuCategoryId(categories, sectionOffsets, 1100, 160),
    ).toBe('beverages');
  });

  it('activates the final category when the scroll view reaches its end', () => {
    expect(
      getActiveMenuCategoryId(categories, sectionOffsets, 980, 160, {
        contentHeight: 1500,
        viewportHeight: 500,
      }),
    ).toBe('beverages');
  });
});

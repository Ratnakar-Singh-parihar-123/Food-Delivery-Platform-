import {createMenuImportFormData, normalizeMenuImportAssets} from '../src/utils/menuImportUpload';

test('normalizes multiple allowed menu files for the backend documents field', () => {
  expect(normalizeMenuImportAssets([
    {uri: 'file:///menu.pdf', type: 'application/pdf', fileName: 'menu.pdf'},
    {uri: 'file:///menu.jpg', type: 'image/jpeg', fileName: 'menu.jpg'},
  ])).toEqual([
    {uri: 'file:///menu.pdf', type: 'application/pdf', name: 'menu.pdf'},
    {uri: 'file:///menu.jpg', type: 'image/jpeg', name: 'menu.jpg'},
  ]);
});

test('rejects unsupported, mismatched, oversized, and excessive uploads', () => {
  expect(() => normalizeMenuImportAssets([
    {uri: 'file:///menu.webp', type: 'image/webp', fileName: 'menu.webp'},
  ])).toThrow('matching file type');
  expect(() => normalizeMenuImportAssets([
    {uri: 'file:///menu.pdf', type: 'application/pdf', fileName: 'menu.pdf', size: 15 * 1024 * 1024 + 1},
  ])).toThrow('15 MB');
  expect(() => normalizeMenuImportAssets(Array.from({length: 9}, (_, index) => ({
    uri: `file:///menu-${index}.pdf`,
    type: 'application/pdf',
    fileName: `menu-${index}.pdf`,
  })))).toThrow('no more than 8');
});

test('uses the multipart field name required by the import endpoint', () => {
  const append = jest.spyOn(FormData.prototype, 'append');
  try {
    createMenuImportFormData([
      {uri: 'file:///menu.pdf', type: 'application/pdf', fileName: 'menu.pdf'},
    ]);
    expect(append).toHaveBeenCalledWith('documents', expect.objectContaining({
      uri: 'file:///menu.pdf',
      type: 'application/pdf',
      name: 'menu.pdf',
    }));
  } finally {
    append.mockRestore();
  }
});

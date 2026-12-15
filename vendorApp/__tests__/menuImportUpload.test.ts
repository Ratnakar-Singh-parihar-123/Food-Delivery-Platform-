import {createMenuImportFormData, normalizeMenuImportAssets} from '../src/utils/menuImportUpload';

test('normalizes multiple allowed menu files for the backend documents field', () => {
  expect(normalizeMenuImportAssets([
    {uri: 'file:///menu.pdf', type: 'application/pdf', fileName: 'menu.pdf'},
    {uri: 'file:///menu.jpg', type: 'image/jpeg', fileName: 'menu.jpg'},
    {uri: 'file:///menu.webp', type: 'image/webp', fileName: 'menu.webp'},
  ])).toEqual([
    {uri: 'file:///menu.pdf', type: 'application/pdf', name: 'menu.pdf'},
    {uri: 'file:///menu.jpg', type: 'image/jpeg', name: 'menu.jpg'},
    {uri: 'file:///menu.webp', type: 'image/webp', name: 'menu.webp'},
  ]);
});

test('accepts Android content URIs and infers a missing MIME type from the extension', () => {
  expect(normalizeMenuImportAssets([
    {
      uri: 'content://com.android.providers.downloads.documents/document/12%3Amenu.pdf',
      type: null,
      name: 'menu.pdf',
      size: 1024,
      hasRequestedType: true,
    },
  ])).toEqual([
    {
      uri: 'content://com.android.providers.downloads.documents/document/12%3Amenu.pdf',
      type: 'application/pdf',
      name: 'menu.pdf',
    },
  ]);
});

test('rejects unsupported, mismatched, oversized, and excessive uploads', () => {
  expect(() => normalizeMenuImportAssets([
    {uri: 'file:///menu.gif', type: 'image/gif', fileName: 'menu.gif'},
  ])).toThrow('matching file type');
  expect(() => normalizeMenuImportAssets([
    {uri: 'content://picker/item', type: 'application/pdf', name: 'menu.pdf', hasRequestedType: false},
  ])).toThrow('not a supported menu document');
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

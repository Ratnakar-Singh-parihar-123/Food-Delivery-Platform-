type MenuImportAsset = {
  uri?: string | null;
  type?: string | null;
  fileName?: string | null;
  name?: string | null;
  size?: number | null;
  fileSize?: number | null;
  hasRequestedType?: boolean;
};

type ReactNativeFile = {uri: string; type: string; name: string};

const MIME_BY_EXTENSION: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

const EXTENSION_BY_MIME: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export const normalizeMenuImportAssets = (assets: MenuImportAsset[]) => {
  if (!assets.length) throw new Error('Choose at least one PDF or image.');
  if (assets.length > 8) throw new Error('Choose no more than 8 documents.');

  return assets.map((asset, index) => {
    const providedName = (asset.fileName || asset.name || '').trim();
    const declaredType = asset.type?.split(';')[0].trim().toLowerCase() || '';
    const providedExtension = providedName.match(/\.[^.]+$/)?.[0].toLowerCase() || '';
    const type = declaredType || MIME_BY_EXTENSION[providedExtension] || '';
    const extension = providedExtension || EXTENSION_BY_MIME[type] || '';
    const name = providedExtension
      ? providedName
      : `${providedName || `menu-upload-${index + 1}`}${extension}`;
    const size = asset.fileSize ?? asset.size;

    if (!asset.uri) throw new Error('One of the selected files cannot be opened.');
    if (asset.hasRequestedType === false) {
      throw new Error(`${name} is not a supported menu document.`);
    }
    if (!type || MIME_BY_EXTENSION[extension] !== type) {
      throw new Error(`${name} must be a PDF, JPG/JPEG, or PNG with a matching file type.`);
    }
    if (typeof size === 'number' && size > 15 * 1024 * 1024) {
      throw new Error(`${name} is larger than the 15 MB upload limit.`);
    }

    return {uri: asset.uri, type, name};
  });
};

export const createMenuImportFormData = (assets: MenuImportAsset[]) => {
  const form = new FormData() as FormData & {
    append(name: string, value: ReactNativeFile): void;
  };
  normalizeMenuImportAssets(assets).forEach(asset => {
    form.append('documents', asset);
  });
  return form;
};

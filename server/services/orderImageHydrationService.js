import mongoose from 'mongoose';
import MenuItem from '../models/MenuItem.js';
import Tiffin from '../models/Tiffin.js';
import { applyMissingOrderItemImages } from '../utils/orderItemImages.js';

const toPlainOrder = order =>
  typeof order?.toObject === 'function' ? order.toObject() : order;

const getProductId = product => {
  const id = product?._id || product?.id || product;
  return id === null || id === undefined ? '' : String(id);
};

const getMissingProductIds = (orders, vendorType) =>
  [
    ...new Set(
      orders.flatMap(order =>
        order.vendorType === vendorType && Array.isArray(order.items)
          ? order.items
              .filter(
                item =>
                  !(
                    typeof item?.image === 'string' && item.image.trim()
                  ) &&
                  !(
                    item?.image !== null &&
                    typeof item?.image === 'object'
                  ),
              )
              .map(item => getProductId(item?.product))
              .filter(id => mongoose.isValidObjectId(id))
          : [],
      ),
    ),
  ];

const toImageMap = products =>
  new Map(
    products
      .filter(product => typeof product.image === 'string' && product.image.trim())
      .map(product => [String(product._id), product.image]),
  );

const fetchImages = async (Model, ids) => {
  if (!ids.length) return new Map();
  const products = await Model.find({ _id: { $in: ids } })
    .select('_id image')
    .lean();
  return toImageMap(products);
};

export const hydrateMissingOrderItemImages = async orders => {
  const plainOrders = orders.map(toPlainOrder);
  const menuItemIds = getMissingProductIds(plainOrders, 'vendor');
  const tiffinItemIds = getMissingProductIds(plainOrders, 'tiffinHouse');
  const [menuItemImages, tiffinItemImages] = await Promise.all([
    fetchImages(MenuItem, menuItemIds),
    fetchImages(Tiffin, tiffinItemIds),
  ]);
  return applyMissingOrderItemImages(
    plainOrders,
    menuItemImages,
    tiffinItemImages,
  );
};

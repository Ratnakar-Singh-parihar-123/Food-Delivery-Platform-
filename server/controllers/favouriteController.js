import mongoose from "mongoose";
import Customer from "../models/customer.js";
import MenuItem from "../models/MenuItem.js";
import Tiffin from "../models/Tiffin.js";
import Vendor from "../models/vendor.js";
import TiffinHouse from "../models/TiffinHouse.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";

const getCustomerId = (req) =>
  req.customer?.id || req.customer?._id || req.user?.id || req.user?._id;

const logFavoriteOperation = (operation, details) => {
  if (
    process.env.NODE_ENV === "development" ||
    process.env.NODE_ENV === "test"
  ) {
    console.info("[favorites] operation", { operation, ...details });
  }
};

const getFavoriteModel = (favoriteType, vendorType) => {
  if (favoriteType === "restaurant") {
    return vendorType === "tiffinHouse" ? TiffinHouse : Vendor;
  }
  return vendorType === "tiffinHouse" ? Tiffin : MenuItem;
};

const getVendorType = (value) => {
  if (value === undefined || value === "vendor") return "vendor";
  if (value === "tiffinHouse") return value;
  throw new ApiError(400, "A supported vendorType is required");
};

const getFavoriteType = (value) => {
  if (value === undefined || value === "dish") return "dish";
  if (value === "restaurant") return value;
  throw new ApiError(400, "A supported favoriteType is required");
};

const getRecordAvailability = (record, favoriteType) => {
  if (!record) return false;
  if (favoriteType === "restaurant") {
    return (
      record.approvalStatus === "approved" &&
      record.isActive !== false &&
      record.isBlocked !== true
    );
  }
  return record.isAvailable !== false;
};

const serializeFavourites = async (entries = []) => {
  const grouped = new Map();
  for (const entry of entries) {
    const favoriteType = entry.favoriteType || "dish";
    const vendorType = entry.vendorType || "vendor";
    const Model = getFavoriteModel(favoriteType, vendorType);
    const key = Model.modelName;
    if (!grouped.has(key)) grouped.set(key, { Model, entries: [] });
    grouped.get(key).entries.push(entry);
  }

  const records = new Map();
  await Promise.all(
    [...grouped.entries()].map(async ([key, group]) => {
      const found = await group.Model.find({
        _id: { $in: group.entries.map((entry) => entry.itemId) },
      })
        .select(
          "name businessName image profileImage coverImage price isAvailable isActive isBlocked approvalStatus vendorId tiffinHouse",
        )
        .lean();
      for (const record of found)
        records.set(`${group.Model.modelName}:${String(record._id)}`, record);
    }),
  );

  return entries.map((entry) => {
    const favoriteType = entry.favoriteType || "dish";
    const vendorType = entry.vendorType || "vendor";
    const Model = getFavoriteModel(favoriteType, vendorType);
    const record = records.get(`${Model.modelName}:${String(entry.itemId)}`);
    const isDeleted = !record;
    return {
      itemId: String(entry.itemId),
      id: String(entry.itemId),
      _id: String(entry.itemId),
      vendorId: String(
        favoriteType === "restaurant"
          ? entry.itemId
          : record?.vendorId || record?.tiffinHouse || entry.vendorId || "",
      ),
      vendorType,
      favoriteType,
      name:
        record?.name ||
        record?.businessName ||
        entry.name ||
        "Unavailable item",
      businessName: record?.businessName || entry.businessName || "",
      image:
        record?.image ||
        record?.profileImage ||
        record?.coverImage ||
        entry.image ||
        "",
      price: record?.price ?? entry.price ?? 0,
      savedAt: entry.savedAt,
      isDeleted,
      isAvailable: !isDeleted && getRecordAvailability(record, favoriteType),
    };
  });
};

const getFavoritesResponse = async (customer) => ({
  success: true,
  data: { favourites: await serializeFavourites(customer.favourites || []) },
});

export const getFavourites = asyncHandler(async (req, res) => {
  const customer = await Customer.findById(getCustomerId(req)).select(
    "favourites",
  );
  if (!customer) throw new ApiError(404, "Customer not found");
  res.status(200).json(await getFavoritesResponse(customer));
});

export const addFavourite = asyncHandler(async (req, res) => {
  const itemId = req.body?.itemId || req.params.itemId;
  const vendorType = getVendorType(req.body?.vendorType);
  const favoriteType = getFavoriteType(req.body?.favoriteType);
  if (!mongoose.isValidObjectId(itemId)) {
    throw new ApiError(400, "A valid itemId is required");
  }
  if (
    req.body?.vendorId !== undefined &&
    !mongoose.isValidObjectId(req.body.vendorId)
  ) {
    throw new ApiError(400, "A valid vendorId is required");
  }

  const Model = getFavoriteModel(favoriteType, vendorType);
  const item = await Model.findById(itemId);
  if (!item) {
    throw new ApiError(
      404,
      favoriteType === "restaurant"
        ? "Restaurant not found"
        : "Food item not found",
    );
  }

  const actualVendorId =
    favoriteType === "restaurant"
      ? item._id
      : vendorType === "tiffinHouse"
        ? item.tiffinHouse
        : item.vendorId;
  if (!actualVendorId)
    throw new ApiError(400, "Item is not associated with a vendor");
  if (
    favoriteType === "dish" &&
    req.body?.vendorId &&
    String(req.body.vendorId) !== String(actualVendorId)
  ) {
    throw new ApiError(400, "The item does not belong to the supplied vendor");
  }
  if (!getRecordAvailability(item, favoriteType)) {
    throw new ApiError(
      409,
      favoriteType === "restaurant"
        ? "Restaurant is unavailable"
        : "Food item is unavailable",
    );
  }

  const customerId = getCustomerId(req);
  const customerObjectId = new mongoose.Types.ObjectId(customerId);
  const storedVendorType =
    vendorType === "vendor" ? { $in: ["vendor", null] } : vendorType;
  const identity = {
    itemId: new mongoose.Types.ObjectId(itemId),
    vendorType: storedVendorType,
    favoriteType:
      favoriteType === "dish" ? { $in: ["dish", null] } : favoriteType,
  };
  const customer = await Customer.findOneAndUpdate(
    {
      _id: customerObjectId,
      favourites: { $not: { $elemMatch: identity } },
    },
    {
      $push: {
        favourites: {
          itemId,
          vendorId: actualVendorId,
          vendorType,
          favoriteType,
          name: item.name || item.businessName || "",
          businessName: item.businessName || "",
          image: item.image || item.profileImage || item.coverImage || "",
          price: Number(item.price || 0),
          savedAt: new Date(),
        },
      },
    },
    { returnDocument: "after", runValidators: true },
  );
  const updatedCustomer =
    customer ||
    (await Customer.findById(customerObjectId).select("favourites"));
  if (!updatedCustomer) throw new ApiError(404, "Customer not found");

  const isStored = updatedCustomer.favourites.some(
    (entry) =>
      String(entry.itemId) === String(itemId) &&
      (entry.vendorType || "vendor") === vendorType &&
      (entry.favoriteType || "dish") === favoriteType,
  );
  if (!isStored) throw new ApiError(500, "Favorite could not be confirmed");

  const added = Boolean(customer);
  logFavoriteOperation(added ? "add" : "already-added", {
    itemId: String(itemId),
    vendorType,
    favoriteType,
    confirmed: true,
  });
  res.status(added ? 201 : 200).json({
    ...(await getFavoritesResponse(updatedCustomer)),
    message: added ? "Added to favorites" : "Item is already in favorites",
  });
});

export const removeFavourite = asyncHandler(async (req, res) => {
  const { itemId } = req.params;
  const favoriteType = getFavoriteType(req.query?.favoriteType);
  const vendorType = getVendorType(req.query?.vendorType);
  if (!mongoose.isValidObjectId(itemId)) {
    throw new ApiError(400, "A valid itemId is required");
  }

  const identity = {
    itemId: new mongoose.Types.ObjectId(itemId),
    vendorType:
      vendorType === "vendor" ? { $in: ["vendor", null] } : vendorType,
    favoriteType:
      favoriteType === "dish" ? { $in: ["dish", null] } : favoriteType,
  };
  const customer = await Customer.findOneAndUpdate(
    { _id: getCustomerId(req) },
    { $pull: { favourites: identity } },
    { returnDocument: "after", runValidators: true },
  ).select("favourites");
  if (!customer) throw new ApiError(404, "Customer not found");
  const stillPresent = customer.favourites.some(
    (entry) =>
      String(entry.itemId) === String(itemId) &&
      (entry.vendorType || "vendor") === vendorType &&
      (entry.favoriteType || "dish") === favoriteType,
  );
  if (stillPresent)
    throw new ApiError(500, "Favorite removal could not be confirmed");

  logFavoriteOperation("remove", {
    itemId: String(itemId),
    vendorType,
    favoriteType,
    confirmed: true,
  });
  res.status(200).json({
    ...(await getFavoritesResponse(customer)),
    message: "Removed from favorites",
  });
});

export const getCustomerVisibleGallery = (gallery = []) =>
  Array.isArray(gallery)
    ? gallery.filter(
        (image) =>
          !image.moderationStatus || image.moderationStatus === "approved",
      )
    : [];

export const getCustomerCoverImage = (gallery, legacyCoverImage = "") => {
  const visibleImages = getCustomerVisibleGallery(gallery);
  return (
    visibleImages.find((image) => image.isCover)?.url ||
    visibleImages[0]?.url ||
    (gallery?.length ? "" : legacyCoverImage || "")
  );
};

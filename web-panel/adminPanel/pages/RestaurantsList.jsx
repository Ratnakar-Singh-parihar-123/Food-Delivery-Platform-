import VendorListByType from "../../adminPanel/components/VendorListByType";

const RestaurantsList = () => {
  return (
    <VendorListByType
      businessType="restaurant"
      title="Restaurants"
      subtitle="Manage all restaurant vendors"
    />
  );
};

export default RestaurantsList;

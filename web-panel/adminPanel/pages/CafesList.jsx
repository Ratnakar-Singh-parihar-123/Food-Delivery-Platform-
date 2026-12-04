import VendorListByType from "../../adminPanel/components/VendorListByType";

const CafesList = () => {
  return (
    <VendorListByType
      businessType="cafe"
      title="Cafes"
      subtitle="Manage all cafe vendors"
    />
  );
};

export default CafesList;

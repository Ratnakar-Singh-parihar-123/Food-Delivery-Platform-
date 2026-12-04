import VendorListByType from "../../adminPanel/components/VendorListByType";

const BakeriesList = () => {
  return (
    <VendorListByType
      businessType="bakery"
      title="Bakeries"
      subtitle="Manage all bakery vendors"
    />
  );
};

export default BakeriesList;

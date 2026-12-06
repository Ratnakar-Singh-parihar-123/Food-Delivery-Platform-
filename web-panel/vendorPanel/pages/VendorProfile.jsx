import { useState, useEffect, useRef, useCallback } from "react";
import {
  User,
  Building2,
  MapPin,
  LoaderCircle,
  Edit2,
  Save,
  Camera,
  Store,
  Navigation,
  ShieldCheck,
} from "lucide-react";
import toast from "react-hot-toast";

import {
  getVendorProfileApi,
  updateVendorProfileApi,
  updateVendorBusinessApi,
  reverseGeocodeVendorApi,
  updateVendorAddressApi,
  updateVendorProfileImage,
} from "../../src/api/vendorApi";
import { useVendor } from "../../src/context/VendorContext";
import {
  VendorPageHeader,
  vendorPrimaryButton,
  vendorSecondaryButton,
} from "../components/VendorUI";
import VendorGalleryEditor from "../components/VendorGalleryEditor";

// Helper: Build full image URL
const buildImageUrl = (imagePath) => {
  if (!imagePath) return null;
  if (imagePath.startsWith("http://") || imagePath.startsWith("https://")) {
    return imagePath;
  }
  const baseUrl = import.meta.env.VITE_STATIC_BASE || "http://localhost:9000";
  const path = imagePath.startsWith("/") ? imagePath : `/${imagePath}`;
  return `${baseUrl}${path}`;
};

const formatAddressToString = (address) => {
  if (!address) return "";
  if (typeof address === "string") return address;
  const parts = [
    address.addressLine,
    address.landmark,
    address.city,
    address.state,
    address.pincode,
  ].filter(Boolean);
  return parts.join(", ");
};

export default function VendorProfile() {
  const { setVendor } = useVendor();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [addressLoading, setAddressLoading] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const fileInputRef = useRef(null);

  const [formData, setFormData] = useState({
    ownerFirstName: "",
    ownerLastName: "",
    email: "",
    phone: "",
    businessName: "",
    businessType: "",
    foodType: "veg_non_veg",
    address: "",
    gstNumber: "",
    panNumber: "",
    description: "",
    isOnline: false,
    latitude: null,
    longitude: null,
    profileImage: null,
  });

  const fetchProfile = useCallback(async () => {
    try {
      setLoading(true);
      const res = await getVendorProfileApi();
      const vendorData = res?.data?.vendor || res?.vendor || res?.data;
      if (!vendorData) throw new Error("Invalid profile payload");

      setProfile(vendorData);
      setFormData({
        ownerFirstName: vendorData.ownerFirstName || "",
        ownerLastName: vendorData.ownerLastName || "",
        email: vendorData.email || "",
        phone: vendorData.phone || "",
        businessName: vendorData.businessName || "",
        businessType: vendorData.businessType || "restaurant",
        foodType: vendorData.foodType || "veg_non_veg",
        address: formatAddressToString(vendorData.address),
        gstNumber: vendorData.gstNumber || "",
        panNumber: vendorData.panNumber || "",
        description: vendorData.description || "",
        isOnline: Boolean(vendorData.isOnline),
        latitude: vendorData.address?.location?.coordinates?.[1] || null,
        longitude: vendorData.address?.location?.coordinates?.[0] || null,
        profileImage: vendorData.profileImage || null,
      });
    } catch (err) {
      console.error("Profile error:", err);
      toast.error("Failed to load restaurant profile");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    void Promise.resolve().then(() => {
      if (!ignore) fetchProfile();
    });
    return () => {
      ignore = true;
    };
  }, [fetchProfile]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // Image upload
  const handleImageUpload = async (file) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Logo image must be smaller than 5MB");
      return;
    }

    try {
      setImageUploading(true);
      const data = new FormData();
      data.append("profileImage", file);
      const res = await updateVendorProfileImage(data);
      const newPath = res?.data?.profileImage || res?.profileImage;

      setFormData((prev) => ({ ...prev, profileImage: newPath }));
      setVendor((prev) => (prev ? { ...prev, profileImage: newPath } : prev));
      toast.success("Restaurant logo updated!");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to upload logo.");
    } finally {
      setImageUploading(false);
    }
  };

  // Detect location
  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser");
      return;
    }

    setAddressLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          setFormData((prev) => ({ ...prev, latitude, longitude }));
          const res = await reverseGeocodeVendorApi(latitude, longitude);
          if (res?.data?.formattedAddress) {
            setFormData((prev) => ({
              ...prev,
              address: res.data.formattedAddress,
            }));
            toast.success("Location pinpointed from GPS!");
          }
        } catch {
          toast.error("Could not fetch address for GPS coordinates");
        } finally {
          setAddressLoading(false);
        }
      },
      () => {
        setAddressLoading(false);
        toast.error("Location permission denied");
      },
      { timeout: 10000 },
    );
  };

  // Save changes
  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);

      // 1. Update personal details
      await updateVendorProfileApi({
        ownerFirstName: formData.ownerFirstName,
        ownerLastName: formData.ownerLastName,
        phone: formData.phone,
      });

      // 2. Update business details
      await updateVendorBusinessApi({
        businessName: formData.businessName,
        businessType: formData.businessType,
        foodType: formData.foodType,
        description: formData.description,
        gstNumber: formData.gstNumber,
        panNumber: formData.panNumber,
      });

      // 3. Update address if changed
      if (formData.address) {
        await updateVendorAddressApi({
          addressLine: formData.address,
          latitude: formData.latitude,
          longitude: formData.longitude,
        });
      }

      setVendor((prev) =>
        prev
          ? {
              ...prev,
              businessName: formData.businessName,
              ownerFirstName: formData.ownerFirstName,
              ownerLastName: formData.ownerLastName,
              phone: formData.phone,
            }
          : prev,
      );

      toast.success("Profile updated successfully!");
      setIsEditing(false);
      await fetchProfile();
    } catch (err) {
      console.error("Save profile error:", err);
      toast.error(err?.response?.data?.message || "Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  const profileImageUrl = formData.profileImage
    ? buildImageUrl(formData.profileImage)
    : `https://ui-avatars.com/api/?name=${encodeURIComponent(
        formData.businessName || "Vendor",
      )}&background=f97316&color=fff&size=120&bold=true`;

  if (loading) {
    return (
      <div className="flex min-h-[450px] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <LoaderCircle className="w-8 h-8 text-orange-500 animate-spin" />
          <p className="text-sm font-semibold text-slate-500">Loading store profile...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl space-y-6 pb-12 mx-auto">
      {/* ─── Header ─── */}
      <VendorPageHeader
        eyebrow="Store identity"
        icon={Store}
        title="Restaurant Profile"
        subtitle="Control your merchant identity, address, branding, and platform presence."
        actions={
          !isEditing ? (
          <button
            onClick={() => setIsEditing(true)}
            className={vendorPrimaryButton}
          >
            <Edit2 className="w-4 h-4" /> Edit Profile
          </button>
        ) : (
          <button
            onClick={() => setIsEditing(false)}
            className={vendorSecondaryButton}
          >
            Cancel
          </button>
        )}
      />

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* ─── Logo & Restaurant Hero Card ─── */}
        <div className="p-6 bg-white border border-slate-100 shadow-sm rounded-3xl">
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <div className="relative group shrink-0">
              <img
                src={profileImageUrl}
                alt={formData.businessName}
                className="object-cover w-24 h-24 sm:w-28 sm:h-28 rounded-3xl border-2 border-orange-200 shadow-md"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={imageUploading}
                className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 text-white rounded-3xl opacity-0 group-hover:opacity-100 transition backdrop-blur-xs"
              >
                {imageUploading ? (
                  <LoaderCircle className="w-6 h-6 animate-spin" />
                ) : (
                  <>
                    <Camera className="w-5 h-5 mb-0.5" />
                    <span className="text-[10px] font-bold">Change Logo</span>
                  </>
                )}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => handleImageUpload(e.target.files?.[0])}
                className="hidden"
              />
            </div>

            <div className="flex-1 text-center sm:text-left space-y-1">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <h3 className="text-xl font-black text-slate-900">
                  {formData.businessName || "Your Restaurant"}
                </h3>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 capitalize">
                  <ShieldCheck className="w-3 h-3 text-emerald-600" />
                  {profile?.approvalStatus || "Verified"} Merchant
                </span>
              </div>
              <p className="text-xs text-slate-500">{formData.email}</p>
              <p className="text-xs text-slate-400">
                Operating as:{" "}
                <strong className="text-slate-700 capitalize">{formData.businessType}</strong> (
                {formData.foodType.replace(/_/g, " ")})
              </p>
            </div>
          </div>
        </div>

        {/* ─── Business & Store Details Card ─── */}
        <div className="p-6 bg-white border border-slate-100 shadow-sm rounded-3xl space-y-4">
          <h3 className="text-base font-black text-slate-900 pb-2 border-b border-slate-100 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-orange-500" /> Restaurant Information
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Business / Restaurant Name *
              </label>
              <input
                type="text"
                name="businessName"
                value={formData.businessName}
                onChange={handleChange}
                disabled={!isEditing}
                required
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white disabled:bg-slate-100/60 disabled:text-slate-600 transition"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Store Type
              </label>
              <select
                name="businessType"
                value={formData.businessType}
                onChange={handleChange}
                disabled={!isEditing}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white disabled:bg-slate-100/60 disabled:text-slate-600 transition capitalize"
              >
                <option value="restaurant">Restaurant</option>
                <option value="dhaba">Dhaba</option>
                <option value="bakery">Bakery</option>
                <option value="cafe">Cafe</option>
                <option value="hotel">Hotel</option>
                <option value="cloud_kitchen">Cloud Kitchen</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Food Category Specialization
              </label>
              <select
                name="foodType"
                value={formData.foodType}
                onChange={handleChange}
                disabled={!isEditing}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white disabled:bg-slate-100/60 disabled:text-slate-600 transition"
              >
                <option value="veg">Pure Vegetarian</option>
                <option value="non_veg">Non-Vegetarian</option>
                <option value="veg_non_veg">Veg & Non-Veg Mixed</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                GST Number (Optional)
              </label>
              <input
                type="text"
                name="gstNumber"
                value={formData.gstNumber}
                onChange={handleChange}
                disabled={!isEditing}
                placeholder="22AAAAA0000A1Z5"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white disabled:bg-slate-100/60 disabled:text-slate-600 transition uppercase font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Store Description
            </label>
            <textarea
              name="description"
              value={formData.description}
              onChange={handleChange}
              disabled={!isEditing}
              rows={3}
              placeholder="Tell customers what makes your kitchen special..."
              className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white disabled:bg-slate-100/60 disabled:text-slate-600 transition resize-none text-xs"
            />
          </div>
        </div>

        {/* ─── Owner Contact Details Card ─── */}
        <div className="p-6 bg-white border border-slate-100 shadow-sm rounded-3xl space-y-4">
          <h3 className="text-base font-black text-slate-900 pb-2 border-b border-slate-100 flex items-center gap-2">
            <User className="w-5 h-5 text-orange-500" /> Owner Details
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                First Name *
              </label>
              <input
                type="text"
                name="ownerFirstName"
                value={formData.ownerFirstName}
                onChange={handleChange}
                disabled={!isEditing}
                required
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white disabled:bg-slate-100/60 disabled:text-slate-600 transition"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Last Name
              </label>
              <input
                type="text"
                name="ownerLastName"
                value={formData.ownerLastName}
                onChange={handleChange}
                disabled={!isEditing}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white disabled:bg-slate-100/60 disabled:text-slate-600 transition"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Owner Phone *
              </label>
              <input
                type="text"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                disabled={!isEditing}
                required
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white disabled:bg-slate-100/60 disabled:text-slate-600 transition"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Email Address (Login ID)
              </label>
              <input
                type="email"
                value={formData.email}
                disabled
                className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-slate-500 cursor-not-allowed"
              />
            </div>
          </div>
        </div>

        {/* ─── Address & Geolocation Card ─── */}
        <div className="p-6 bg-white border border-slate-100 shadow-sm rounded-3xl space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
              <MapPin className="w-5 h-5 text-orange-500" /> Kitchen Physical Address
            </h3>
            {isEditing && (
              <button
                type="button"
                onClick={handleDetectLocation}
                disabled={addressLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-orange-600 bg-orange-50 hover:bg-orange-100 rounded-xl transition"
              >
                {addressLoading ? (
                  <LoaderCircle className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Navigation className="w-3.5 h-3.5" />
                )}
                Pin My GPS Location
              </button>
            )}
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Complete Address *
              </label>
              <textarea
                name="address"
                value={formData.address}
                onChange={handleChange}
                disabled={!isEditing}
                rows={2}
                placeholder="Street address, landmark, city, state and pincode"
                required
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white disabled:bg-slate-100/60 disabled:text-slate-600 transition resize-none"
              />
            </div>

            {formData.latitude && formData.longitude && (
              <p className="text-[11px] text-slate-400 font-mono">
                GPS Coordinates: {Number(formData.latitude).toFixed(6)},{" "}
                {Number(formData.longitude).toFixed(6)}
              </p>
            )}
          </div>
        </div>

        {/* ─── Submit Changes Bar ─── */}
        {isEditing && (
          <div className="flex items-center justify-end gap-3 p-4 bg-white border border-slate-100 shadow-sm rounded-2xl sticky bottom-4">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="px-5 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-6 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-orange-500 to-amber-500 rounded-xl shadow-md shadow-orange-500/20 hover:brightness-105 transition disabled:opacity-50"
            >
              {saving ? (
                <LoaderCircle className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              Save Profile Changes
            </button>
          </div>
        )}
      </form>

      <VendorGalleryEditor
        vendor={profile}
        onUpdated={(updatedVendor) => {
          setProfile(updatedVendor);
          setVendor((prev) =>
            prev
              ? {
                  ...prev,
                  coverImage: updatedVendor.coverImage,
                  gallery: updatedVendor.gallery,
                }
              : prev,
          );
        }}
      />
    </div>
  );
}

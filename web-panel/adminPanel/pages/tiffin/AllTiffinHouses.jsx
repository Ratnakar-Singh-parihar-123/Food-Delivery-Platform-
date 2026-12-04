import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  MapContainer,
  Marker,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Eye,
  LoaderCircle,
  MapPin,
  RefreshCw,
  Search,
  Store,
  User,
  X,
} from "lucide-react";
import {
  getAllTiffinHousesApi,
  getTiffinHouseApi,
  reverseGeocodeTiffinHouseLocationApi,
  updateTiffinHouseLocationApi,
  updateTiffinHouseStatusApi,
} from "../../../src/api/adminApi";
import { socket } from "../../../src/socket/socket";

const API_ORIGIN = import.meta.env.VITE_API_ORIGIN || "http://localhost:9000";

/* ─── Springs (shared with rest of app) ───────────────── */
const springSmooth = { type: "spring", stiffness: 320, damping: 32, mass: 0.9 };
const springSoft = { type: "spring", stiffness: 260, damping: 26 };
const springSnappy = { type: "spring", stiffness: 480, damping: 34, mass: 0.7 };

/* ─── Drawer stagger variants ─────────────────────────── */
const drawerContainer = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.055, delayChildren: 0.08 },
  },
};

const drawerItem = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: "spring", stiffness: 300, damping: 26 },
  },
};

const addressText = (address) =>
  [
    address?.addressLine,
    address?.landmark,
    address?.city,
    address?.state,
    address?.pincode,
  ]
    .filter(Boolean)
    .join(", ") || "Address not provided";

const createLocationDraft = (lat, lng) => {
  const latitude = lat === "" || lat == null ? null : Number(lat);
  const longitude = lng === "" || lng == null ? null : Number(lng);
  const valid =
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180;

  return {
    lat: latitude,
    lng: longitude,
    location: valid
      ? { type: "Point", coordinates: [longitude, latitude] }
      : null,
  };
};

const isValidLocationDraft = (draft) =>
  Number.isFinite(draft?.lat) &&
  draft.lat >= -90 &&
  draft.lat <= 90 &&
  Number.isFinite(draft?.lng) &&
  draft.lng >= -180 &&
  draft.lng <= 180;

function LocationMapClick({ onChange }) {
  useMapEvents({
    click(event) {
      onChange({
        lat: event.latlng.lat,
        lng: event.latlng.lng,
      });
    },
  });
  return null;
}

function LocationMapCenter({ center }) {
  const map = useMap();

  useEffect(() => {
    map.setView([center.lat, center.lng], map.getZoom(), { animate: false });
  }, [center.lat, center.lng, map]);

  return null;
}

export default function AllTiffinHouses() {
  const [houses, setHouses] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionId, setActionId] = useState("");
  const [selectedHouse, setSelectedHouse] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [locationDraft, setLocationDraft] = useState(null);
  const [locationReason, setLocationReason] = useState("");
  const [locationLoading, setLocationLoading] = useState(false);
  const [geocodeLoading, setGeocodeLoading] = useState(false);
  const [locationNotice, setLocationNotice] = useState(null);
  const [addressEdited, setAddressEdited] = useState(false);
  const geocodeRequestSequence = useRef(0);

  const loadHouses = useCallback(async () => {
    try {
      const response = await getAllTiffinHousesApi({
        page,
        limit: 20,
        search: search.trim(),
        ...(status ? { status } : {}),
      });
      setError("");
      setHouses(response?.data?.tiffinHouses || []);
      setPagination(
        response?.data?.pagination || { page: 1, pages: 1, total: 0 },
      );
    } catch (loadError) {
      setError(
        loadError?.response?.data?.message ||
          "Unable to load Tiffin Houses. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    void Promise.resolve().then(loadHouses);
  }, [loadHouses]);

  useEffect(() => {
    socket.on("notification:new", loadHouses);
    socket.on("admin:counts:updated", loadHouses);
    return () => {
      socket.off("notification:new", loadHouses);
      socket.off("admin:counts:updated", loadHouses);
    };
  }, [loadHouses]);

  const openDetails = async (houseId) => {
    try {
      geocodeRequestSequence.current += 1;
      setGeocodeLoading(false);
      setDetailLoading(true);
      setError("");
      const response = await getTiffinHouseApi(houseId);
      const house = response?.data?.tiffinHouse || null;
      setSelectedHouse(house);
      const coordinates = house?.location?.coordinates;
      const savedCoordinates =
        Array.isArray(coordinates) && coordinates.length === 2
          ? createLocationDraft(coordinates[1], coordinates[0])
          : house?.latitude != null && house?.longitude != null
            ? createLocationDraft(house.latitude, house.longitude)
            : null;
      setLocationDraft(
        isValidLocationDraft(savedCoordinates) ? savedCoordinates : null,
      );
      setLocationReason(house?.locationCorrection?.reason || "");
      setLocationNotice(null);
      setAddressEdited(false);
    } catch (detailError) {
      setError(
        detailError?.response?.data?.message ||
          "Unable to load Tiffin House details.",
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDrawer = () => {
    setSelectedHouse(null);
    setDetailLoading(false);
    setLocationDraft(null);
    setLocationReason("");
    setLocationLoading(false);
    setGeocodeLoading(false);
    setLocationNotice(null);
    setAddressEdited(false);
    geocodeRequestSequence.current += 1;
  };

  const toggleActive = async (house) => {
    try {
      setActionId(String(house._id));
      setError("");
      await updateTiffinHouseStatusApi(house._id, !house.isActive);
      await loadHouses();
    } catch (actionError) {
      setError(
        actionError?.response?.data?.message ||
          "Unable to update the Tiffin House account.",
      );
    } finally {
      setActionId("");
    }
  };

  const updateAddressFromCoordinates = async (lat, lng) => {
    const requestId = ++geocodeRequestSequence.current;
    setGeocodeLoading(true);
    try {
      const response = await reverseGeocodeTiffinHouseLocationApi(lat, lng);
      if (requestId !== geocodeRequestSequence.current) return;
      const address = response?.data?.address;
      if (!address || !Object.values(address).some((value) => String(value || "").trim())) {
        throw new Error("No readable address was returned for this pin.");
      }

      setSelectedHouse((current) => ({
        ...current,
        address: {
          ...current.address,
          ...address,
        },
      }));
      setAddressEdited(false);
      setLocationNotice({
        type: "success",
        message: "Address found. Review it and edit any details before saving.",
      });
    } catch (geocodeError) {
      if (requestId !== geocodeRequestSequence.current) return;
      setLocationNotice({
        type: "warning",
        message:
          geocodeError?.response?.data?.message ||
          geocodeError?.message ||
          "Address lookup failed. The coordinates are still available; enter the address manually.",
      });
    } finally {
      if (requestId === geocodeRequestSequence.current) {
        setGeocodeLoading(false);
      }
    }
  };

  const updateLocationDraft = (lat, lng, shouldReverseGeocode = false) => {
    setLocationDraft(createLocationDraft(lat, lng));
    setLocationNotice({
      type: "info",
      message: "Pin moved. Update the address from the pin if needed, then save.",
    });
    const draft = createLocationDraft(lat, lng);
    if (shouldReverseGeocode && !addressEdited && isValidLocationDraft(draft)) {
      void updateAddressFromCoordinates(draft.lat, draft.lng);
    }
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocationNotice({
        type: "error",
        message: "This browser does not support device location.",
      });
      return;
    }
    if (window.isSecureContext === false) {
      setLocationNotice({
        type: "error",
        message: "Device location requires a secure HTTPS connection.",
      });
      return;
    }

    setLocationLoading(true);
    setLocationNotice({
      type: "info",
      message: "Waiting for permission and GPS coordinates…",
    });

    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        const draft = createLocationDraft(coords.latitude, coords.longitude);
        if (!isValidLocationDraft(draft)) {
          setLocationNotice({
            type: "error",
            message: "The device returned coordinates outside the valid range.",
          });
          setLocationLoading(false);
          return;
        }

        setLocationDraft(draft);
        setLocationNotice({
          type: "info",
          message: "Current location captured. Looking up its address…",
        });
        setLocationLoading(false);
        await updateAddressFromCoordinates(draft.lat, draft.lng);
      },
      (geolocationError) => {
        const messages = {
          1: "Location permission was denied. Allow access in browser settings or place the pin manually.",
          2: "Your current position is unavailable. Check GPS and try again.",
          3: "Getting your location timed out. Try again or move the pin manually.",
        };
        setLocationNotice({
          type: "error",
          message:
            messages[geolocationError.code] ||
            "Unable to read your current location. Move the pin manually instead.",
        });
        setLocationLoading(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      },
    );
  };

  const saveLocation = async status => {
    if (!selectedHouse || !isValidLocationDraft(locationDraft)) {
      setLocationNotice({
        type: "error",
        message: "Choose valid coordinates before saving the location.",
      });
      return;
    }
    if (
      status === "needs_correction" &&
      !locationReason.trim()
    ) {
      setLocationNotice({
        type: "error",
        message: "Enter a correction reason before requesting changes.",
      });
      return;
    }
    try {
      setActionId(`location:${selectedHouse._id}`);
      setError("");
      const currentAddress = selectedHouse.address || {};
      const addressLine =
        currentAddress.addressLine?.trim() ||
        currentAddress.fullAddress?.trim() ||
        "";
      const address = addressLine
        ? {
            addressLine,
            fullAddress: currentAddress.fullAddress?.trim() || addressLine,
            ...Object.fromEntries(
              [
                "houseNumber",
                "street",
                "area",
                "locality",
                "landmark",
                "city",
                "state",
                "pincode",
                "country",
              ]
                .filter(key => typeof currentAddress[key] === "string")
                .map(key => [key, currentAddress[key].trim()]),
            ),
          }
        : undefined;
      await updateTiffinHouseLocationApi(selectedHouse._id, {
        lat: locationDraft.lat,
        lng: locationDraft.lng,
        ...(address ? { address } : {}),
        ...(status ? { status } : {}),
        reason: locationReason.trim(),
      });
      await openDetails(selectedHouse._id);
      await loadHouses();
      setLocationNotice({
        type: "success",
        message: status
          ? status === "verified"
            ? "Location saved and verified."
            : "Location saved and marked for correction."
          : "Location saved. Its verification status was not changed.",
      });
    } catch (saveError) {
      const message =
        saveError?.response?.data?.message ||
        "Unable to save Tiffin House location.";
      setError(message);
      setLocationNotice({ type: "error", message });
    } finally {
      setActionId("");
    }
  };

  const changeFilter = (setter, value) => {
    setLoading(true);
    setter(value);
    setPage(1);
  };

  const submittedDocuments = [
    ["PAN image", selectedHouse?.kyc?.panImage],
    ["Aadhaar image", selectedHouse?.kyc?.aadhaarImage],
    ["Business license", selectedHouse?.kyc?.businessLicense],
  ].filter(([, path]) => Boolean(path));

  return (
    <section className="mx-auto space-y-5 max-w-7xl">
      {/* ─── Header ────────────────────────────── */}
      <motion.header
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={springSoft}
        className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
      >
        <div>
          <h1 className="text-2xl font-black tracking-tight text-slate-950">
            All Tiffin Houses
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Registered kitchens across all approval and account states.
          </p>
        </div>
        <motion.button
          type="button"
          onClick={() => {
            setLoading(true);
            loadHouses();
          }}
          disabled={loading}
          whileHover={loading ? {} : { y: -1, scale: 1.02 }}
          whileTap={loading ? {} : { scale: 0.97 }}
          transition={springSnappy}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold transition-colors bg-white border shadow-xs rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw
            className={`h-4 w-4 ${loading ? "animate-spin text-[#e85d3a]" : ""}`}
          />
          Refresh
        </motion.button>
      </motion.header>

      {/* ─── Filters ───────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...springSoft, delay: 0.1 }}
        className="flex flex-col gap-3 p-4 bg-white border shadow-xs rounded-2xl border-slate-200 sm:flex-row"
      >
        <label className="relative flex-1">
          <Search className="absolute w-4 h-4 -translate-y-1/2 left-3 top-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(event) => changeFilter(setSearch, event.target.value)}
            placeholder="Search name, owner, email, phone, or address"
            className="w-full h-10 pl-10 pr-3 text-sm transition border outline-none rounded-xl border-slate-200 focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
          />
        </label>
        <select
          aria-label="Filter by status"
          value={status}
          onChange={(event) => changeFilter(setStatus, event.target.value)}
          className="h-10 px-3 text-sm transition bg-white border outline-none rounded-xl border-slate-200 text-slate-700 focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
        >
          <option value="">All statuses</option>
          <option value="approved">Approved</option>
          <option value="pending">Pending</option>
          <option value="rejected">Rejected</option>
          <option value="suspended">Suspended</option>
        </select>
      </motion.div>

      {/* ─── Error ─────────────────────────────── */}
      <AnimatePresence>
        {error && (
          <motion.div
            role="alert"
            initial={{ opacity: 0, y: -8, height: 0 }}
            animate={{ opacity: 1, y: 0, height: "auto" }}
            exit={{ opacity: 0, y: -8, height: 0 }}
            transition={springSoft}
            className="flex items-center justify-between gap-3 px-4 py-3 overflow-hidden text-sm text-red-700 border border-red-200 rounded-xl bg-red-50"
          >
            <span>{error}</span>
            <motion.button
              type="button"
              onClick={() => {
                setLoading(true);
                loadHouses();
              }}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.94 }}
              transition={springSnappy}
              className="font-bold underline-offset-2 hover:underline"
            >
              Retry
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── Table ─────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...springSoft, delay: 0.15 }}
        className="overflow-hidden bg-white border shadow-sm rounded-2xl border-slate-200"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="text-xs font-bold tracking-wide uppercase bg-slate-50 text-slate-500">
              <tr>
                <th className="px-4 py-3">Tiffin House</th>
                <th className="px-4 py-3">Owner / Contact</th>
                <th className="px-4 py-3">Address</th>
                <th className="px-4 py-3">Registered</th>
                <th className="px-4 py-3">Approval</th>
                <th className="px-4 py-3">Account</th>
                <th className="px-4 py-3">Meals</th>
                <th className="px-4 py-3">Orders</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-16 text-center text-slate-500">
                    <LoaderCircle className="w-6 h-6 mx-auto text-orange-500 animate-spin" />
                    <span className="block mt-2">Loading Tiffin Houses…</span>
                  </td>
                </tr>
              ) : houses.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-16 text-center">
                    <Store className="w-8 h-8 mx-auto text-slate-300" />
                    <p className="mt-2 font-semibold text-slate-700">
                      No Tiffin Houses found
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      Change the search or status filter and try again.
                    </p>
                  </td>
                </tr>
              ) : (
                houses.map((house, idx) => (
                  <motion.tr
                    key={house._id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      delay: Math.min(idx * 0.02, 0.25),
                      duration: 0.32,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    onClick={() => openDetails(house._id)}
                    className="group cursor-pointer transition-colors duration-150 hover:bg-[#fdf6f0]/60 active:bg-[#fdf6f0]"
                  >
                    <td className="px-4 py-3 font-semibold text-slate-900 transition-colors group-hover:text-[#d44d2b]">
                      {house.businessName || "Unnamed Tiffin House"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700 transition-colors group-hover:bg-[#e85d3a]/10 group-hover:text-[#d44d2b]">
                          {(
                            house.ownerFirstName?.charAt(0) ||
                            house.businessName?.charAt(0) ||
                            "T"
                          ).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium truncate text-slate-800">
                            {[house.ownerFirstName, house.ownerLastName]
                              .filter(Boolean)
                              .join(" ") || "—"}
                          </p>
                          <p className="text-xs truncate text-slate-500">
                            {house.email || "—"}
                          </p>
                          <p className="text-xs truncate text-slate-500">
                            {house.phone || "—"}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 truncate max-w-64 text-slate-600">
                      {addressText(house.address)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                      {house.createdAt
                        ? new Date(house.createdAt).toLocaleDateString()
                        : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={house.approvalStatus || "pending"} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        status={house.isActive ? "active" : "suspended"}
                      />
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {house.availableMeals ?? 0}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {house.totalOrders ?? 0}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <motion.button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDetails(house._id);
                          }}
                          whileHover={{ scale: 1.12, y: -1 }}
                          whileTap={{ scale: 0.9 }}
                          transition={springSnappy}
                          className="p-2 transition-colors rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          aria-label={`View ${house.businessName || "Tiffin House"}`}
                        >
                          <Eye className="w-4 h-4" />
                        </motion.button>
                        {house.approvalStatus === "approved" && (
                          <motion.button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleActive(house);
                            }}
                            disabled={actionId === String(house._id)}
                            whileHover={
                              actionId === String(house._id)
                                ? {}
                                : { y: -1, scale: 1.04 }
                            }
                            whileTap={
                              actionId === String(house._id)
                                ? {}
                                : { scale: 0.94 }
                            }
                            transition={springSnappy}
                            className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-orange-700 transition-colors hover:bg-orange-50 disabled:opacity-50"
                          >
                            {actionId === String(house._id) ? (
                              <LoaderCircle className="w-4 h-4 animate-spin" />
                            ) : house.isActive ? (
                              "Deactivate"
                            ) : (
                              "Activate"
                            )}
                          </motion.button>
                        )}
                      </div>
                    </td>
                  </motion.tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* ─── Pagination ─────────────────────────── */}
        <footer className="flex items-center justify-between px-4 py-3 border-t border-slate-100">
          <p className="text-xs text-slate-500">
            {pagination.total} Tiffin Houses · Page {pagination.page} of{" "}
            {Math.max(pagination.pages, 1)}
          </p>
          <div className="flex gap-2">
            <motion.button
              type="button"
              onClick={() => {
                setLoading(true);
                setPage((current) => Math.max(current - 1, 1));
              }}
              disabled={loading || page <= 1}
              whileHover={loading || page <= 1 ? {} : { y: -1, scale: 1.03 }}
              whileTap={loading || page <= 1 ? {} : { scale: 0.96 }}
              transition={springSnappy}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Previous
            </motion.button>
            <motion.button
              type="button"
              onClick={() => {
                setLoading(true);
                setPage((current) => Math.min(current + 1, pagination.pages));
              }}
              disabled={loading || page >= pagination.pages}
              whileHover={
                loading || page >= pagination.pages
                  ? {}
                  : { y: -1, scale: 1.03 }
              }
              whileTap={
                loading || page >= pagination.pages ? {} : { scale: 0.96 }
              }
              transition={springSnappy}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-slate-50 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </motion.button>
          </div>
        </footer>
      </motion.div>

      {/* ═══════════════════════════════════════════════════
          DETAILS DRAWER — smooth slide + staggered reveal
      ═══════════════════════════════════════════════════ */}
      <AnimatePresence>
        {(selectedHouse || detailLoading) && (
          <motion.div
            key="drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={closeDrawer}
            className="fixed inset-0 z-[70] flex justify-end bg-slate-950/40 backdrop-blur-sm"
          >
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={springSmooth}
              onClick={(e) => e.stopPropagation()}
              className="w-full h-full max-w-xl p-6 overflow-y-auto bg-white shadow-2xl"
            >
              {detailLoading ? (
                <div className="flex flex-col items-center justify-center h-full">
                  <LoaderCircle className="w-8 h-8 text-orange-500 animate-spin" />
                  <p className="mt-3 text-sm font-bold text-slate-500">
                    Loading Tiffin House details…
                  </p>
                </div>
              ) : selectedHouse ? (
                <motion.div
                  variants={drawerContainer}
                  initial="hidden"
                  animate="visible"
                  className="space-y-5 text-sm"
                >
                  {/* Header */}
                  <motion.div
                    variants={drawerItem}
                    className="flex items-start justify-between"
                  >
                    <div>
                      <p className="text-xs font-bold tracking-widest text-orange-600 uppercase">
                        Tiffin House details
                      </p>
                      <h2 className="mt-1 text-xl font-black text-slate-950">
                        {selectedHouse.businessName || "Unnamed Tiffin House"}
                      </h2>
                    </div>
                    <motion.button
                      type="button"
                      aria-label="Close details"
                      onClick={closeDrawer}
                      whileHover={{ scale: 1.1, rotate: 90 }}
                      whileTap={{ scale: 0.9 }}
                      transition={springSnappy}
                      className="p-2 transition-colors rounded-lg text-slate-500 hover:bg-slate-100"
                    >
                      <X className="w-5 h-5" />
                    </motion.button>
                  </motion.div>

                  {/* Owner & contact */}
                  <motion.div variants={drawerItem}>
                    <DetailGroup icon={User} title="Owner and contact">
                      <p>
                        {[
                          selectedHouse.ownerFirstName,
                          selectedHouse.ownerLastName,
                        ]
                          .filter(Boolean)
                          .join(" ") || "Owner name not provided"}
                      </p>
                      <p>{selectedHouse.email || "Email not provided"}</p>
                      <p>{selectedHouse.phone || "Phone not provided"}</p>
                    </DetailGroup>
                  </motion.div>

                  {/* Business & location */}
                  <motion.div variants={drawerItem}>
                    <DetailGroup icon={Store} title="Business and location">
                      <p>
                        {selectedHouse.description || "No description provided"}
                      </p>
                      <p>{addressText(selectedHouse.address)}</p>
                      <div className="mt-2 grid grid-cols-2 gap-2.5">
                        <motion.div
                          whileHover={{ y: -2, scale: 1.02 }}
                          transition={springSnappy}
                          className="p-3 transition-shadow rounded-xl bg-slate-50 hover:shadow-sm"
                        >
                          <p className="text-[10px] font-bold uppercase text-slate-400">
                            Available meals
                          </p>
                          <p className="text-lg font-black text-orange-600">
                            {selectedHouse.availableMeals ?? 0}
                          </p>
                        </motion.div>
                        <motion.div
                          whileHover={{ y: -2, scale: 1.02 }}
                          transition={springSnappy}
                          className="p-3 transition-shadow rounded-xl bg-slate-50 hover:shadow-sm"
                        >
                          <p className="text-[10px] font-bold uppercase text-slate-400">
                            Total orders
                          </p>
                          <p className="text-lg font-black text-blue-600">
                            {selectedHouse.totalOrders ?? 0}
                          </p>
                        </motion.div>
                      </div>
                    </DetailGroup>
                  </motion.div>

                  {/* Location verification and correction */}
                  <motion.div variants={drawerItem}>
                    <DetailGroup icon={Building2} title="Location verification">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge
                          status={selectedHouse.locationStatus || "pending"}
                        />
                        {selectedHouse.locationUpdatedAt ? (
                          <span className="text-xs text-slate-500">
                            Updated{" "}
                            {new Date(
                              selectedHouse.locationUpdatedAt,
                            ).toLocaleString()}
                          </span>
                        ) : null}
                      </div>

                      {selectedHouse.locationUpdatedBy ? (
                        <span className="text-xs text-slate-500">
                          Updated by an administrator
                        </span>
                      ) : null}
                      <div className="mt-3 flex flex-wrap gap-2">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={useCurrentLocation}
                          disabled={locationLoading || geocodeLoading}
                          className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
                        >
                          {locationLoading ? (
                            <LoaderCircle size={16} className="animate-spin" />
                          ) : (
                            <Crosshair size={16} />
                          )}
                          Use Current Location
                        </motion.button>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={() =>
                            updateAddressFromCoordinates(
                              locationDraft.lat,
                              locationDraft.lng,
                            )
                          }
                          disabled={
                            !isValidLocationDraft(locationDraft) ||
                            locationLoading ||
                            geocodeLoading
                          }
                          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 disabled:opacity-50"
                        >
                          {geocodeLoading ? (
                            <LoaderCircle size={16} className="animate-spin" />
                          ) : (
                            <MapPin size={16} />
                          )}
                          Use Address from Pin
                        </motion.button>
                      </div>
                      {locationNotice ? (
                        <p
                          role="status"
                          className={`mt-2 text-sm ${
                            locationNotice.type === "success"
                              ? "text-emerald-700"
                              : locationNotice.type === "error"
                                ? "text-red-600"
                                : locationNotice.type === "warning"
                                  ? "text-amber-700"
                                  : "text-slate-600"
                          }`}
                        >
                          {locationNotice.message}
                        </p>
                      ) : null}

                      {isValidLocationDraft(locationDraft) ? (
                        <div className="mt-3 overflow-hidden border rounded-2xl border-slate-200">
                          <MapContainer
                            key={selectedHouse._id}
                            center={[locationDraft.lat, locationDraft.lng]}
                            zoom={15}
                            scrollWheelZoom
                            style={{ height: 220, width: "100%" }}
                          >
                            <TileLayer
                              attribution="&copy; OpenStreetMap contributors"
                              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                            />
                            <LocationMapCenter center={locationDraft} />
                            <LocationMapClick
                              onChange={(point) =>
                                updateLocationDraft(point.lat, point.lng, true)
                              }
                            />
                            <Marker
                              draggable
                              position={[
                                locationDraft.lat,
                                locationDraft.lng,
                              ]}
                              eventHandlers={{
                                dragend: event => {
                                  const point = event.target.getLatLng();
                                  updateLocationDraft(point.lat, point.lng, true);
                                },
                              }}
                            />
                          </MapContainer>
                        </div>
                      ) : (
                        <div className="mt-3 px-4 py-8 text-center rounded-2xl bg-slate-50 text-slate-500">
                          No valid GPS pin has been saved.
                        </div>
                      )}

                      <div className="grid gap-2 mt-3 sm:grid-cols-2">
                        <label className="text-xs font-bold text-slate-600">
                          Latitude
                          <input
                            value={locationDraft?.lat ?? ""}
                            onChange={(event) =>
                              updateLocationDraft(
                                event.target.value,
                                locationDraft?.lng,
                              )
                            }
                            type="number"
                            step="0.000001"
                            className="w-full mt-1 px-3 py-2 text-sm font-normal border rounded-xl border-slate-200"
                          />
                        </label>
                        <label className="text-xs font-bold text-slate-600">
                          Longitude
                          <input
                            value={locationDraft?.lng ?? ""}
                            onChange={(event) =>
                              updateLocationDraft(
                                locationDraft?.lat,
                                event.target.value,
                              )
                            }
                            type="number"
                            step="0.000001"
                            className="w-full mt-1 px-3 py-2 text-sm font-normal border rounded-xl border-slate-200"
                          />
                        </label>
                      </div>

                      <label className="block mt-3 text-xs font-bold text-slate-600">
                        Corrected address
                        <textarea
                          value={
                            selectedHouse.address?.addressLine ||
                            selectedHouse.address?.fullAddress ||
                            ""
                          }
                          onChange={event => {
                            geocodeRequestSequence.current += 1;
                            setGeocodeLoading(false);
                            setAddressEdited(true);
                            setSelectedHouse(current => ({
                              ...current,
                              address: {
                                ...current.address,
                                addressLine: event.target.value,
                                fullAddress: event.target.value,
                              },
                            }));
                          }}
                          rows={2}
                          className="w-full mt-1 px-3 py-2 text-sm font-normal border rounded-xl border-slate-200"
                        />
                      </label>

                      <label className="block mt-3 text-xs font-bold text-slate-600">
                        Correction reason
                        <input
                          value={locationReason}
                          onChange={event =>
                            setLocationReason(event.target.value)
                          }
                          placeholder="Required when requesting correction"
                          className="w-full mt-1 px-3 py-2 text-sm font-normal border rounded-xl border-slate-200"
                        />
                      </label>

                      <div className="flex flex-wrap gap-2 mt-3">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={() => saveLocation()}
                          disabled={
                            actionId === `location:${selectedHouse._id}` ||
                            !isValidLocationDraft(locationDraft)
                          }
                          className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
                        >
                          {actionId === `location:${selectedHouse._id}` ? (
                            <LoaderCircle size={16} className="animate-spin" />
                          ) : (
                            <MapPin size={16} />
                          )}
                          Save Location
                        </motion.button>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={() => saveLocation("verified")}
                          disabled={actionId === `location:${selectedHouse._id}`}
                          className="px-4 py-2 text-sm font-bold text-white bg-green-600 rounded-xl disabled:opacity-60"
                        >
                          Save and verify
                        </motion.button>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={() =>
                            saveLocation("needs_correction")
                          }
                          disabled={actionId === `location:${selectedHouse._id}`}
                          className="px-4 py-2 text-sm font-bold border rounded-xl border-amber-300 bg-amber-50 text-amber-700 disabled:opacity-60"
                        >
                          Save and request correction
                        </motion.button>
                      </div>
                    </DetailGroup>
                  </motion.div>

                  {/* Registration */}
                  <motion.div variants={drawerItem}>
                    <DetailGroup
                      icon={Building2}
                      title="Registration and status"
                    >
                      <p>
                        Registered:{" "}
                        {selectedHouse.createdAt
                          ? new Date(selectedHouse.createdAt).toLocaleString()
                          : "—"}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <StatusBadge
                          status={selectedHouse.approvalStatus || "pending"}
                        />
                        <StatusBadge
                          status={
                            selectedHouse.isActive ? "active" : "suspended"
                          }
                        />
                      </div>
                      {selectedHouse.rejectionReason && (
                        <motion.p
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={springSoft}
                          className="px-3 py-2 mt-2 text-xs font-medium border rounded-lg border-rose-200 bg-rose-50 text-rose-700"
                        >
                          Rejection reason: {selectedHouse.rejectionReason}
                        </motion.p>
                      )}
                      {selectedHouse.kyc && (
                        <div className="mt-3 space-y-1.5">
                          <p className="font-semibold text-slate-800">
                            Submitted documents
                          </p>
                          {submittedDocuments.length ? (
                            submittedDocuments.map(([label, path]) => (
                              <motion.a
                                key={label}
                                href={
                                  path.startsWith("http")
                                    ? path
                                    : `${API_ORIGIN}${path.startsWith("/") ? path : `/${path}`}`
                                }
                                target="_blank"
                                rel="noreferrer"
                                whileHover={{ x: 2 }}
                                transition={springSnappy}
                                className="block text-orange-700 underline-offset-2 hover:underline"
                              >
                                {label}
                              </motion.a>
                            ))
                          ) : (
                            <p className="text-xs text-slate-500">
                              No documents submitted
                            </p>
                          )}
                        </div>
                      )}
                    </DetailGroup>
                  </motion.div>
                </motion.div>
              ) : null}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

/* ─── Sub-components ──────────────────────────────────── */

function DetailGroup({ icon: Icon, title, children }) {
  return (
    <section className="p-4 bg-white border rounded-2xl border-slate-200">
      <h3 className="flex items-center gap-2 mb-3 font-bold text-slate-900">
        <span className="rounded-lg bg-orange-50 p-1.5 text-orange-500">
          <Icon className="h-3.5 w-3.5" />
        </span>
        {title}
      </h3>
      <div className="space-y-2 break-words text-slate-600">{children}</div>
    </section>
  );
}

function StatusBadge({ status }) {
  const approved = ["approved", "active", "verified"].includes(status);
  const danger = [
    "rejected",
    "suspended",
    "needs_correction",
  ].includes(status);
  const className = approved
    ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
    : danger
      ? "bg-red-50 text-red-700 ring-red-200"
      : "bg-amber-50 text-amber-700 ring-amber-200";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold capitalize ring-1 ${className}`}
    >
      <span
        className={`mr-1.5 h-1.5 w-1.5 rounded-full ${
          approved ? "bg-emerald-500" : danger ? "bg-red-500" : "bg-amber-500"
        }`}
      />
      {status}
    </span>
  );
}

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Bike,
  ChevronRight,
  Clock3,
  Gift,
  Heart,
  MapPin,
  Sparkles,
  Star,
  UtensilsCrossed,
} from "lucide-react";

import SectionHeading from "../../components/common/SectionHeading";
import Button from "../../components/common/Button";
import api from "../../api/axios";

const containerVariants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.1,
    },
  },
};

const cardVariants = {
  hidden: {
    opacity: 0,
    y: 35,
    scale: 0.96,
  },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.55,
      ease: "easeOut",
    },
  },
};

export default function RestaurantShowcase() {
  const [restaurants, setRestaurants] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    api
      .get("/customers/vendors", { params: { sortBy: "rating", limit: 8 } })
      .then((response) => {
        if (mounted) setRestaurants(response.data?.data || []);
      })
      .catch(() => {
        if (mounted) setRestaurants([]);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);
  const handleRestaurantClick = (restaurant) => {
    console.log("Selected restaurant:", restaurant);

    // React Router use karne ke baad:
    // navigate(`/restaurant/${restaurant.id}`);
  };

  const handleFavourite = (event, restaurant) => {
    event.stopPropagation();

    console.log("Favourite restaurant:", restaurant.businessName || restaurant.name);
  };

  return (
    <section
      id="restaurants"
      className="relative overflow-hidden bg-[#fffaf6] py-20 sm:py-24 lg:py-28"
    >
      {/* Background decoration */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute -left-52 top-24 h-[420px] w-[420px] rounded-full bg-orange-200/35 blur-3xl" />

        <div className="absolute -right-52 bottom-0 h-[450px] w-[450px] rounded-full bg-red-200/30 blur-3xl" />

        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(249,115,22,0.06)_1px,transparent_1px)] bg-[size:28px_28px]" />
      </div>

      <div className="relative px-4 mx-auto max-w-7xl sm:px-6 lg:px-8">
        {/* Heading */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="mb-4 inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-4 py-2 text-xs font-bold uppercase tracking-[0.16em] text-orange-600"
            >
              <Sparkles className="w-4 h-4" />
              Popular near you
            </motion.div>

            <SectionHeading
              align="left"
              title="Discover the best food around you."
              subtitle="From your favourite local dhaba to the bakery around the corner, explore trusted places delivering near you."
            />
          </div>

          <Button
            variant="secondary"
            className="items-center hidden gap-2 px-6 py-3 rounded-full group lg:inline-flex"
          >
            Explore all restaurants
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
          </Button>
        </div>

        {/* Restaurant cards */}
        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.12 }}
          className="grid gap-6 mt-12 sm:grid-cols-2 xl:grid-cols-4"
        >
          {loading ? (
            Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="h-80 animate-pulse rounded-[26px] bg-slate-100" />
            ))
          ) : restaurants.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-orange-200 bg-white px-6 py-12 text-center">
              <p className="text-base font-bold text-gray-800">No online restaurants are available</p>
              <p className="mt-2 text-sm text-gray-500">Please check back when nearby vendors are accepting orders.</p>
            </div>
          ) : restaurants.map((restaurant, index) => (
            <motion.article
              key={restaurant._id || restaurant.id || restaurant.businessName || index}
              variants={cardVariants}
              whileHover={{ y: -10 }}
              onClick={() => handleRestaurantClick(restaurant)}
              className="group relative cursor-pointer overflow-hidden rounded-[26px] border border-orange-100/80 bg-white shadow-[0_12px_40px_rgba(15,23,42,0.07)] transition-all duration-300 hover:border-orange-200 hover:shadow-[0_25px_60px_rgba(249,115,22,0.16)]"
            >
              {/* Restaurant image */}
              <div className="relative overflow-hidden h-52 bg-orange-50">
                <img
                  src={restaurant.profileImage || restaurant.image || ""}
                  alt={restaurant.businessName || restaurant.name || "Restaurant"}
                  loading="lazy"
                  className="object-cover w-full h-full transition-transform duration-700 group-hover:scale-110"
                />

                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-black/20" />

                {/* Card number */}
                <span className="absolute left-4 top-4 rounded-full border border-white/30 bg-black/20 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-md">
                  #{String(index + 1).padStart(2, "0")}
                </span>

                {/* Favourite */}
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.85 }}
                  aria-label={`Add ${restaurant.businessName || restaurant.name} to favourites`}
                  onClick={(event) => handleFavourite(event, restaurant)}
                  className="absolute flex items-center justify-center w-10 h-10 text-gray-500 transition-colors border rounded-full shadow-lg right-4 top-4 border-white/30 bg-white/90 backdrop-blur hover:bg-red-50 hover:text-red-500"
                >
                  <Heart className="h-[18px] w-[18px]" />
                </motion.button>

                {/* Offer */}
                {/* Image information */}
                <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                  <div className="flex items-end justify-between gap-3">
                    <div className="min-w-0">
                      <p className="mb-1 flex items-center gap-1.5 text-[10px] font-medium text-white/75">
                        <UtensilsCrossed className="w-3 h-3" />
                        {restaurant.businessType || restaurant.type || "Restaurant"}
                      </p>

                      <h3 className="text-lg font-extrabold tracking-tight truncate">
                        {restaurant.businessName || restaurant.name}
                      </h3>
                    </div>

                    <div className="flex shrink-0 items-center gap-1 rounded-lg bg-green-500 px-2 py-1.5 text-xs font-extrabold text-white shadow-lg">
                      {restaurant.rating || "New"}
                      <Star className="w-3 h-3 fill-white" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Card content */}
              <div className="relative p-4">
                {/* Logo */}
                <div>
                  <p className="text-sm font-medium text-gray-500 truncate">
                    {restaurant.businessType?.replaceAll("_", " ") || restaurant.cuisine || "Restaurant"}
                  </p>
                </div>

                {/* Delivery details */}
                <div className="grid grid-cols-3 px-2 py-3 mt-4 border border-gray-100 divide-x divide-gray-100 rounded-2xl bg-gray-50/80">
                  <div className="flex flex-col items-center gap-1 text-center">
                    <Clock3 className="w-4 h-4 text-orange-500" />

                    <span className="whitespace-nowrap text-[10px] font-bold text-gray-700">
                      {restaurant.averagePreparationTime
                        ? `${restaurant.averagePreparationTime} min`
                        : "Preparation time varies"}
                    </span>
                  </div>

                  <div className="flex flex-col items-center gap-1 text-center">
                    <MapPin className="w-4 h-4 text-orange-500" />

                    <span className="whitespace-nowrap text-[10px] font-bold text-gray-700">
                      {restaurant.isVeg ? "Pure veg" : "Veg & non-veg"}
                    </span>
                  </div>

                  <div className="flex flex-col items-center gap-1 text-center">
                    <Bike className="w-4 h-4 text-orange-500" />

                    <span className="whitespace-nowrap text-[10px] font-bold text-gray-700">
                      {restaurant.minimumOrderAmount
                        ? `₹${restaurant.minimumOrderAmount} min`
                        : "No minimum"}
                    </span>
                  </div>
                </div>

                {/* Status and button */}
                <div className="flex items-center justify-between gap-3 mt-4">
                  <div
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[10px] font-bold ${
                      restaurant.isOnline !== false
                        ? "bg-green-50 text-green-700"
                        : "bg-red-50 text-red-600"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        restaurant.isOnline !== false
                          ? "animate-pulse bg-green-500"
                          : "bg-red-500"
                      }`}
                    />

                    {restaurant.isOnline !== false ? "Accepting orders" : "Currently closed"}
                  </div>

                  <button
                    type="button"
                    disabled={restaurant.isOnline === false}
                    onClick={(event) => {
                      event.stopPropagation();

                      if (restaurant.isOnline !== false) {
                        handleRestaurantClick(restaurant);
                      }
                    }}
                    className={`group/button flex items-center gap-1 rounded-full px-4 py-2 text-xs font-bold transition-all ${
                      restaurant.isOnline !== false
                        ? "bg-gradient-to-r from-orange-500 to-red-500 text-white shadow-md shadow-orange-500/20 hover:shadow-lg"
                        : "cursor-not-allowed bg-gray-100 text-gray-400"
                    }`}
                  >
                    {restaurant.isOnline !== false ? "View menu" : "Unavailable"}

                    <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover/button:translate-x-0.5" />
                  </button>
                </div>

              </div>
            </motion.article>
          ))}
        </motion.div>

        {/* Mobile CTA */}
        <div className="flex justify-center mt-10 lg:hidden">
          <Button
            variant="secondary"
            className="flex items-center gap-2 py-3 rounded-full group px-7"
          >
            Explore all restaurants
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
          </Button>
        </div>
      </div>
    </section>
  );
}

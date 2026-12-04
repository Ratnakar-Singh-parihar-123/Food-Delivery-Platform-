import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import api from "../../api/axios";

export default function CategoryMarquee() {
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    let mounted = true;
    api
      .get("/customers/categories")
      .then((response) => {
        if (mounted) setCategories(response.data?.data || []);
      })
      .catch(() => {
        if (mounted) setCategories([]);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const labels = categories.map((category) => category.name).filter(Boolean);
  if (labels.length === 0) return null;

  return (
    <div className="py-6 overflow-hidden bg-white/50 border-y border-gray-100/50">
      <motion.div
        className="flex whitespace-nowrap"
        animate={{ x: ["0%", "-100%"] }}
        transition={{ duration: 30, repeat: Infinity, ease: "linear" }}
      >
        {[...labels, ...labels].map((cat, i) => (
          <span key={i} className="mx-8 text-lg font-medium text-gray-700">
            {cat}
          </span>
        ))}
      </motion.div>
    </div>
  );
}

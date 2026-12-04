import { useEffect, useState } from "react";
import { ArrowRight, X } from "lucide-react";

export default function AnnouncementBar() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    document.documentElement.style.setProperty(
      "--fm-announcement-height",
      visible ? "36px" : "0px",
    );
  }, [visible]);

  if (!visible) return null;

  return (
    <aside className="fm-announcement" aria-label="FoodMitra announcement">
      <p>Discover local favourites with FoodMitra</p>
      <a href="#explore">
        Explore food <ArrowRight size={13} />
      </a>
      <button
        type="button"
        aria-label="Dismiss announcement"
        onClick={() => setVisible(false)}
      >
        <X size={14} />
      </button>
    </aside>
  );
}

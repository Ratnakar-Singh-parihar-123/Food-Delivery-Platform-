import { motion } from "framer-motion";
import { ArrowRight, MapPin, Navigation, Smartphone } from "lucide-react";

export default function ServiceAreas() {
  const openAppDownload = () =>
    document
      .getElementById("download-app")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <section id="service-areas" className="fm-area-section">
      <div className="fm-area-section__inner">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="fm-area-section__copy"
        >
          <span className="fm-section-eyebrow">
            <MapPin size={15} /> Around your neighbourhood
          </span>
          <h2>Good things start close to home.</h2>
          <p>
            Service availability can vary by location. Choose your delivery
            address in the FoodMitra app to see what is available near you.
          </p>
          <button type="button" onClick={openAppDownload}>
            Get the FoodMitra app <ArrowRight size={17} />
          </button>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          className="fm-area-section__visual"
          aria-label="Illustration of choosing a delivery location"
        >
          <div className="fm-area-section__map">
            <span className="fm-area-section__road fm-area-section__road--one" />
            <span className="fm-area-section__road fm-area-section__road--two" />
            <span className="fm-area-section__road fm-area-section__road--three" />
            <span className="fm-area-section__block fm-area-section__block--one" />
            <span className="fm-area-section__block fm-area-section__block--two" />
            <span className="fm-area-section__block fm-area-section__block--three" />
            <span className="fm-area-section__pin"><MapPin size={24} /></span>
            <span className="fm-area-section__location">
              <Navigation size={15} /> Set your delivery location
            </span>
            <span className="fm-area-section__hint">
              <Smartphone size={17} /> Availability shown in the app
            </span>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

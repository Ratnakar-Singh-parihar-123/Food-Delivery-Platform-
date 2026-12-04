import { motion } from "framer-motion";
import SectionHeading from "../../components/common/SectionHeading";
import { ArrowUpRight, Zap, Store, Shield, Gift, Map, Heart } from "lucide-react";

const features = [
  { icon: Zap, label: "Delivery updates", desc: "Follow each step of your order.", href: "#tracking" },
  {
    icon: Store,
    label: "Local Restaurants",
    desc: "Discover places around you.",
    href: "#restaurants",
  },
  { icon: Shield, label: "Simple ordering", desc: "Explore the FoodMitra app experience.", href: "#app-experience" },
  { icon: Gift, label: "Published offers", desc: "See promotions when they are available.", href: "#offers" },
  { icon: Map, label: "Order journey", desc: "See the steps from kitchen to doorstep.", href: "#delivery-journey" },
  { icon: Heart, label: "Local at heart", desc: "A platform for local food favourites.", href: "#explore" },
];

export default function WhyChooseUs() {
  return (
    <section id="why-foodmitra" className="py-20 bg-white">
      <div className="px-4 mx-auto max-w-7xl sm:px-6 lg:px-8">
        <SectionHeading
          title="A little closer to the food you love."
          subtitle="Explore the FoodMitra experience, from local discovery to delivery updates."
        />
        <div className="mt-12 grid overflow-hidden rounded-[28px] border border-[#ece4dc] bg-white sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feat, idx) => (
            <motion.a
              key={idx}
              href={feat.href}
              whileHover={{
                y: -5,
                boxShadow: "0 10px 30px -10px rgba(0,0,0,0.1)",
              }}
              className="fm-benefit-card group relative min-h-[238px] border-b border-r border-[#eee7df] p-7 text-left transition-all last:border-r-0"
            >
              <span className="absolute right-5 top-5 text-[10px] font-bold tabular-nums text-[#d8cfc6]">
                0{idx + 1}
              </span>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#fff0e7] text-[#d84f30] ring-1 ring-[#e85d3a]/10">
                <feat.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-8 text-xl font-bold tracking-tight text-[#201b18]">
                {feat.label}
              </h3>
              <p className="mt-2 max-w-[14rem] text-sm leading-6 text-[#777067]">{feat.desc}</p>
              <span className="fm-benefit-card__link absolute bottom-6 left-7 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100">
                Explore <ArrowUpRight size={14} />
              </span>
            </motion.a>
          ))}
        </div>
      </div>
    </section>
  );
}

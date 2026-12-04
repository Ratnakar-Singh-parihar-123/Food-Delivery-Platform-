import { motion } from "framer-motion";
import SectionHeading from "../../components/common/SectionHeading";
import { MapPin, Utensils, ShoppingBag, Truck } from "lucide-react";

const steps = [
  {
    icon: MapPin,
    label: "Choose your location",
    desc: "Enter your address to find nearby eateries.",
  },
  {
    icon: Utensils,
    label: "Pick your favourite place",
    desc: "Browse menus and select your dishes.",
  },
  {
    icon: ShoppingBag,
    label: "Place your order",
    desc: "Confirm and pay easily with one tap.",
  },
  {
    icon: Truck,
    label: "Track & enjoy",
    desc: "Follow your rider live until it arrives.",
  },
];

export default function HowItWorks() {
  return (
    <section id="how-it-works" className="overflow-hidden py-20 bg-[#fdf8f2]">
      <div className="px-4 mx-auto max-w-7xl sm:px-6 lg:px-8">
        <SectionHeading
          title="Good food is just a few taps away."
          subtitle="Simple, fast, and reliable – from order to delivery."
        />
        <div className="relative mt-16 grid rounded-[28px] border border-[#eee5dc] bg-white px-4 py-8 shadow-[0_18px_50px_rgba(69,47,32,0.055)] md:grid-cols-4 md:px-2">
          {steps.map((step, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.15 }}
              className="relative flex flex-col items-center px-4 text-center"
            >
              <div className="relative flex h-16 w-16 items-center justify-center rounded-[20px] bg-[#fff1e7] text-[#e85d3a] ring-1 ring-[#e85d3a]/10">
                <step.icon className="h-7 w-7" />
                <span className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#20272f] text-[9px] font-bold text-white">
                  {idx + 1}
                </span>
              </div>
              <h3 className="mt-4 text-xl font-bold text-brand-dark">
                {step.label}
              </h3>
              <p className="mt-2 text-gray-600">{step.desc}</p>
              {idx < steps.length - 1 && (
                <div
                  className="hidden md:block absolute top-10 left-1/2 w-full h-0.5 bg-brand-primary/20"
                  style={{ transform: "translateX(-50%)" }}
                />
              )}
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

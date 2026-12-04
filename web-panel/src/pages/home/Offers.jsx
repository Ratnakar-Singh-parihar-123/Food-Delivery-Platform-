import { motion } from "framer-motion";
import SectionHeading from "../../components/common/SectionHeading";
import Button from "../../components/common/Button";
import { Tag } from "lucide-react";

export default function Offers() {
  return (
    <section id="offers" className="relative overflow-hidden py-24 text-white">
      <div className="absolute inset-0 bg-[#15120f]" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_82%_20%,rgba(212,175,55,.16),transparent_28%),radial-gradient(circle_at_10%_90%,rgba(232,93,58,.10),transparent_28%)]" />
      <div className="relative px-4 mx-auto max-w-7xl sm:px-6 lg:px-8">
        <div className="grid items-center gap-10 lg:grid-cols-[1fr_.75fr]">
          <div>
            <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#d4af37]/30 bg-[#d4af37]/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.18em] text-[#e8c968]">
              <Tag className="h-4 w-4" />
              FoodMitra benefits
            </motion.div>
            <h2 className="max-w-2xl text-4xl font-black tracking-tight sm:text-5xl lg:text-6xl">
              More value, <span className="text-[#e8c968]">every time.</span>
            </h2>
            <p className="mt-5 max-w-xl text-base leading-8 text-white/65">
              Discover verified restaurants and published offers in one place. Promotional availability is always shown as it becomes active in the app.
            </p>
          </div>
          <motion.div initial={{ opacity: 0, x: 30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} className="rounded-[32px] border border-[#d4af37]/25 bg-white/[0.055] p-6 shadow-2xl backdrop-blur-sm sm:p-8">
            <h3 className="text-lg font-bold text-[#f1d889]">A clearer way to choose</h3>
            <div className="mt-6 grid gap-3">
              {["Browse published local offers", "Compare nearby restaurants", "Review menus before you order"].map((item) => (
                <div key={item} className="flex items-center gap-3 rounded-2xl border border-white/8 bg-black/20 px-4 py-4 text-sm text-white/80">
                  <span className="h-2 w-2 rounded-full bg-[#d4af37] shadow-[0_0_14px_rgba(212,175,55,.8)]" />
                  {item}
                </div>
              ))}
            </div>
            <Button
              type="button"
              variant="secondary"
              className="mt-6 border-[#d4af37]/30 bg-[#d4af37] text-[#17120b] hover:bg-[#f0cf66]"
              onClick={() => document.getElementById("restaurants")?.scrollIntoView({ behavior: "smooth", block: "start" })}
            >
              Explore restaurants
            </Button>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

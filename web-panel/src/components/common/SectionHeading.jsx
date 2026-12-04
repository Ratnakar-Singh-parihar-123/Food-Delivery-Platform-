export default function SectionHeading({ title, subtitle, className = "" }) {
  return (
    <div className={`text-center ${className}`}>
      <span className="mb-4 inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em] text-[#d84f30]">
        <span className="h-px w-7 bg-[#e85d3a]/60" />
        FoodMitra
        <span className="h-px w-7 bg-[#e85d3a]/60" />
      </span>
      <h2 className="text-balance text-3xl font-bold leading-[1.08] tracking-[-0.045em] text-[#201b18] md:text-4xl lg:text-5xl">
        {title}
      </h2>
      {subtitle && (
        <p className="max-w-2xl mx-auto mt-4 text-lg text-gray-600">
          {subtitle}
        </p>
      )}
    </div>
  );
}

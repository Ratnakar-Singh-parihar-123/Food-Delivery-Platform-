import { Layers } from "lucide-react";
import { AdminEmptyState, AdminSurface } from "./ui/AdminUI";

export default function Placeholder({
  title,
  description = "This section is ready for future configuration and is not currently linked to an active backend workflow.",
}) {
  return (
    <main className="mx-auto max-w-4xl py-8">
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_18px_50px_rgba(15,23,42,0.07)]">
        <div className="border-b border-slate-100 bg-slate-950 px-6 py-5 text-white">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/45">Platform module</p>
          <h1 className="mt-1 text-xl font-bold tracking-tight">{title || "Module Unavailable"}</h1>
        </div>
        <div className="grid min-h-[360px] place-items-center px-6 py-12">
          <AdminEmptyState
            icon={Layers}
            title="Backend workflow not yet exposed"
            description={description}
          />
        </div>
      </div>
    </main>
  );
}

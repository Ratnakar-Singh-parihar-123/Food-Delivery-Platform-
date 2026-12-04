import SectionHeading from "../../components/common/SectionHeading";
import { MessageSquare } from "lucide-react";

export default function Testimonials() {
  return (
    <section id="testimonials" className="py-20 bg-brand-light">
      <div className="px-4 mx-auto max-w-7xl sm:px-6 lg:px-8">
        <SectionHeading
          title="Customer reviews"
          subtitle="Verified customer feedback will appear here."
        />
        <div className="max-w-3xl mx-auto mt-12 rounded-2xl border border-gray-100 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
            <MessageSquare className="h-5 w-5" />
          </div>
          <p className="mt-4 text-sm font-medium text-gray-600">
            No verified public reviews are available yet.
          </p>
        </div>
      </div>
    </section>
  );
}

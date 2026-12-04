import { MapPin, Bike, Home, Clock } from "lucide-react";

const statuses = [
  "Order placed",
  "Restaurant preparing",
  "Delivery in progress",
  "Delivered",
];

export default function LiveTracking() {
  return (
    <section id="tracking" className="py-20 bg-gray-50">
      <div className="px-4 mx-auto max-w-7xl sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-bold text-brand-dark">
              Order updates, at every step.
            </h2>
            <p className="mt-4 text-gray-600">
              Follow your order journey in the FoodMitra app, from confirmation
              through delivery.
            </p>
            <div className="mt-8 space-y-4">
              {statuses.map((status, idx) => (
                <div key={idx} className="flex items-center gap-4">
                  <div
                    className="grid h-7 w-7 place-items-center rounded-full border border-orange-200 bg-orange-50 text-[10px] font-bold text-orange-700"
                  >{String(idx + 1).padStart(2, "0")}</div>
                  <span className="text-sm font-medium text-gray-700">{status}</span>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-3 p-4 mt-6 bg-white border border-gray-200 shadow-sm rounded-xl">
              <Clock className="w-6 h-6 text-brand-primary" />
              <span className="text-sm font-medium text-gray-600">
                Status updates appear as your order progresses.
              </span>
            </div>
          </div>
          <div className="relative overflow-hidden bg-white border border-gray-200 shadow-xl h-80 rounded-2xl">
            <div className="absolute inset-0 p-6 bg-gradient-to-br from-brand-light to-orange-50/30">
              <div className="relative w-full h-full">
                <MapPin className="absolute w-8 h-8 left-1/4 top-1/4 text-brand-primary" />
                <Home className="absolute w-8 h-8 text-green-500 right-1/4 bottom-1/4" />
                <div className="absolute -translate-x-1/2 -translate-y-1/2 left-1/2 top-1/2">
                  <Bike className="w-10 h-10 text-brand-primary animate-bounce" />
                </div>
                {/* Animated path */}
                <svg className="absolute inset-0 w-full h-full">
                  <line
                    x1="25%"
                    y1="25%"
                    x2="75%"
                    y2="75%"
                    stroke="#e85d3a"
                    strokeWidth="4"
                    strokeDasharray="10 10"
                  />
                  <circle
                    cx="50%"
                    cy="50%"
                    r="6"
                    fill="#e85d3a"
                  />
                </svg>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

import { useEffect, useState } from "react";
import {
  LifeBuoy,
  Phone,
  Mail,
  MessageCircle,
  HelpCircle,
  ChevronDown,
  Send,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";
import { useVendor } from "../../src/context/VendorContext";
import api from "../../src/api/axios";
import {
  createVendorSupportTicketApi,
  getVendorSupportTicketsApi,
} from "../../src/api/vendorApi";

const FAQS = [
  {
    q: "When are weekly vendor payouts settled?",
    a: "Payout timing follows the settlement rules shown in Earnings. Payment confirmation, reconciliation and provider availability determine when a payout is paid.",
  },
  {
    q: "How do I mark an item as out of stock?",
    a: "Go to 'Menu Items' from the sidebar, find the dish, and toggle the 'Available' switch to 'Out of stock'. It will instantly be hidden from customer order carts.",
  },
  {
    q: "What should I do if a rider is delayed?",
    a: "You can find the assigned delivery partner's name and direct contact phone number on the Live Orders or Order Details screen. Tap 'Call Rider' to coordinate arrival.",
  },
  {
    q: "How can I update my restaurant opening and closing hours?",
    a: "You can use the 'Store Open / Closed' toggle in the top bar anytime. When set to 'Store Closed', customer order placements are automatically paused until you reopen.",
  },
  {
    q: "Can I update my food prices anytime?",
    a: "Yes! Edit any dish in 'Menu Items', update the price (₹), and save. The new pricing reflects immediately for all new incoming orders.",
  },
];

export default function VendorSupport() {
  const { vendor } = useVendor();
  const [openFaq, setOpenFaq] = useState(0);
  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketMessage, setTicketMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [support, setSupport] = useState(null);
  const [tickets, setTickets] = useState([]);

  useEffect(() => {
    let active = true;
    api
      .get("/platform/public")
      .then((response) => {
        if (active) setSupport(response.data?.data?.support || null);
      })
      .catch(() => {
        if (active) setSupport(null);
      });
    getVendorSupportTicketsApi()
      .then((response) => {
        if (active) setTickets(response?.data?.tickets || []);
      })
      .catch(() => {
        if (active) setTickets([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmitTicket = async (e) => {
    e.preventDefault();
    if (!support?.ticket?.enabled) {
      toast.error("Online support forms are not currently enabled.");
      return;
    }
    if (!ticketSubject.trim() || !ticketMessage.trim()) {
      toast.error("Please fill in subject and message.");
      return;
    }
    setSubmitting(true);
    try {
      setSubmitting(true);
      const response = await createVendorSupportTicketApi({
        subject: ticketSubject,
        message: ticketMessage,
        type: "General",
      });
      toast.success(`Support ticket ${response?.data?.ticket?.id || ""} submitted`);
      const refresh = await getVendorSupportTicketsApi();
      setTickets(refresh?.data?.tickets || []);
      setTicketSubject("");
      setTicketMessage("");
    } catch (error) {
      toast.error(error?.response?.data?.message || "Could not submit support ticket.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6 pb-12 mx-auto">
      {/* ─── Header ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-white border border-slate-100 shadow-sm rounded-3xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-2xl bg-orange-50 text-orange-600">
              <LifeBuoy className="w-6 h-6" />
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Merchant Help & Partner Support
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            Dedicated assistance for orders, payments, riders, and platform operations.
          </p>
        </div>
      </div>

      {support && (
        <div className="p-5 bg-white border border-slate-100 rounded-3xl shadow-sm space-y-2 text-xs text-slate-600">
          {(support.supportHours || support.availableDays?.length > 0) && (
            <p>
              <span className="font-bold text-slate-900">Support availability:</span>{" "}
              {support.supportHours || "Hours not specified"}
              {support.availableDays?.length ? ` · ${support.availableDays.join(", ")}` : ""}
            </p>
          )}
          {support.instructions && (
            <p><span className="font-bold text-slate-900">Instructions:</span> {support.instructions}</p>
          )}
          {support.conditions && (
            <p><span className="font-bold text-slate-900">Conditions:</span> {support.conditions}</p>
          )}
          {support.emergency?.enabled && (
            <p><span className="font-bold text-slate-900">Emergency:</span> {support.emergency.value} — {support.emergency.description}</p>
          )}
          {support.updatedAt && (
            <p className="text-slate-400">Updated: {new Date(support.updatedAt).toLocaleString()}</p>
          )}
        </div>
      )}

      {/* ─── Contact Channels Grid ─── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {support?.phone?.enabled && (
        <div className="p-5 bg-white border border-slate-100 rounded-3xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="p-2.5 rounded-2xl bg-blue-50 text-blue-600 w-fit mb-3">
              <Phone className="w-5 h-5" />
            </div>
            <h4 className="text-sm font-black text-slate-900">Merchant Helpline</h4>
            <p className="text-xs text-slate-400 mt-1">Direct merchant support line</p>
          </div>
          <a
            href={`tel:${String(support.phone.value || "").replace(/[^\d+]/g, "")}`}
            className="mt-4 font-bold text-xs text-blue-600 hover:underline inline-flex items-center gap-1"
          >
            {support.phone.value} →
          </a>
        </div>
        )}

        {support?.whatsapp?.enabled && (
        <div className="p-5 bg-white border border-slate-100 rounded-3xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="p-2.5 rounded-2xl bg-emerald-50 text-emerald-600 w-fit mb-3">
              <MessageCircle className="w-5 h-5" />
            </div>
            <h4 className="text-sm font-black text-slate-900">WhatsApp Partner Desk</h4>
            <p className="text-xs text-slate-400 mt-1">Instant chat for live orders</p>
          </div>
          <a
            href={support.whatsapp.value}
            target="_blank"
            rel="noreferrer"
            className="mt-4 font-bold text-xs text-emerald-600 hover:underline inline-flex items-center gap-1"
          >
            {support.whatsapp.description || "Message on WhatsApp"} →
          </a>
        </div>
        )}

        {support?.email?.enabled && (
        <div className="p-5 bg-white border border-slate-100 rounded-3xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="p-2.5 rounded-2xl bg-orange-50 text-orange-600 w-fit mb-3">
              <Mail className="w-5 h-5" />
            </div>
            <h4 className="text-sm font-black text-slate-900">Email Support</h4>
            <p className="text-xs text-slate-400 mt-1">For settlements & KYC queries</p>
          </div>
          <a
            href={`mailto:${support.email.value}`}
            className="mt-4 font-bold text-xs text-orange-600 hover:underline inline-flex items-center gap-1"
          >
            {support.email.value} →
          </a>
        </div>
        )}
      </div>

      {/* ─── FAQs Accordion ─── */}
      <div className="p-6 bg-white border border-slate-100 shadow-sm rounded-3xl space-y-4">
        <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
          <HelpCircle className="w-5 h-5 text-orange-500" /> Frequently Asked Questions
        </h3>

        <div className="divide-y divide-slate-100 text-xs">
          {FAQS.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={idx} className="py-3">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex items-center justify-between w-full text-left font-bold text-slate-800 hover:text-orange-600 transition"
                >
                  <span className="text-sm font-bold">{faq.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform duration-200 shrink-0 ml-2 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                <AnimatePresence>
                  {isOpen && (
                    <motion.p
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="mt-2 text-slate-500 leading-relaxed text-xs overflow-hidden"
                    >
                      {faq.a}
                    </motion.p>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>

      {/* ─── Support Ticket Submission Form ─── */}
      {tickets.length > 0 && (
        <div className="p-6 bg-white border border-slate-100 shadow-sm rounded-3xl space-y-3">
          <h3 className="text-base font-black text-slate-900">Your support tickets</h3>
          {tickets.slice(0, 10).map((ticket) => (
            <div key={ticket.id} className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-xs">
              <div>
                <p className="font-bold text-slate-800">{ticket.id}</p>
                <p className="mt-1 text-slate-500">{ticket.issue?.split("\n")[0]}</p>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 font-bold capitalize text-slate-600">{ticket.status}</span>
            </div>
          ))}
        </div>
      )}
      <div className="p-6 bg-white border border-slate-100 shadow-sm rounded-3xl space-y-4">
        <h3 className="text-base font-black text-slate-900 flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Send className="w-5 h-5 text-orange-500" /> Send a Support Query
          </span>
          {vendor?.businessName && (
            <span className="text-[11px] font-bold text-slate-400">
              Partner: {vendor.businessName}
            </span>
          )}
        </h3>
        <p className="text-xs text-slate-400">
          Have an inquiry regarding orders, payments or menu listing? Submit below:
        </p>

        <form onSubmit={handleSubmitTicket} className="space-y-3.5 text-xs">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Subject *
            </label>
            <input
              type="text"
              value={ticketSubject}
              onChange={(e) => setTicketSubject(e.target.value)}
              placeholder="e.g. Settlement issue, Order dispute, Menu assistance..."
              required
              className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white transition"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Message Details *
            </label>
            <textarea
              value={ticketMessage}
              onChange={(e) => setTicketMessage(e.target.value)}
              placeholder="Describe your issue with order number or relevant details..."
              rows={3}
              required
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white transition resize-none"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-orange-500 to-amber-500 rounded-xl shadow-md shadow-orange-500/20 hover:brightness-105 transition disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {submitting ? "Submitting..." : "Send Query"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

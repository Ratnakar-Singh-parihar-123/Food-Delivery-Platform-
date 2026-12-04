import { useEffect, useRef } from "react";
import { ArrowDownToLine, ArrowRight, ShieldCheck, Store, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

const links = [
  { label: "Home", href: "#home", note: "The FoodMitra experience" },
  { label: "Discover food", href: "#explore", note: "Browse food categories" },
  { label: "Restaurants", href: "#restaurants", note: "Find a local favourite" },
  { label: "How it works", href: "#how-it-works", note: "From browse to doorstep" },
  { label: "App experience", href: "#app-experience", note: "FoodMitra in your pocket" },
  { label: "Delivery partners", href: "#riders", note: "Ride with FoodMitra" },
  { label: "Help & FAQs", href: "#faq", note: "Answers and support" },
];

export default function MobileMenu({ open, activeSection, onNavigate, onClose, onDownload, apps }) {
  const reduceMotion = useReducedMotion();
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = document.activeElement;
    panelRef.current?.querySelector("button")?.focus();
    return () => previousFocus?.focus?.();
  }, [open]);

  const keepFocusInDrawer = (event) => {
    if (event.key === "Escape") {
      onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = panelRef.current?.querySelectorAll(
      'a[href], button:not([disabled])',
    );
    if (!focusable?.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            type="button"
            aria-label="Close navigation menu"
            className="fm-mobile-menu__scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.18 }}
            onClick={onClose}
          />
          <motion.aside
            id="fm-mobile-menu"
            role="dialog"
            aria-modal="true"
            aria-label="FoodMitra navigation"
            ref={panelRef}
            onKeyDown={keepFocusInDrawer}
            className="fm-mobile-menu"
            initial={reduceMotion ? false : { opacity: 0, x: "100%" }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, x: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 280 }}
          >
            <div className="fm-mobile-menu__top">
              <span className="fm-mobile-menu__eyebrow">Explore FoodMitra</span>
              <button
                type="button"
                aria-label="Close navigation menu"
                className="fm-mobile-menu__close"
                onClick={onClose}
              >
                <X size={20} />
              </button>
            </div>

            <nav className="fm-mobile-menu__links" aria-label="Mobile navigation">
              {links.map(({ label, href, note }, index) => (
                <motion.a
                  key={href}
                  href={href}
                  initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: reduceMotion ? 0 : index * 0.035 }}
                  aria-current={activeSection === href.slice(1) ? "page" : undefined}
                  className={activeSection === href.slice(1) ? "is-active" : ""}
                  onClick={(event) => {
                    event.preventDefault();
                    onNavigate(href);
                  }}
                >
                  <span>
                    <strong>{label}</strong>
                    <small>{note}</small>
                  </span>
                  <ArrowRight size={17} />
                </motion.a>
              ))}
            </nav>

            <div className="fm-mobile-menu__actions">
              <p>Get the FoodMitra app</p>
              {apps.map((app) => (
                <button key={app.href} type="button" onClick={() => onDownload(app)}>
                  <ArrowDownToLine size={17} />
                  {app.title}
                </button>
              ))}
            </div>

            <div className="fm-mobile-menu__portals">
              <button type="button" onClick={() => onNavigate("/vendor/login")}>
                <Store size={16} /> Vendor portal
              </button>
              <button type="button" onClick={() => onNavigate("/admin/login")}>
                <ShieldCheck size={16} /> Admin portal
              </button>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

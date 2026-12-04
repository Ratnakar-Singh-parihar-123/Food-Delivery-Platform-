import { useEffect, useRef, useState } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  Bike,
  ChevronDown,
  CircleHelp,
  Menu,
  ShieldCheck,
  Smartphone,
  Store,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import MobileMenu from "./MobileMenu";
import brandLogo from "../../assets/logo/MainBrandLogo.png";

const navigation = [
  { label: "Home", href: "#home" },
  { label: "Discover", href: "#explore" },
  { label: "How it works", href: "#how-it-works" },
  { label: "Riders", href: "#riders" },
];

const services = [
  { label: "Food categories", detail: "Find something you love", href: "#explore", icon: UtensilsCrossed },
  { label: "Local restaurants", detail: "Browse nearby places", href: "#restaurants", icon: Store },
  { label: "FoodMitra app", detail: "Explore app features", href: "#app-experience", icon: Smartphone },
  { label: "Delivery partners", detail: "Ride with FoodMitra", href: "#riders", icon: Bike },
  { label: "Help & FAQs", detail: "Find answers", href: "#faq", icon: CircleHelp },
];

const apps = [
  { title: "FoodMitra customer app", href: "/foodmitra-customer.apk", icon: Smartphone },
  { title: "FoodMitra delivery app", href: "/foodmitra-delivery.apk", icon: Bike },
];

const spring = { type: "spring", stiffness: 360, damping: 34 };

function downloadApp(app) {
  const link = document.createElement("a");
  link.href = app.href;
  link.download = app.href.split("/").pop();
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState("home");
  const [servicesOpen, setServicesOpen] = useState(false);
  const [downloadsOpen, setDownloadsOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef(null);
  const downloadsRef = useRef(null);
  const servicesRef = useRef(null);
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const updateScroll = () => setScrolled(window.scrollY > 24);
    updateScroll();
    window.addEventListener("scroll", updateScroll, { passive: true });

    const sections = navigation
      .map(({ href }) => document.querySelector(href))
      .filter(Boolean);
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) setActiveSection(visible.target.id);
      },
      { rootMargin: "-25% 0px -65% 0px", threshold: [0, 0.1, 0.25, 0.5] },
    );
    sections.forEach((section) => observer.observe(section));

    return () => {
      window.removeEventListener("scroll", updateScroll);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  useEffect(() => {
    const closeOutside = (event) => {
      if (!accountRef.current?.contains(event.target)) setAccountOpen(false);
      if (!downloadsRef.current?.contains(event.target)) setDownloadsOpen(false);
      if (!servicesRef.current?.contains(event.target)) setServicesOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setAccountOpen(false);
        setDownloadsOpen(false);
        setServicesOpen(false);
      }
    };
    document.addEventListener("mousedown", closeOutside);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOutside);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileOpen]);

  const goTo = (href) => {
    setMobileOpen(false);
    setServicesOpen(false);
    if (href.startsWith("/")) {
      navigate(href);
      return;
    }
    document.querySelector(href)?.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "start",
    });
  };

  const headerTop = scrolled ? 0 : "var(--fm-announcement-height, 36px)";

  return (
    <>
      <motion.header
        initial={reduceMotion ? false : { y: -18, opacity: 0 }}
        animate={{ y: 0, opacity: 1, top: headerTop }}
        transition={spring}
        className={`fm-navbar fixed inset-x-0 z-[60] ${
          scrolled ? "fm-navbar--scrolled" : "fm-navbar--overlay"
        }`}
      >
        <div className="fm-navbar__inner">
          <a
            href="#home"
            className="fm-navbar__brand"
            aria-label="FoodMitra home"
            onClick={(event) => {
              event.preventDefault();
              goTo("#home");
            }}
          >
            <img src={brandLogo} alt="FoodMitra" />
          </a>

          <nav className="fm-navbar__links" aria-label="Main navigation">
            {navigation.map(({ label, href }) => (
              <a
                key={href}
                href={href}
                aria-current={activeSection === href.slice(1) ? "location" : undefined}
                className={`fm-navbar__link ${
                  activeSection === href.slice(1) ? "is-active" : ""
                }`}
                onClick={(event) => {
                  event.preventDefault();
                  goTo(href);
                }}
              >
                {label}
              </a>
            ))}

            <div
              ref={servicesRef}
              className="fm-navbar__services"
              onMouseEnter={() => setServicesOpen(true)}
              onMouseLeave={() => setServicesOpen(false)}
            >
              <button
                type="button"
                className={`fm-navbar__link fm-navbar__services-trigger ${
                  servicesOpen ? "is-active" : ""
                }`}
                aria-expanded={servicesOpen}
                onClick={() => setServicesOpen((open) => !open)}
              >
                Explore services <ChevronDown size={15} />
              </button>
              <AnimatePresence>
                {servicesOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 5 }}
                    transition={{ duration: reduceMotion ? 0 : 0.18 }}
                    className="fm-navbar__popover"
                  >
                    {services.map(({ label, detail, href, icon: Icon }) => (
                      <a
                        key={href}
                        href={href}
                        className="fm-navbar__service"
                        onClick={(event) => {
                          event.preventDefault();
                          goTo(href);
                        }}
                      >
                        <span className="fm-navbar__service-icon">
                          <Icon size={17} />
                        </span>
                        <span>
                          <strong>{label}</strong>
                          <small>{detail}</small>
                        </span>
                        <ArrowRight size={15} />
                      </a>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </nav>

          <div className="fm-navbar__actions">
            <div ref={accountRef} className="fm-navbar__account-wrap">
              <button
                type="button"
                className="fm-navbar__partner"
                aria-expanded={accountOpen}
                onClick={() => setAccountOpen((open) => !open)}
              >
                <Store size={16} />
                <span>Partner login</span>
                <ChevronDown size={14} />
              </button>
              <AnimatePresence>
                {accountOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 7 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 5 }}
                    className="fm-navbar__account-menu"
                  >
                    <button type="button" onClick={() => goTo("/vendor/login")}>
                      <Store size={16} /> Vendor portal
                    </button>
                    <button type="button" onClick={() => goTo("/admin/login")}>
                      <ShieldCheck size={16} /> Admin portal
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div ref={downloadsRef} className="fm-navbar__download-wrap">
              <button
                type="button"
                className="fm-navbar__download"
                aria-expanded={downloadsOpen}
                onClick={() => setDownloadsOpen((open) => !open)}
              >
                <ArrowDownToLine size={17} />
                <span>Get the app</span>
                <ChevronDown size={14} />
              </button>
              <AnimatePresence>
                {downloadsOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 7 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 5 }}
                    className="fm-navbar__download-menu"
                  >
                    {apps.map((app) => {
                      const Icon = app.icon;
                      return (
                        <button
                          key={app.href}
                          type="button"
                          onClick={() => {
                            downloadApp(app);
                            setDownloadsOpen(false);
                          }}
                        >
                          <Icon size={18} />
                          <span>{app.title}</span>
                          <ArrowRight size={15} />
                        </button>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <button
              type="button"
              className="fm-navbar__menu-button"
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileOpen}
              aria-controls="fm-mobile-menu"
              onClick={() => setMobileOpen((open) => !open)}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={mobileOpen ? "close" : "open"}
                  initial={reduceMotion ? false : { opacity: 0, rotate: -35, scale: 0.8 }}
                  animate={{ opacity: 1, rotate: 0, scale: 1 }}
                  exit={reduceMotion ? undefined : { opacity: 0, rotate: 35, scale: 0.8 }}
                  transition={{ duration: 0.14 }}
                >
                  {mobileOpen ? <X size={21} /> : <Menu size={21} />}
                </motion.span>
              </AnimatePresence>
            </button>
          </div>
        </div>
      </motion.header>

      <MobileMenu
        open={mobileOpen}
        activeSection={activeSection}
        onNavigate={goTo}
        onClose={() => setMobileOpen(false)}
        onDownload={(app) => {
          downloadApp(app);
          setMobileOpen(false);
        }}
        apps={apps}
      />
    </>
  );
}

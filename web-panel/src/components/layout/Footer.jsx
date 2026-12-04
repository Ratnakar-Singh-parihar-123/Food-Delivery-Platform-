import { ArrowDownToLine, ArrowRight, ArrowUpRight, MapPin } from "lucide-react";
import { useNavigate } from "react-router-dom";
import brandLogo from "../../assets/logo/MainBrandLogo.png";

const linkGroups = [
  {
    title: "Discover",
    links: [
      { label: "Food categories", href: "#explore" },
      { label: "Restaurants", href: "#restaurants" },
      { label: "Offers", href: "#offers" },
      { label: "How it works", href: "#how-it-works" },
    ],
  },
  {
    title: "With FoodMitra",
    links: [
      { label: "Mobile app", href: "#app-experience" },
      { label: "Delivery partners", href: "#riders" },
      { label: "Frequently asked questions", href: "#faq" },
      { label: "Service areas", href: "#service-areas" },
    ],
  },
  {
    title: "Partner portals",
    links: [
      { label: "Register your business", href: "/vendor/register" },
      { label: "Vendor login", href: "/vendor/login" },
      { label: "Admin login", href: "/admin/login" },
    ],
  },
];

export default function Footer() {
  const navigateTo = useNavigate();

  const navigate = (href) => {
    if (href.startsWith("#")) {
      document.querySelector(href)?.scrollIntoView({ behavior: "smooth" });
    } else {
      navigateTo(href);
    }
  };

  return (
    <footer className="fm-footer">
      <div className="fm-footer__inner">
        <div className="fm-footer__lead">
          <div className="fm-footer__brand">
            <a href="#home" aria-label="FoodMitra home" onClick={(event) => {
              event.preventDefault();
              navigate("#home");
            }}>
              <img src={brandLogo} alt="FoodMitra" />
            </a>
            <p>
              Local food, made closer. Discover neighbourhood restaurants and
              enjoy an easier way to order with FoodMitra.
            </p>
          </div>
          <a className="fm-footer__download" href="#download-app" onClick={(event) => {
            event.preventDefault();
            navigate("#download-app");
          }}>
            <span><ArrowDownToLine size={17} /></span>
            <span>
              <small>Get started</small>
              <strong>Meet the FoodMitra app</strong>
            </span>
            <ArrowRight size={17} />
          </a>
        </div>

        <div className="fm-footer__links">
          {linkGroups.map((group) => (
            <div key={group.title}>
              <h2>{group.title}</h2>
              <ul>
                {group.links.map(({ label, href }) => (
                  <li key={label}>
                    <a href={href} onClick={(event) => {
                      event.preventDefault();
                      navigate(href);
                    }}>
                      {label}
                      {href.startsWith("/") && <ArrowUpRight size={13} />}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="fm-footer__bottom">
          <p>© {new Date().getFullYear()} FoodMitra. All rights reserved.</p>
          <a href="#home" onClick={(event) => {
            event.preventDefault();
            navigate("#home");
          }}>
            <MapPin size={14} /> Made for local food lovers
          </a>
        </div>
      </div>
    </footer>
  );
}

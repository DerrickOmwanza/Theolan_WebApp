import { Link } from "react-router-dom";
import useDocumentTitle from "../hooks/useDocumentTitle.js";

// The hero photo, in three widths (audit #135). It used to be one 2.3 MB PNG — 15x
// the size of everything else on the page — shown at ~600px wide on a desktop and
// full-width on a phone. The browser picks the smallest file that is sharp at the
// size and screen density it needs. The SAME srcset/sizes go on both <img>s below (one
// is hidden by CSS at any given width) so a visitor downloads one file, not two, and
// on index.html's <link rel="preload"> — keep all three identical.
const HERO_SRCSET =
  "/media/hero/hero-640.7586d153.webp 640w, /media/hero/hero-1024.485662a2.webp 1024w, /media/hero/hero-1536.9b26fec6.webp 1536w";
const HERO_SIZES = "(min-width: 1024px) 600px, 100vw";
const HERO_FALLBACK = "/media/hero/hero-1024.485662a2.webp";

export default function HomePage() {
  useDocumentTitle(
    "Aluminium & Interior Solutions in Nairobi",
    "Aluminium windows, doors, curtain walls and partitions, plus glazing, gypsum ceilings, cabinets, railings and floor tiling in Nairobi. Free site visits, instant online quotes, and order tracking.",
  );

  const products = [
    {
      title: "Windows",
      desc: "Fixed, sliding, casement, and top-hung aluminium windows",
      cat: "windows",
      image: "/media/home_cards/window-sliding-2panel-black.4e55b422.webp",
    },
    {
      title: "Doors",
      desc: "Sliding, French, and hinged aluminium doors",
      cat: "doors",
      image: "/media/home_cards/door-sliding-3panel.8a62e2cd.webp",
    },
    {
      title: "Curtain Walls",
      desc: "Structural glazing and stick curtain wall systems",
      cat: "curtain_walls",
      image: "/media/home_cards/curtain-wall-structural.1274bdc1.webp",
    },
    {
      title: "Balustrades",
      desc: "Frameless glass and post-system balustrades",
      cat: "balustrades",
      image: "/media/home_cards/balustrade-glass-balcony.2ba19150.webp",
    },
    {
      title: "Partitions",
      desc: "Single and double-glazed office partitions",
      cat: "partitions",
      image: "/media/home_cards/partition-office-black-frame.c1d927b0.webp",
    },
    {
      title: "Aluminium Fabrications",
      desc: "Custom aluminium fabrication and structural works",
      cat: "aluminium_fabrications",
      // A booking service type, NOT a product category (see data/taxonomy.js) —
      // /products?category=aluminium_fabrications is rejected by the API and
      // showed "Failed to load products". Custom work starts with a site visit.
      to: "/booking?service=aluminium_fabrications",
      image: "/media/home_cards/aluminium-fabrications-workshop.98844102.webp",
    },
    {
      title: "Stainless Steel Railings",
      desc: "Premium stainless steel railings and balusters",
      cat: "stainless_steel_railings",
      image: "/media/home_cards/railings-stainless-steel.614e1018.webp",
    },
    {
      title: "Frameless Glass & Sunroofs",
      desc: "Modern frameless glass systems and sunroofs",
      cat: "frameless_glass",
      image: "/media/home_cards/glass-sunroof-pergola.f8f26a50.webp",
    },
    {
      title: "Gypsum Walls & Ceilings",
      desc: "Professional gypsum wall and ceiling installations",
      cat: "gypsum_ceilings",
      image: "/media/home_cards/gypsum-ceiling-led.67564973.webp",
    },
    {
      title: "Kitchen & Wardrobe Cabinets",
      desc: "Custom kitchen cabinets and wardrobe solutions",
      cat: "kitchen_cabinets",
      image: "/media/home_cards/cabinetry-kitchen-wardrobe.dc4a98f7.webp",
    },
    {
      title: "Floor Tiling",
      desc: "Professional floor tiling and installation services",
      cat: "floor_tiling",
      image: "/media/home_cards/floor-tiling-porcelain.7ba74090.webp",
    },
  ];

  return (
    <div>
      {/* Hero Section - Split layout with curved image on right */}
      <section className="relative min-h-[70vh] flex items-center bg-charcoal-900 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 w-full">
          {/* Desktop: Split layout with curved image */}
          <div className="hidden lg:grid grid-cols-2 gap-12 items-center">
            {/* Left Column - CTA Content */}
            <div className="text-left animate-slide-in-left">
              <p
                className="text-gold-400 text-sm font-medium uppercase tracking-widest mb-4 animate-fade-in"
                style={{ animationDelay: "0.1s" }}
              >
                Nairobi&apos;s Aluminium &amp; Interior Specialists
              </p>
              <h1
                className="text-4xl md:text-5xl lg:text-6xl font-heading font-bold text-warmwhite leading-tight mb-6 animate-fade-in"
                style={{ animationDelay: "0.2s" }}
              >
                Precision Crafted <br />
                <span className="text-cobalt-400">Aluminium and Interior</span>{" "}
                Solutions
              </h1>
              <p
                className="text-lg text-silver-300 leading-relaxed mb-8 max-w-lg animate-fade-in"
                style={{ animationDelay: "0.3s" }}
              >
                Custom windows, doors, curtain walls and partitions — plus
                glazing, gypsum ceilings, cabinets, railings and floor tiling.
                From design to installation, built to last.
              </p>
              <div
                className="flex flex-wrap gap-4 animate-fade-in"
                style={{ animationDelay: "0.4s" }}
              >
                <Link to="/booking" className="btn-primary">
                  Book a Site Visit
                </Link>
                <Link to="/quote" className="btn-secondary">
                  Get Instant Quote
                </Link>
              </div>
            </div>

            {/* Right Column - Curved Image */}
            <div
              className="relative h-[500px] animate-slide-in-right"
              style={{ animationDelay: "0.3s" }}
            >
              <img
                src={HERO_FALLBACK}
                srcSet={HERO_SRCSET}
                sizes={HERO_SIZES}
                alt="Modern home with expansive aluminium glazing and curtain walls, evening exterior view"
                className="absolute inset-0 w-full h-full hero-image-curved"
                decoding="async"
                // lowercase: React 18.2 does not know the camelCase prop
                fetchpriority="high"
              />
            </div>
          </div>

          {/* Mobile: Stacked layout with image below text */}
          <div className="lg:hidden">
            {/* CTA Content */}
            <div className="text-left mb-8 animate-fade-in">
              <p className="text-gold-400 text-sm font-medium uppercase tracking-widest mb-4">
                Nairobi&apos;s Aluminium &amp; Interior Specialists
              </p>
              <h1 className="text-4xl md:text-5xl lg:text-6xl font-heading font-bold text-warmwhite leading-tight mb-6">
                Precision Crafted <br />
                <span className="text-cobalt-400">Aluminium and Interior</span>{" "}
                Solutions
              </h1>
              <p className="text-lg text-silver-300 leading-relaxed mb-8 max-w-lg">
                Custom windows, doors, curtain walls and partitions — plus
                glazing, gypsum ceilings, cabinets, railings and floor tiling.
                From design to installation, built to last.
              </p>
              <div className="flex flex-wrap gap-4">
                <Link to="/booking" className="btn-primary">
                  Book a Site Visit
                </Link>
                <Link to="/quote" className="btn-secondary">
                  Get Instant Quote
                </Link>
              </div>
            </div>

            {/* Image */}
            <div
              className="relative h-[300px] animate-fade-in"
              style={{ animationDelay: "0.2s" }}
            >
              <img
                src={HERO_FALLBACK}
                srcSet={HERO_SRCSET}
                sizes={HERO_SIZES}
                alt="Modern home with expansive aluminium glazing and curtain walls, evening exterior view"
                className="w-full h-full object-cover rounded-lg"
                decoding="async"
                fetchpriority="high"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Products Carousel Section */}
      <section className="py-20 bg-charcoal-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-heading font-bold text-warmwhite text-center mb-12">
            Our Products
          </h2>

          {/* Continuous Carousel - Cards slide from right to left */}
          <div className="relative h-[320px] sm:h-[380px] overflow-hidden rounded-xl">
            <div className="relative h-full flex items-center">
              {/* Left blur fade for smooth entry */}
              <div className="absolute left-0 top-0 bottom-0 w-12 z-10 bg-gradient-to-r from-charcoal-900 to-transparent pointer-events-none" />

              {/* Carousel wrapper */}
              <div className="carousel-container flex items-center h-full py-4">
                {/* Duplicate products for infinite loop */}
                {[...products, ...products].map((product, index) => (
                  <Link
                    key={`${product.cat}-${index}`}
                    to={product.to ?? `/products?category=${product.cat}`}
                    className="product-card flex-shrink-0 w-72 sm:w-80 lg:w-96 h-full mx-3 group"
                  >
                    <div className="relative h-full overflow-hidden rounded-xl bg-charcoal-700">
                      <img
                        src={product.image}
                        alt={product.title}
                        className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                        // Not lazy: this strip scrolls itself, and lazy-loading made
                        // every card start downloading only when it reached the
                        // screen — blank cards on a phone connection (audit #124).
                        // The files are now ~50KB each, so loading them all up
                        // front is cheap. decoding=async keeps the decode off the
                        // main thread.
                        decoding="async"
                        // Below the fold: the hero should download first on a slow
                        // first visit. Still not lazy (audit #124) — just lower priority.
                        fetchpriority="low"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-charcoal-900/95 via-charcoal-800/60 to-transparent" />
                      <div className="absolute bottom-0 left-0 right-0 p-6 text-warmwhite">
                        <h3 className="text-2xl sm:text-3xl font-heading font-bold mb-2 group-hover:text-cobalt-300 transition-colors">
                          {product.title}
                        </h3>
                        <p className="text-sm sm:text-base text-silver-300">
                          {product.desc}
                        </p>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>

              {/* Right blur fade */}
              <div className="absolute right-0 top-0 bottom-0 w-12 z-10 bg-gradient-to-l from-charcoal-900 to-transparent pointer-events-none" />
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20">
        <div className="max-w-3xl mx-auto px-4 text-center">
          <h2 className="text-3xl font-heading font-bold text-warmwhite mb-4">
            Ready to Start Your Project?
          </h2>
          <p className="text-silver-300 mb-8">
            Book a free site visit and get a detailed quotation within 48 hours.
          </p>
          <div className="flex justify-center gap-4">
            <Link to="/booking" className="btn-primary">
              Book Now
            </Link>
            <Link to="/gallery" className="btn-ghost">
              View Our Work
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

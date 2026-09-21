/**
 * Optimised copies of the bundled catalogue photos (audit #125).
 *
 * The products table stores the ORIGINAL paths (/media/product_page/x.png,
 * 0.4-0.9 MB each). Those files are kept — the database, the admin form and any
 * old link still refer to them — but the storefront displays these 800px WebP
 * copies instead (~50 KB each, 92% smaller in total). Generated once from the
 * originals; the hash in each filename lets vercel.json cache them for a year.
 * If you add a new bundled photo, add it here too (see utils/catalogueImage.js).
 */
const CATALOGUE_IMAGES = {
  "/media/product_page/aluminium-fabrications-facade.webp": "/media/catalogue/aluminium-fabrications-facade.7d60bebf.webp",
  "/media/product_page/balustrade-frameless-silver.png": "/media/catalogue/balustrade-frameless-silver.f5800f3b.webp",
  "/media/product_page/balustrade-frameless.png": "/media/catalogue/balustrade-frameless.010210f3.webp",
  "/media/product_page/balustrade-horizontal-bars.png": "/media/catalogue/balustrade-horizontal-bars.4021dc1f.webp",
  "/media/product_page/balustrade-juliet-bronze.png": "/media/catalogue/balustrade-juliet-bronze.4f24a368.webp",
  "/media/product_page/balustrade-juliet.png": "/media/catalogue/balustrade-juliet.6656a7be.webp",
  "/media/product_page/balustrade-post-system-black.png": "/media/catalogue/balustrade-post-system-black.241898ef.webp",
  "/media/product_page/balustrade-post-system.png": "/media/catalogue/balustrade-post-system.0f1247ba.webp",
  "/media/product_page/balustrade-railing-horizontal-champagne.png": "/media/catalogue/balustrade-railing-horizontal-champagne.fe341d4d.webp",
  "/media/product_page/cabinetry-kitchen-wardrobe.png": "/media/catalogue/cabinetry-kitchen-wardrobe.f73d367b.webp",
  "/media/product_page/curtain-wall-spider-silver.png": "/media/catalogue/curtain-wall-spider-silver.3b9b5c66.webp",
  "/media/product_page/curtain-wall-spider.png": "/media/catalogue/curtain-wall-spider.f5e7be39.webp",
  "/media/product_page/curtain-wall-stick-black.png": "/media/catalogue/curtain-wall-stick-black.fcaca9dc.webp",
  "/media/product_page/curtain-wall-stick.png": "/media/catalogue/curtain-wall-stick.5236b0d5.webp",
  "/media/product_page/curtain-wall-structural-silver.png": "/media/catalogue/curtain-wall-structural-silver.a3e1878d.webp",
  "/media/product_page/curtain-wall-structural.png": "/media/catalogue/curtain-wall-structural.dfb085d3.webp",
  "/media/product_page/door-french-double-black.png": "/media/catalogue/door-french-double-black.69770d02.webp",
  "/media/product_page/door-french-double.png": "/media/catalogue/door-french-double.34523ae5.webp",
  "/media/product_page/door-hinged-single-bronze.png": "/media/catalogue/door-hinged-single-bronze.7f4bca93.webp",
  "/media/product_page/door-hinged-single.png": "/media/catalogue/door-hinged-single.0f8bdbee.webp",
  "/media/product_page/door-sliding-2panel-black.png": "/media/catalogue/door-sliding-2panel-black.351332d9.webp",
  "/media/product_page/door-sliding-2panel.png": "/media/catalogue/door-sliding-2panel.27fed988.webp",
  "/media/product_page/door-sliding-3panel-silver.png": "/media/catalogue/door-sliding-3panel-silver.b83c57f9.webp",
  "/media/product_page/door-sliding-3panel.png": "/media/catalogue/door-sliding-3panel.b9b63ed1.webp",
  "/media/product_page/floor-tiling-porcelain.png": "/media/catalogue/floor-tiling-porcelain.ff549cc1.webp",
  "/media/product_page/glass-sunroof-pergola.png": "/media/catalogue/glass-sunroof-pergola.4376617d.webp",
  "/media/product_page/gypsum-ceiling-led.png": "/media/catalogue/gypsum-ceiling-led.e416d0fd.webp",
  "/media/product_page/gypsum-wall-partition.png": "/media/catalogue/gypsum-wall-partition.1ec9bd7c.webp",
  "/media/product_page/partition-glass-frameless-mill.png": "/media/catalogue/partition-glass-frameless-mill.2e2d0716.webp",
  "/media/product_page/partition-glass-frameless.png": "/media/catalogue/partition-glass-frameless.9967d3b5.webp",
  "/media/product_page/partition-office-double-glazed-black.png": "/media/catalogue/partition-office-double-glazed-black.1e768121.webp",
  "/media/product_page/partition-office-single-glazed-silver.png": "/media/catalogue/partition-office-single-glazed-silver.86d46bc9.webp",
  "/media/product_page/railings-stainless-steel.png": "/media/catalogue/railings-stainless-steel.8d8ad3c2.webp",
  "/media/product_page/window-casement-side-hung-champagne.png": "/media/catalogue/window-casement-side-hung-champagne.b90506a8.webp",
  "/media/product_page/window-fixed-single-pane-silver.png": "/media/catalogue/window-fixed-single-pane-silver.702acbfb.webp",
  "/media/product_page/window-sliding-2panel-black.png": "/media/catalogue/window-sliding-2panel-black.60b06a61.webp",
  "/media/product_page/window-top-hung-mill.png": "/media/catalogue/window-top-hung-mill.415be237.webp",
};

export default CATALOGUE_IMAGES;

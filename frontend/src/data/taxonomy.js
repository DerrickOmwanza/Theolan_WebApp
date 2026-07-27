/**
 * Shared taxonomy — product/gallery categories, finishes, and booking services.
 *
 * WHY THIS FILE EXISTS:
 * These lists used to be copy-pasted into four separate pages, and every copy
 * had drifted:
 *   - Admin Gallery and public Gallery offered "aluminium_fabrications", which
 *     is a BOOKING service type, not a category. Selecting it failed at the API.
 *   - Both gallery pages offered only 5 of the 10 finishes.
 *   - The public Products filter was missing "mill" entirely, so mill-finish
 *     products could not be filtered.
 *
 * Every dropdown must import from here. These values are mirrored by:
 *   - backend/src/controllers/productController.js  (CATEGORIES, FINISHES)
 *   - backend/src/controllers/bookingController.js  (SERVICE_TYPES)
 *   - backend/migrations/*_sync_enum_check_constraints.js and later migrations
 * If a value changes here, it must change in all three, plus a migration.
 */

// ============================================================
// Product & Gallery Categories
// ============================================================

export const CATEGORIES = [
  { value: "windows", label: "Windows" },
  { value: "doors", label: "Doors" },
  { value: "curtain_walls", label: "Curtain Walls" },
  { value: "partitions", label: "Partitions" },
  { value: "balustrades", label: "Balustrades" },
  { value: "shower_cubicles", label: "Shower Cubicles" },
  { value: "stainless_steel_railings", label: "Stainless Steel Railings & Balusters" },
  { value: "frameless_glass", label: "Frameless Glass & Sunroofs" },
  { value: "gypsum_ceilings", label: "Gypsum Walls & Ceilings" },
  { value: "kitchen_cabinets", label: "Kitchen & Wardrobe Cabinets" },
  { value: "floor_tiling", label: "Floor Tiling" },
];

// ============================================================
// Finishes
// ============================================================

export const FINISHES = [
  { value: "mill", label: "Mill" },
  { value: "silver", label: "Silver" },
  { value: "black", label: "Black" },
  { value: "champagne", label: "Champagne" },
  { value: "bronze", label: "Bronze" },
  { value: "clear", label: "Clear" },
  { value: "brushed", label: "Brushed" },
  { value: "white", label: "White" },
  { value: "wood_effect", label: "Wood Effect" },
  { value: "natural", label: "Natural" },
];

// ============================================================
// Booking Service Types
// ============================================================

/**
 * NOTE: bookings use "curtain_wall" (singular) while categories use
 * "curtain_walls" (plural). That inconsistency predates this file and is
 * preserved deliberately — changing it would invalidate existing rows.
 *
 * "aluminium_fabrications" and "glazing" are service types only; they are NOT
 * product/gallery categories.
 */
export const SERVICE_TYPES = [
  { value: "windows", label: "Windows", icon: "🪟" },
  { value: "doors", label: "Doors", icon: "🚪" },
  { value: "curtain_wall", label: "Curtain Walls", icon: "🏢" },
  { value: "partitions", label: "Partitions", icon: "🔲" },
  { value: "balustrades", label: "Balustrades", icon: "🏗️" },
  { value: "glazing", label: "Glazing", icon: "✨" },
  { value: "shower_cubicles", label: "Shower Cubicles", icon: "🚿" },
  { value: "aluminium_fabrications", label: "Aluminium Fabrications", icon: "🔧" },
  { value: "stainless_steel_railings", label: "Stainless Steel Railings", icon: "🛡️" },
  { value: "frameless_glass", label: "Frameless Glass & Sunroofs", icon: "🌅" },
  { value: "gypsum_ceilings", label: "Gypsum Walls & Ceilings", icon: "🏛️" },
  { value: "kitchen_cabinets", label: "Kitchen & Wardrobe Cabinets", icon: "🍳" },
  { value: "floor_tiling", label: "Floor Tiling", icon: "⬜" },
];

// ============================================================
// Filter variants (with an "All" option prepended)
// ============================================================

export const CATEGORY_FILTER_OPTIONS = [
  { value: "", label: "All Categories" },
  ...CATEGORIES,
];

export const FINISH_FILTER_OPTIONS = [
  { value: "", label: "All Finishes" },
  ...FINISHES,
];

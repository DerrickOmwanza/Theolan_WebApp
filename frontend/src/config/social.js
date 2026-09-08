/**
 * The company's social media profiles.
 *
 * Add a real URL here as the client confirms each account. An entry with an
 * empty `url` is simply not rendered — no dead links, no placeholder icons, so
 * it is safe to list a platform before its URL is known.
 *
 * Keep the JSON-LD `sameAs` array in `frontend/index.html` in step with the
 * live URLs here, so search engines connect the business to the same profiles.
 *
 * A URL is only accepted if it starts with `https://` — a stray value, a
 * placeholder, or the literal string "undefined" is treated as unset.
 */
export const SOCIAL_LINKS = [
  { key: "facebook", label: "Facebook", url: "https://www.facebook.com/Theolanalumintltd" },
  { key: "instagram", label: "Instagram", url: "" },
  { key: "x", label: "X (Twitter)", url: "" },
  { key: "tiktok", label: "TikTok", url: "" },
  { key: "youtube", label: "YouTube", url: "" },
  { key: "linkedin", label: "LinkedIn", url: "" },
];

const clean = (value) => {
  const trimmed = (value ?? "").trim();
  if (!trimmed || trimmed.toLowerCase() === "undefined") return "";
  return trimmed;
};

/** Only the platforms that have a valid https URL configured. */
export const activeSocialLinks = SOCIAL_LINKS.map((s) => ({
  ...s,
  url: clean(s.url),
})).filter((s) => /^https:\/\//i.test(s.url));

export default activeSocialLinks;

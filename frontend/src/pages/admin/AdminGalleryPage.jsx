import { useState, useEffect } from "react";
import {
  useQuery,
  useMutation,
  useQueryClient,
  keepPreviousData,
} from "@tanstack/react-query";
import { productApi } from "../../services/api.js";
import { useAuth } from "../../contexts/AuthContext.jsx";
import LoadingSpinner from "../../components/LoadingSpinner.jsx";
import toast from "react-hot-toast";

// Categories and finishes come from the shared taxonomy — this page previously
// offered "aluminium_fabrications" (a booking service type, not a category),
// which failed at the API, and only 5 of the 10 finishes.
import { CATEGORIES, FINISHES } from "../../data/taxonomy.js";
import {
  isGalleryVideo,
  getGalleryVideoSrc,
  getGalleryVideoPoster,
  getGalleryImageSrc,
} from "../../utils/galleryMedia.js";

// Matches the public Gallery and Admin Products pages
const ITEMS_PER_PAGE = 12;

export default function AdminGalleryPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [activeCategory, setActiveCategory] = useState("all");
  const [page, setPage] = useState(1);
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");

  // Form state
  const [formData, setFormData] = useState({
    image_url: "",
    category: "windows",
    finish: "",
    project_name: "",
    location: "",
    description: "",
    published: true,
    featured: false,
  });

  // Page must be part of the key, or React Query serves cached page-1 data
  // for every page — the exact bug found on Admin Products (#26).
  //
  // 🔴 `adminGetGallery` (not `getGallery`) — the public endpoint carries a
  // 60s browser Cache-Control and filters to published-only, so this page
  // used to (a) show an admin's own edits up to a minute late and (b) never
  // show a draft in the admin's own list at all. Audit #103.
  const { data, isLoading } = useQuery({
    queryKey: ["admin-gallery", activeCategory, page],
    queryFn: () =>
      productApi.adminGetGallery({
        limit: ITEMS_PER_PAGE,
        offset: (page - 1) * ITEMS_PER_PAGE,
        ...(activeCategory !== "all" ? { category: activeCategory } : {}),
      }),
    enabled: !!user && user.role === "admin",
    // v5 API. `keepPreviousData: true` was REMOVED in v5 and is silently
    // ignored — which made `data` undefined between pages and caused the
    // clamp effect below to bounce every page change back to page 1.
    placeholderData: keepPreviousData,
  });

  // Switching category resets to page 1 — otherwise filtering while on page 4
  // lands on an empty page.
  useEffect(() => {
    setPage(1);
  }, [activeCategory]);

  // Deleting the last item on the last page would otherwise strand the admin on
  // an empty page with no way back except the browser.
  //
  // GUARD: only clamp once a real total has arrived. Without this check, an
  // in-flight fetch (data undefined) reads total as 0, computes 1 page, and
  // "corrects" the user back to page 1 on every single page change.
  useEffect(() => {
    const total = data?.data?.pagination?.total;
    if (total === undefined || total === null) return;

    const pages = Math.max(1, Math.ceil(total / ITEMS_PER_PAGE));
    if (page > pages) {
      setPage(pages);
    }
  }, [data, page]);

  // Upload mutation
  const uploadMutation = useMutation({
    mutationFn: (payload) => productApi.uploadGallery(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-gallery"] });
      toast.success("Media uploaded successfully");
      setShowUploadForm(false);
      resetForm();
    },
    onError: (err) => {
      toast.error(err.response?.data?.message || "Failed to upload image");
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: (id) => productApi.deleteGallery(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-gallery"] });
      toast.success("Media deleted successfully");
    },
    onError: () => {
      toast.error("Failed to delete image");
    },
  });

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => productApi.updateGallery(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-gallery"] });
      toast.success("Media updated successfully");
      setEditingId(null);
    },
    onError: (err) => {
      toast.error(err.response?.data?.message || "Failed to update image");
    },
  });

  const resetForm = () => {
    setFormData({
      image_url: "",
      category: "windows",
      finish: "",
      project_name: "",
      location: "",
      description: "",
      published: true,
      featured: false,
    });
    setSelectedFile(null);
    setPreviewUrl("");
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      // Validate file size (50MB max)
      if (file.size > 50 * 1024 * 1024) {
        toast.error("File size must be less than 50MB");
        return;
      }

      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!selectedFile && !formData.image_url?.trim()) {
      toast.error("Please upload a file or provide an image URL");
      return;
    }

    if (selectedFile) {
      // File upload via FormData
      const uploadData = new FormData();
      uploadData.append("image", selectedFile);
      uploadData.append("category", formData.category);
      if (formData.finish) uploadData.append("finish", formData.finish);
      if (formData.project_name)
        uploadData.append("project_name", formData.project_name);
      if (formData.location) uploadData.append("location", formData.location);
      if (formData.description)
        uploadData.append("description", formData.description);
      uploadData.append("published", formData.published);
      uploadData.append("featured", formData.featured);

      uploadMutation.mutate(uploadData);
    } else {
      // URL upload via JSON
      uploadMutation.mutate(formData);
    }
  };

  const handleDelete = (id) => {
    if (confirm("Are you sure you want to delete this image?")) {
      deleteMutation.mutate(id);
    }
  };

  const handleTogglePublish = (item) => {
    updateMutation.mutate({
      id: item.id,
      data: { published: !item.published },
    });
  };

  const handleToggleFeatured = (item) => {
    updateMutation.mutate({
      id: item.id,
      data: { featured: !item.featured },
    });
  };

  const handleEdit = (item) => {
    setEditingId(item.id);
    setFormData({
      image_url: item.image_url || "",
      category: item.category || "windows",
      finish: item.finish || "",
      project_name: item.project_name || "",
      location: item.location || "",
      description: item.description || "",
      published: item.published,
      featured: !!item.featured,
    });
    setPreviewUrl(item.image_url || "");
  };

  const handleUpdate = (e) => {
    e.preventDefault();
    if (!formData.image_url.trim()) {
      toast.error("Image URL is required");
      return;
    }
    updateMutation.mutate({ id: editingId, data: formData });
  };

  if (!user || user.role !== "admin") {
    return (
      <div className="card text-center py-12">
        <p className="text-silver-400">Admin access required</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  const items = data?.data?.data || [];
  // NOTE: total lives under data.pagination.total, NOT data.total — reading the
  // wrong level caused a "Page 1 of 1" bug on the public Products page (#4).
  const total = data?.data?.pagination?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / ITEMS_PER_PAGE));

  // Derived from the shared taxonomy rather than from `items`, which would only
  // ever contain the categories present on the CURRENT page once paginated.
  const categories = ["all", ...CATEGORIES.map((c) => c.value)];

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h2 className="text-3xl font-heading font-bold text-warmwhite mb-2">
            Gallery Management
          </h2>
          <p className="text-silver-400">
            Add, edit, and manage portfolio images and videos
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-silver-500">
            {total} item{total !== 1 ? "s" : ""}
            {totalPages > 1 && ` · page ${page} of ${totalPages}`}
          </span>
          <button
            onClick={() => {
              setShowUploadForm(!showUploadForm);
              resetForm();
            }}
            className="btn-primary"
          >
            {showUploadForm ? "Cancel" : "+ Add Media"}
          </button>
        </div>
      </div>

      {/* Upload Form */}
      {showUploadForm && (
        <div className="card mb-8">
          <h3 className="text-lg font-semibold text-warmwhite mb-4">
            Upload New Image or Video
          </h3>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="input-label">
                  Upload Media (recommended)
                </label>
                <input
                  type="file"
                  accept="image/*,video/*"
                  onChange={handleFileSelect}
                  className="input-field"
                />

                {previewUrl && (
                  <div className="mt-2">
                    {selectedFile?.type?.startsWith("video/") ? (
                      <video
                        src={previewUrl}
                        controls
                        className="max-h-40 w-full rounded"
                      />
                    ) : (
                      <img
                        src={getGalleryImageSrc(previewUrl, 800)}
                        alt="Preview"
                        className="max-h-40 w-full rounded object-cover"
                      />
                    )}
                  </div>
                )}

                <div className="my-2">
                  <label className="input-label">
                    Or paste Cloudinary URL (optional)
                  </label>
                  <input
                    type="url"
                    value={formData.image_url}
                    onChange={(e) =>
                      setFormData({ ...formData, image_url: e.target.value })
                    }
                    placeholder="https://res.cloudinary.com/..."
                    className="input-field"
                  />
                </div>

                <p className="text-xs text-silver-500 mt-1">
                  File types: JPG, PNG, WebP, GIF, MP4, WebM | Max size: 50MB
                </p>
              </div>
              <div>
                <label className="input-label">Category *</label>
                <select
                  value={formData.category}
                  onChange={(e) =>
                    setFormData({ ...formData, category: e.target.value })
                  }
                  className="input-field"
                  required
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="input-label">Finish</label>
                <select
                  value={formData.finish}
                  onChange={(e) =>
                    setFormData({ ...formData, finish: e.target.value })
                  }
                  className="input-field"
                >
                  <option value="">None</option>
                  {FINISHES.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="input-label">Project Name</label>
                <input
                  type="text"
                  value={formData.project_name}
                  onChange={(e) =>
                    setFormData({ ...formData, project_name: e.target.value })
                  }
                  placeholder="e.g. Commercial Office Tower"
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">Location</label>
                <input
                  type="text"
                  value={formData.location}
                  onChange={(e) =>
                    setFormData({ ...formData, location: e.target.value })
                  }
                  placeholder="e.g. Nairobi, Kenya"
                  className="input-field"
                />
              </div>
              <div className="md:col-span-2">
                <label className="input-label">Description</label>
                <textarea
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                  placeholder="Brief description of the project..."
                  className="input-field min-h-[80px]"
                  rows={3}
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="published"
                checked={formData.published}
                onChange={(e) =>
                  setFormData({ ...formData, published: e.target.checked })
                }
                className="w-4 h-4"
              />
              <label htmlFor="published" className="text-sm text-silver-400">
                Publish immediately
              </label>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="featured"
                checked={formData.featured}
                onChange={(e) =>
                  setFormData({ ...formData, featured: e.target.checked })
                }
                className="w-4 h-4"
              />
              <label htmlFor="featured" className="text-sm text-silver-400">
                Feature on the gallery page (up to 6 at a time)
              </label>
            </div>
            <button
              type="submit"
              disabled={uploadMutation.isPending}
              className="btn-primary"
            >
              {uploadMutation.isPending ? "Uploading..." : "Upload Media"}
            </button>
          </form>
        </div>
      )}

      {/* Edit Form */}
      {editingId && (
        <div className="card mb-8">
          <h3 className="text-lg font-semibold text-warmwhite mb-4">
            Edit Media
          </h3>
          <form onSubmit={handleUpdate} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="input-label">Image URL</label>
                <input
                  type="url"
                  value={formData.image_url}
                  onChange={(e) =>
                    setFormData({ ...formData, image_url: e.target.value })
                  }
                  className="input-field"
                  required
                />
              </div>
              <div>
                <label className="input-label">Category</label>
                <select
                  value={formData.category}
                  onChange={(e) =>
                    setFormData({ ...formData, category: e.target.value })
                  }
                  className="input-field"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="input-label">Finish</label>
                <select
                  value={formData.finish}
                  onChange={(e) =>
                    setFormData({ ...formData, finish: e.target.value })
                  }
                  className="input-field"
                >
                  <option value="">None</option>
                  {FINISHES.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="input-label">Project Name</label>
                <input
                  type="text"
                  value={formData.project_name}
                  onChange={(e) =>
                    setFormData({ ...formData, project_name: e.target.value })
                  }
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">Location</label>
                <input
                  type="text"
                  value={formData.location}
                  onChange={(e) =>
                    setFormData({ ...formData, location: e.target.value })
                  }
                  className="input-field"
                />
              </div>
              <div className="md:col-span-2">
                <label className="input-label">Description</label>
                <textarea
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                  className="input-field min-h-[80px]"
                  rows={3}
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="edit-published"
                checked={formData.published}
                onChange={(e) =>
                  setFormData({ ...formData, published: e.target.checked })
                }
                className="w-4 h-4"
              />
              <label
                htmlFor="edit-published"
                className="text-sm text-silver-400"
              >
                Published
              </label>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="edit-featured"
                checked={formData.featured}
                onChange={(e) =>
                  setFormData({ ...formData, featured: e.target.checked })
                }
                className="w-4 h-4"
              />
              <label
                htmlFor="edit-featured"
                className="text-sm text-silver-400"
              >
                Feature on the gallery page (up to 6 at a time)
              </label>
            </div>
            <div className="flex gap-3">
              <button
                type="submit"
                disabled={updateMutation.isPending}
                className="btn-primary"
              >
                {updateMutation.isPending ? "Saving..." : "Save Changes"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  resetForm();
                }}
                className="btn-secondary"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Category filter */}
      <div className="filter-tabs">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat)}
            className={`px-3 py-1.5 rounded-full text-sm font-medium capitalize transition-colors ${
              activeCategory === cat
                ? "bg-cobalt text-white"
                : "bg-charcoal-700 text-silver-400 hover:text-warmwhite hover:bg-charcoal-600"
            }`}
          >
            {/* /_/g, not "_" — replace() only swaps the first underscore, so
                "stainless_steel_railings" rendered as "stainless steel_railings" */}
            {cat.replace(/_/g, " ")}
          </button>
        ))}
      </div>

      {/* Gallery grid */}
      {items.length === 0 ? (
        <div className="card text-center py-12">
          <p className="text-silver-400 mb-4">No gallery media yet</p>
          <button
            onClick={() => setShowUploadForm(true)}
            className="btn-primary"
          >
            Upload Your First Media
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
          {items.map((item) => (
            <div key={item.id} className="card overflow-hidden group relative">
              {/* Status badge */}
              {/* Badge moved to the LEFT. It shared top-right with the action
                  buttons, which sit at z-20 and covered it — on a narrow tile
                  the badge read "Publis…" with a button on top of it. */}
              <div className="absolute top-2 left-2 z-10 flex gap-1">
                <span
                  className={`px-2 py-0.5 text-xs rounded-full ${
                    item.published
                      ? "bg-green-500/20 text-green-400"
                      : "bg-silver-500/20 text-silver-400"
                  }`}
                >
                  {item.published ? "Published" : "Draft"}
                </span>
                {item.featured && (
                  <span className="px-2 py-0.5 text-xs rounded-full bg-gold-400/20 text-gold-400">
                    Featured
                  </span>
                )}
                {item.media_type && item.media_type !== "image" && (
                  <span className="px-2 py-0.5 text-xs rounded-full bg-blue-500/20 text-blue-400">
                    {item.media_type}
                  </span>
                )}
              </div>

              {/* Media.
                  A video tile shows a POSTER IMAGE + play badge, matching the
                  public GalleryPage/ImageGalleryItem pattern — it does NOT
                  embed a live <video> pointed at the re-encoded stream.
                  🔴 A grid tile that did that here loaded the heavy
                  vc_h264,ac_aac,f_mp4,q_auto transcode directly; Cloudinary
                  generates that derivative on first request, which measured
                  14+ seconds for a freshly uploaded video, and the tile
                  showed "No media available" the whole time it was admin was
                  looking right after upload. The poster is a much cheaper
                  frame-grab transform and is what the public page already
                  uses successfully. Clicking Edit still shows the real
                  <video> for an actual preview, where a one-time wait is
                  expected and clearly attributable to "it's loading". */}
              <div className="aspect-video bg-charcoal-700 flex items-center justify-center overflow-hidden relative">
                {(() => {
                  if (isGalleryVideo(item)) {
                    const poster = getGalleryVideoPoster(item.image_url);
                    return poster ? (
                      <>
                        <img
                          src={poster}
                          alt={item.project_name || "Gallery video"}
                          className="w-full h-full object-cover"
                          loading="lazy"
                          onError={(e) => {
                            e.target.style.display = "none";
                            if (e.target.nextSibling) {
                              e.target.nextSibling.style.display = "flex";
                            }
                          }}
                        />
                        <div className="absolute inset-0 flex items-center justify-center bg-black/25 pointer-events-none">
                          <div className="w-10 h-10 rounded-full bg-cobalt/90 flex items-center justify-center shadow-lg">
                            <svg className="w-5 h-5 text-white ml-0.5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                              <path d="M8 5v14l11-7z" />
                            </svg>
                          </div>
                        </div>
                      </>
                    ) : (
                      // No poster could be derived (e.g. a non-Cloudinary video
                      // URL) — fall back to the real element; nothing lighter
                      // is available for it.
                      <video
                        src={getGalleryVideoSrc(item.image_url)}
                        controls
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.target.style.display = "none";
                          if (e.target.nextSibling) {
                            e.target.nextSibling.style.display = "flex";
                          }
                        }}
                      />
                    );
                  }

                  return (
                    <img
                      src={getGalleryImageSrc(item.image_url, 800)}
                      alt={item.project_name || "Gallery item"}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      loading="lazy"
                      onError={(e) => {
                        e.target.style.display = "none";
                        if (e.target.nextSibling) {
                          e.target.nextSibling.style.display = "flex";
                        }
                      }}
                    />
                  );
                })()}
                <div
                  className="hidden absolute inset-0 items-center justify-center text-silver-500 text-sm"
                  style={{ display: item.image_url ? "none" : "flex" }}
                >
                  No media available
                </div>
              </div>

              {/* Details overlay.
                  Was opacity-0 until hover — and a phone has no hover, so the
                  project name, category and finish were NEVER visible on mobile.
                  The admin had to open Edit to tell one photo from another.
                  Always shown below sm; hover-reveal from sm up. */}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-charcoal-900 via-charcoal-900/80 to-transparent p-2 sm:p-4 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                <h4 className="font-body text-warmwhite font-semibold text-xs sm:text-base leading-tight truncate">
                  {item.project_name}
                </h4>
                <p className="text-silver-300 text-[11px] sm:text-sm capitalize truncate">
                  {item.category?.replace(/_/g, " ")}
                  {item.finish && (
                    <span className="text-silver-400"> · {item.finish}</span>
                  )}
                </p>
              </div>

              {/* Actions.
                  Horizontal on phones: three stacked 36px buttons overflowed a
                  tile whose image is only ~96px tall, so the last one (delete)
                  hung past the bottom edge. Vertical again from sm up, where
                  tiles are tall enough. */}
              <div className="absolute top-2 right-2 z-20 flex flex-row sm:flex-col gap-1.5 sm:gap-2">
                <button
                  onClick={() => handleTogglePublish(item)}
                  className="p-2 bg-charcoal-700 text-silver-400 rounded-full hover:text-warmwhite transition-colors"
                  title={item.published ? "Unpublish" : "Publish"}
                >
                  {item.published ? (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="h-4 w-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                  ) : (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="h-4 w-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 4v16m8-8H4"
                      />
                    </svg>
                  )}
                </button>
                <button
                  onClick={() => handleToggleFeatured(item)}
                  className={`p-2 bg-charcoal-700 rounded-full transition-colors ${
                    item.featured
                      ? "text-gold-400 hover:text-gold-300"
                      : "text-silver-400 hover:text-warmwhite"
                  }`}
                  title={item.featured ? "Remove from featured" : "Feature on gallery page"}
                  aria-pressed={!!item.featured}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill={item.featured ? "currentColor" : "none"}
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M11.48 3.5a.56.56 0 011.04 0l2.13 5.11a.56.56 0 00.48.35l5.52.44c.5.04.7.67.32.99l-4.2 3.6a.56.56 0 00-.18.56l1.28 5.39a.56.56 0 01-.84.61l-4.73-2.89a.56.56 0 00-.59 0l-4.73 2.89a.56.56 0 01-.84-.61l1.28-5.39a.56.56 0 00-.18-.56l-4.2-3.6a.56.56 0 01.32-.99l5.52-.44a.56.56 0 00.48-.35l2.13-5.11z"
                    />
                  </svg>
                </button>
                <button
                  onClick={() => handleEdit(item)}
                  className="p-2 bg-charcoal-700 text-silver-400 rounded-full hover:text-warmwhite transition-colors"
                  title="Edit"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M11 5H6a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2v-5m-5 4v-4h4a2 2 0 002-2V7a2 2 0 00-2-2h-4a2 2 0 00-2 2v4h-4a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2z"
                    />
                  </svg>
                </button>
                <button
                  onClick={() => handleDelete(item.id)}
                  className="p-2 bg-charcoal-700 text-red-400 rounded-full hover:text-red-300 transition-colors"
                  title="Delete"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M19 7l-.867 12.142A2 2 0 0116.143 21H7.857a2 2 0 01-1.997-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                    />
                  </svg>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-8">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="px-4 py-2 rounded-md text-sm font-medium bg-charcoal-700 text-silver-300 hover:text-warmwhite disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Previous
          </button>

          {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setPage(n)}
              className={`w-9 h-9 rounded-md text-sm font-medium transition-colors ${
                n === page
                  ? "bg-cobalt text-white"
                  : "bg-charcoal-700 text-silver-300 hover:text-warmwhite"
              }`}
            >
              {n}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="px-4 py-2 rounded-md text-sm font-medium bg-charcoal-700 text-silver-300 hover:text-warmwhite disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}

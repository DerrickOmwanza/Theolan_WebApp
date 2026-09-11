import { v2 as cloudinary } from 'cloudinary';

// Cloudinary configuration
const CLOUD_NAME = process.env.CLOUDINARY_NAME;
const API_KEY = process.env.CLOUDINARY_API_KEY;
const API_SECRET = process.env.CLOUDINARY_API_SECRET;

// Validate configuration at startup
if (!CLOUD_NAME || !API_KEY || !API_SECRET) {
  console.warn('⚠️  Cloudinary credentials not fully configured');
  console.warn('   Required: CLOUDINARY_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET');
}

// Configure Cloudinary SDK
cloudinary.config({
  cloud_name: CLOUD_NAME,
  api_key: API_KEY,
  api_secret: API_SECRET,
  secure: true
});

/**
 * Upload an image buffer or base64 string to Cloudinary
 * @param {Buffer|string} file - File buffer, base64, or URL
 * @param {Object} options - Upload options (folder, public_id, transformation, etc.)
 * @returns {Promise<Object>} - Upload response with secure_url, public_id, etc.
 */
export const uploadImage = async (file, options = {}) => {
  if (!CLOUD_NAME || !API_KEY || !API_SECRET) {
    throw new Error('Cloudinary not configured');
  }

  const uploadOptions = {
    folder: options.folder || 'olan_aluminium',
    transformation: options.transformation || { quality: 'auto', fetch_format: 'auto' },
    ...options
  };

  try {
    const result = await cloudinary.uploader.upload(file, uploadOptions);
    return {
      success: true,
      url: result.secure_url,
      public_id: result.public_id,
      width: result.width,
      height: result.height,
      format: result.format,
      bytes: result.bytes,
      id: result.asset_id
    };
  } catch (error) {
    console.error('Cloudinary upload error:', error);
    throw error;
  }
};

/**
 * Upload a video to Cloudinary
 * @param {Buffer|string} file - File buffer, base64, or URL
 * @param {Object} options - Upload options
 * @returns {Promise<Object>} - Upload response
 */
export const uploadVideo = async (file, options = {}) => {
  if (!CLOUD_NAME || !API_KEY || !API_SECRET) {
    throw new Error('Cloudinary not configured');
  }

  const uploadOptions = {
    resource_type: 'video',
    folder: options.folder || 'olan_aluminium/videos',
    // 🔴 Cloudinary generates a re-encoded delivery derivative (browser-safe
    // H.264/AAC/mp4) on-demand, the FIRST time anyone requests it — measured
    // 11-24s for this app's gallery videos. Without this, that cold-start
    // delay lands on whoever opens the video first (often the admin,
    // seconds after upload), and looks exactly like a broken video: stuck at
    // 0:00, no duration. `eager` + `eager_async: false` makes Cloudinary
    // generate it now, synchronously, while the admin is already waiting on
    // the upload itself — so every viewer afterwards gets an instant, cached
    // response. MUST match the transformation string `getGalleryVideoSrc`
    // (frontend/src/utils/galleryMedia.js) builds at delivery time exactly,
    // or this warms a derivative nobody requests and the cold-start still
    // happens on first view.
    eager: [{ raw_transformation: 'vc_h264,ac_aac,f_mp4,q_auto' }],
    eager_async: false,
    ...options
  };

  try {
    const result = await cloudinary.uploader.upload(file, uploadOptions);
    return {
      success: true,
      url: result.secure_url,
      public_id: result.public_id,
      duration: result.duration,
      width: result.width,
      height: result.height,
      format: result.format,
      bytes: result.bytes,
      id: result.asset_id
    };
  } catch (error) {
    console.error('Cloudinary video upload error:', error);
    throw error;
  }
};

/**
 * Upload a generated PDF (quotation / invoice / receipt) as a Cloudinary RAW
 * resource. Used only for a document that was actually emailed to a customer
 * — an immutable record of what they received, kept separate from
 * `uploadImage` so image-only defaults (transformation, format) never apply
 * to a PDF.
 *
 * @param {Buffer} buffer - the rendered PDF
 * @param {Object} options - { folder, public_id }
 * @returns {Promise<Object>} - { success, url, public_id, bytes }
 */
export const uploadDocument = async (buffer, options = {}) => {
  if (!CLOUD_NAME || !API_KEY || !API_SECRET) {
    throw new Error('Cloudinary not configured');
  }

  const dataUri = `data:application/pdf;base64,${buffer.toString('base64')}`;
  const uploadOptions = {
    resource_type: 'raw',
    folder: options.folder || 'olan_aluminium/documents',
    ...options
  };

  try {
    const result = await cloudinary.uploader.upload(dataUri, uploadOptions);
    return {
      success: true,
      url: result.secure_url,
      public_id: result.public_id,
      bytes: result.bytes
    };
  } catch (error) {
    console.error('Cloudinary document upload error:', error);
    throw error;
  }
};

/**
 * Delete an image from Cloudinary
 * @param {string} publicId - Cloudinary public_id
 * @returns {Promise<boolean>} - Whether deletion was successful
 */
export const deleteImage = async (publicId) => {
  if (!CLOUD_NAME || !API_KEY || !API_SECRET) {
    throw new Error('Cloudinary not configured');
  }

  try {
    const result = await cloudinary.uploader.destroy(publicId);
    return result.result === 'ok';
  } catch (error) {
    console.error('Cloudinary delete error:', error);
    return false;
  }
};

/**
 * Generate a Cloudinary image URL with transformations
 * @param {string} publicId - Cloudinary public_id
 * @param {Object} transformations - Transformation options
 * @returns {string} - Transformed image URL
 */
export const getOptimizedUrl = (publicId, transformations = {}) => {
  if (!CLOUD_NAME) return null;

  return cloudinary.url(publicId, {
    cloud_name: CLOUD_NAME,
    secure: true,
    ...transformations
  });
};

export default cloudinary;

import multer from 'multer';
import path from 'path';
import fs from 'fs';
import logger from './logger.js';

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure multer storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    // Generate unique filename with timestamp and random suffix
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const extname = path.extname(file.originalname);
    cb(null, file.fieldname + '-' + uniqueSuffix + extname);
  }
});

// File filter to accept only images and videos
const fileFilter = (req, file, cb) => {
  const allowedMimes = [
    // Images
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
    // Videos
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'video/x-msvideo'
  ];

  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only images and videos are allowed.'));
  }
};

// Multer configuration
const upload = multer({
  storage: storage,
  limits: {
    fileSize: 50 * 1024 * 1024 // 50 MB limit
  },
  fileFilter: fileFilter
});

/**
 * Delete the request's temp file(s) once the response has ended.
 *
 * multer has already written the upload to disk by the time a controller runs.
 * Cleanup used to be each controller's job, and only from where its own
 * try/finally began — so every earlier exit (invalid form, product not found,
 * the featured cap, an unexpected crash) left the file in uploads/ for good, up
 * to 50 MB for a video. Doing it here covers every handler, present and future,
 * on every outcome; `close` also fires if the client disconnects mid-request.
 *
 * Controllers that delete the file themselves once they have uploaded it are
 * unaffected (the existsSync guard makes a second delete a no-op), and nothing is
 * removed before the response ends, so a handler can still read the file while it
 * works. Audit #130.
 */
export const removeTempFilesWhenDone = (req, res, next) => {
  const files = [req.file, ...(Array.isArray(req.files) ? req.files : [])].filter(Boolean);

  if (files.length > 0) {
    res.once('close', () => {
      for (const file of files) {
        try {
          if (file.path && fs.existsSync(file.path)) {
            fs.unlinkSync(file.path);
          }
        } catch (err) {
          logger.warn('Failed to cleanup temp file', { filePath: file.path, error: err.message });
        }
      }
    });
  }

  next();
};

// Export upload middleware for single file upload
export const uploadSingleFile = [upload.single('image'), removeTempFilesWhenDone];

// Export for handling multiple files if needed in the future
export const uploadMultipleFiles = [upload.array('images', 10), removeTempFilesWhenDone];

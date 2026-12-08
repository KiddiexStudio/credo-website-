const multer = require('multer');
const path = require('path');
const fs = require('fs');

const ALLOWED_IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

function createUploader(subDir) {
  const targetDir = path.join(__dirname, '..', 'uploads', subDir);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, targetDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
      const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext) ? ext : '.jpg';
      const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
      cb(null, `${subDir}-${unique}${safeExt}`);
    },
  });

  return multer({
    storage,
    limits: { fileSize: 8 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
      if (!ALLOWED_IMAGE_MIME.includes(file.mimetype)) {
        return cb(new Error('Only JPEG, PNG, WEBP, or GIF images are allowed'));
      }
      cb(null, true);
    },
  });
}

module.exports = { createUploader };

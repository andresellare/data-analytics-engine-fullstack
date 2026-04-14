'use strict';

const { Router } = require('express');
const multer = require('multer');
const path = require('path');
const { UPLOADS_DIR } = require('../utils/filePaths');
const { handleUpload, listUploads } = require('../controllers/uploadController');

// ---------------------------------------------------------------------------
// Multer configuration
// ---------------------------------------------------------------------------
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),

  filename: (_req, file, cb) => {
    // e.g. 1712345678901-report.xlsx
    const safeName = file.originalname.replace(/\s+/g, '_');
    cb(null, `${Date.now()}-${safeName}`);
  },
});

const fileFilter = (_req, file, cb) => {
  const allowed = [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
    'application/vnd.ms-excel',                                           // .xls
  ];

  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Only Excel files (.xlsx, .xls) are accepted.'));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
});

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------
const router = Router();

// GET must be declared before POST to avoid conflicts with multer middleware
router.get('/', listUploads);
router.post('/', upload.single('file'), handleUpload);

module.exports = router;

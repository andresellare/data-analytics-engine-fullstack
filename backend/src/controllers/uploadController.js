'use strict';

const path = require('path');
const uploadService = require('../services/uploadService');
const analysisService = require('../services/analysisService');
const pythonRunnerService = require('../services/pythonRunnerService');
const { UPLOADS_DIR } = require('../utils/filePaths');

/**
 * POST /api/uploads
 *
 * Receives an Excel file, runs the Python analysis pipeline, and returns
 * the combined upload + analysis result.
 */
async function handleUpload(req, res) {
  if (!req.file) {
    return res.status(400).json({ error: 'No file provided. Use field name "file".' });
  }

  const { filename, originalname } = req.file;
  const filePath = path.join(UPLOADS_DIR, filename);

  // 1. Persist the upload record as "pending"
  const uploadId = await uploadService.createUpload(filename, originalname);

  try {
    // 2. Mark as processing before calling Python
    await uploadService.updateUploadStatus(uploadId, 'processing');

    // 3. Run Python analysis
    const analysisData = await pythonRunnerService.runAnalysis(filePath);

    // 4. Persist analysis result
    await analysisService.createAnalysis(uploadId, analysisData);

    // 5. Mark upload as done
    await uploadService.updateUploadStatus(uploadId, 'done');

    // 6. Fetch persisted records to return to client
    const upload = await uploadService.getUploadById(uploadId);
    const analysis = await analysisService.getAnalysisByUploadId(uploadId);

    return res.status(201).json({ upload, analysis });
  } catch (err) {
    await uploadService.updateUploadStatus(uploadId, 'error');

    console.error('[uploadController] Analysis failed:', err.message);

    return res.status(500).json({
      error: 'Analysis failed.',
      details: err.message,
      uploadId,
    });
  }
}

/**
 * GET /api/uploads
 *
 * Returns all uploads ordered by most recent first,
 * each enriched with basic analysis metrics (row_count, column_count).
 */
async function listUploads(_req, res) {
  const uploads = await uploadService.getUploadHistory();
  return res.json({ uploads });
}

module.exports = { handleUpload, listUploads };

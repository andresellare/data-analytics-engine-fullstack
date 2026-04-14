'use strict';

const uploadService = require('../services/uploadService');
const analysisService = require('../services/analysisService');

/**
 * GET /api/analyses/:uploadId
 *
 * Returns the upload record together with its analysis.
 *
 * Possible responses:
 *   400 — uploadId is not a valid positive integer
 *   404 — upload does not exist
 *   200 — upload found; analysis may be null (e.g. status "error" or "processing")
 */
async function getAnalysisByUploadId(req, res) {
  const uploadId = Number(req.params.uploadId);

  if (!Number.isInteger(uploadId) || uploadId <= 0) {
    return res.status(400).json({ error: 'uploadId must be a positive integer.' });
  }

  const upload = await uploadService.getUploadById(uploadId);

  if (!upload) {
    return res.status(404).json({ error: `Upload with id ${uploadId} not found.` });
  }

  // analysis can be null when the upload failed or is still processing
  const analysis = await analysisService.getAnalysisByUploadId(uploadId);

  return res.json({ upload, analysis: analysis || null });
}

module.exports = { getAnalysisByUploadId };

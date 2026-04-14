'use strict';

const pool = require('../db/connection');

/**
 * Creates a new upload record with status "pending".
 *
 * @param {string} fileName     - Stored file name (UUID-based).
 * @param {string} originalName - Original file name provided by the client.
 * @returns {Promise<number>} The ID of the newly created record.
 */
async function createUpload(fileName, originalName) {
  const [result] = await pool.execute(
    `INSERT INTO uploads (file_name, original_name, status)
     VALUES (?, ?, 'pending')`,
    [fileName, originalName]
  );

  return result.insertId;
}

/**
 * Updates the status of an existing upload record.
 *
 * @param {number} uploadId - Upload record ID.
 * @param {'pending'|'processing'|'done'|'error'} status
 * @returns {Promise<void>}
 */
async function updateUploadStatus(uploadId, status) {
  await pool.execute(
    'UPDATE uploads SET status = ? WHERE id = ?',
    [status, uploadId]
  );
}

/**
 * Fetches a single upload record by its ID.
 *
 * @param {number} uploadId
 * @returns {Promise<Object|null>}
 */
async function getUploadById(uploadId) {
  const [rows] = await pool.execute(
    'SELECT * FROM uploads WHERE id = ?',
    [uploadId]
  );

  return rows[0] || null;
}

/**
 * Returns all uploads ordered by most recent first,
 * including basic analysis metrics via LEFT JOIN.
 *
 * LEFT JOIN ensures uploads that failed (no analysis row) still appear.
 *
 * @returns {Promise<Array>}
 */
async function getUploadHistory() {
  const [rows] = await pool.execute(
    `SELECT
       u.id,
       u.original_name,
       u.status,
       u.created_at,
       a.row_count,
       a.column_count
     FROM uploads u
     LEFT JOIN analyses a ON a.upload_id = u.id
     ORDER BY u.created_at DESC`
  );

  return rows;
}

module.exports = {
  createUpload,
  updateUploadStatus,
  getUploadById,
  getUploadHistory,
};

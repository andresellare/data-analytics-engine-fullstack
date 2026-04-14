'use strict';

const pool = require('../db/connection');

/**
 * Persists an analysis result linked to an upload.
 *
 * Scalar metrics (row_count, column_count, null_cells, numeric_columns,
 * summary_text) are stored as individual columns so they can be efficiently
 * queried in JOINs.
 *
 * All richer profiling data (duplicate_rows, empty_columns, columns_info,
 * numeric_stats, categorical_stats) is serialised into profile_json to avoid
 * schema churn on future metric additions.
 *
 * @param {number} uploadId
 * @param {Object} data  — full output from the Python script
 * @returns {Promise<number>} The ID of the created analysis record.
 */
async function createAnalysis(uploadId, data) {
  const {
    row_count,
    column_count,
    null_cells,
    numeric_columns,
    summary_text,
  } = data;

  // Extract rich profiling fields into a JSON payload.
  // Any future fields added to the Python output automatically land here
  // without requiring a schema migration.
  const profile = {
    duplicate_rows:    data.duplicate_rows    ?? 0,
    empty_columns:     data.empty_columns     ?? 0,
    columns_info:      data.columns_info      ?? [],
    numeric_stats:     data.numeric_stats     ?? {},
    categorical_stats: data.categorical_stats ?? {},
    insights:          data.insights          ?? [],
  };

  const [result] = await pool.execute(
    `INSERT INTO analyses
       (upload_id, row_count, column_count, null_cells, numeric_columns,
        summary_text, profile_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      uploadId,
      row_count,
      column_count,
      null_cells,
      numeric_columns,
      summary_text,
      JSON.stringify(profile),
    ]
  );

  return result.insertId;
}

/**
 * Fetches the analysis record associated with a given upload.
 * Parses profile_json back to a plain object before returning.
 *
 * @param {number} uploadId
 * @returns {Promise<Object|null>}
 */
async function getAnalysisByUploadId(uploadId) {
  const [rows] = await pool.execute(
    'SELECT * FROM analyses WHERE upload_id = ?',
    [uploadId]
  );

  const row = rows[0];
  if (!row) return null;

  // mysql2 may return JSON columns as a string or as an already-parsed object
  // depending on driver version — normalise to object.
  if (row.profile_json !== null && typeof row.profile_json === 'string') {
    try {
      row.profile_json = JSON.parse(row.profile_json);
    } catch {
      row.profile_json = null;
    }
  }

  return row;
}

module.exports = {
  createAnalysis,
  getAnalysisByUploadId,
};

'use strict';

const { spawn } = require('child_process');
const env = require('../config/env');
const { ANALYZE_SCRIPT } = require('../utils/filePaths');

/**
 * Executes the Python analysis script against the given Excel file.
 *
 * The script is expected to:
 *   - Print a single JSON object to stdout on success.
 *   - Exit with a non-zero code and write to stderr on failure.
 *
 * @param {string} filePath - Absolute path to the Excel file.
 * @returns {Promise<Object>} Parsed JSON result from the script.
 */
function runAnalysis(filePath) {
  return new Promise((resolve, reject) => {
    // PYTHONUTF8=1 forces UTF-8 for stdin/stdout/stderr on any OS,
    // acting as a second layer of defence alongside sys.stdout.reconfigure().
    const process = spawn(env.python.bin, [ANALYZE_SCRIPT, filePath], {
      env: { ...require('process').env, PYTHONUTF8: '1' },
    });

    // Collect raw Buffer chunks before decoding.
    // Decoding each chunk individually would corrupt multi-byte UTF-8
    // sequences (e.g. accented chars) that arrive split across two chunks.
    const stdoutChunks = [];
    const stderrChunks = [];

    process.stdout.on('data', (chunk) => stdoutChunks.push(chunk));
    process.stderr.on('data', (chunk) => stderrChunks.push(chunk));

    process.on('close', (code) => {
      const stdout = Buffer.concat(stdoutChunks).toString('utf8');
      const stderr = Buffer.concat(stderrChunks).toString('utf8');

      if (code !== 0) {
        const message = stderr.trim() || `Python script exited with code ${code}`;
        return reject(new Error(message));
      }

      try {
        const result = JSON.parse(stdout.trim());
        resolve(result);
      } catch {
        reject(new Error(`Failed to parse Python output as JSON: ${stdout.trim()}`));
      }
    });

    process.on('error', (err) => {
      reject(new Error(`Failed to start Python process: ${err.message}`));
    });
  });
}

module.exports = { runAnalysis };

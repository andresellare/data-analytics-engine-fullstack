'use strict';

const path = require('path');

// Absolute path to the uploads directory (project root level)
const UPLOADS_DIR = path.resolve(__dirname, '../../uploads');

// Absolute path to the scripts directory (project root level)
const SCRIPTS_DIR = path.resolve(__dirname, '../../scripts');

const ANALYZE_SCRIPT = path.join(SCRIPTS_DIR, 'analyze_excel.py');

module.exports = {
  UPLOADS_DIR,
  SCRIPTS_DIR,
  ANALYZE_SCRIPT,
};

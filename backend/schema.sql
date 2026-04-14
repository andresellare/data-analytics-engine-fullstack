-- =============================================================================
-- Data Analytics Engine — Database Schema
-- MySQL 8+
-- =============================================================================

CREATE DATABASE IF NOT EXISTS data_analytics_engine
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE data_analytics_engine;

-- -----------------------------------------------------------------------------
-- uploads
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS uploads (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  file_name     VARCHAR(255) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  status        ENUM('pending','processing','done','error')
                              NOT NULL DEFAULT 'pending',
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE INDEX idx_uploads_status ON uploads (status);

-- -----------------------------------------------------------------------------
-- analyses
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS analyses (
  id               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  upload_id        INT UNSIGNED NOT NULL,

  -- Scalar summary fields (queried individually, e.g. JOIN with uploads)
  row_count        INT UNSIGNED NOT NULL,
  column_count     INT UNSIGNED NOT NULL,
  null_cells       INT UNSIGNED NOT NULL,
  numeric_columns  INT UNSIGNED NOT NULL,
  summary_text     TEXT,

  -- Rich profiling payload (duplicate rows, empty cols, per-column stats)
  -- Stored as JSON to avoid schema changes on every new metric.
  -- Migration for existing DBs: ALTER TABLE analyses ADD COLUMN profile_json JSON DEFAULT NULL;
  profile_json     JSON DEFAULT NULL,

  created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (id),

  CONSTRAINT fk_analyses_upload
    FOREIGN KEY (upload_id) REFERENCES uploads (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE INDEX idx_analyses_upload_id ON analyses (upload_id);

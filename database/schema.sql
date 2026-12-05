-- =====================================================================
-- IoT Portable Substance Screening System - MySQL 8 schema
-- Import: mysql -u root -p < schema.sql
-- =====================================================================
CREATE DATABASE IF NOT EXISTS screening_db
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE screening_db;

-- 1. Stations
CREATE TABLE stations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  station_type ENUM('border_post','checkpoint','airport','office') NOT NULL,
  province VARCHAR(60),
  latitude DECIMAL(10,7),
  longitude DECIMAL(10,7),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. Users
CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  service_number VARCHAR(30) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  phone VARCHAR(20),
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin','supervisor','officer','analyst') NOT NULL DEFAULT 'officer',
  station_id INT,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login DATETIME,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_station FOREIGN KEY (station_id) REFERENCES stations(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 3. Devices
CREATE TABLE devices (
  id INT AUTO_INCREMENT PRIMARY KEY,
  device_uid VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(100),
  api_key_hash VARCHAR(255) NOT NULL,
  firmware_version VARCHAR(20),
  station_id INT,
  assigned_officer_id INT,
  status ENUM('online','offline','maintenance') NOT NULL DEFAULT 'offline',
  battery_level TINYINT UNSIGNED,
  last_seen DATETIME,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_devices_station FOREIGN KEY (station_id) REFERENCES stations(id) ON DELETE SET NULL,
  CONSTRAINT fk_devices_officer FOREIGN KEY (assigned_officer_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 4. Inspections
CREATE TABLE inspections (
  id INT AUTO_INCREMENT PRIMARY KEY,
  inspection_ref VARCHAR(30) NOT NULL UNIQUE,
  device_id INT NOT NULL,
  officer_id INT NOT NULL,
  station_id INT,
  item_category ENUM('cosmetic','food','beverage','pharmaceutical','other') NOT NULL,
  item_description VARCHAR(255),
  latitude DECIMAL(10,7),
  longitude DECIMAL(10,7),
  status ENUM('in_progress','completed','cancelled') NOT NULL DEFAULT 'in_progress',
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ended_at DATETIME,
  notes TEXT,
  CONSTRAINT fk_insp_device FOREIGN KEY (device_id) REFERENCES devices(id),
  CONSTRAINT fk_insp_officer FOREIGN KEY (officer_id) REFERENCES users(id),
  CONSTRAINT fk_insp_station FOREIGN KEY (station_id) REFERENCES stations(id) ON DELETE SET NULL,
  INDEX idx_insp_started (started_at)
) ENGINE=InnoDB;

-- 5. Sensor readings
CREATE TABLE sensor_readings (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  inspection_id INT,
  device_id INT NOT NULL,
  mq2_value DECIMAL(8,2),
  mq135_value DECIMAL(8,2),
  mq138_value DECIMAL(8,2),
  temperature_c DECIMAL(5,2),
  humidity_pct DECIMAL(5,2),
  latitude DECIMAL(10,7),
  longitude DECIMAL(10,7),
  recorded_at DATETIME NOT NULL,
  received_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_read_insp FOREIGN KEY (inspection_id) REFERENCES inspections(id) ON DELETE CASCADE,
  CONSTRAINT fk_read_device FOREIGN KEY (device_id) REFERENCES devices(id),
  INDEX idx_read_device_time (device_id, recorded_at)
) ENGINE=InnoDB;

-- 6. ML models
CREATE TABLE ml_models (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  version VARCHAR(20) NOT NULL,
  algorithm VARCHAR(50) NOT NULL,
  accuracy DECIMAL(5,4),
  precision_score DECIMAL(5,4),
  recall_score DECIMAL(5,4),
  f1_score DECIMAL(5,4),
  false_positive_rate DECIMAL(5,4),
  training_samples INT,
  file_path VARCHAR(255),
  is_active TINYINT(1) NOT NULL DEFAULT 0,
  trained_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_model_version (name, version)
) ENGINE=InnoDB;

-- 7. Classifications
CREATE TABLE classifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  inspection_id INT NOT NULL,
  model_id INT NOT NULL,
  label ENUM('normal','suspicious') NOT NULL,
  confidence DECIMAL(5,4) NOT NULL,
  response_time_ms INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_cls_insp FOREIGN KEY (inspection_id) REFERENCES inspections(id) ON DELETE CASCADE,
  CONSTRAINT fk_cls_model FOREIGN KEY (model_id) REFERENCES ml_models(id)
) ENGINE=InnoDB;

-- 8. Alerts
CREATE TABLE alerts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  inspection_id INT NOT NULL,
  classification_id INT NOT NULL,
  severity ENUM('low','medium','high') NOT NULL,
  status ENUM('new','acknowledged','escalated','closed') NOT NULL DEFAULT 'new',
  sms_sent TINYINT(1) NOT NULL DEFAULT 0,
  acknowledged_by INT,
  acknowledged_at DATETIME,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_alert_insp FOREIGN KEY (inspection_id) REFERENCES inspections(id) ON DELETE CASCADE,
  CONSTRAINT fk_alert_cls FOREIGN KEY (classification_id) REFERENCES classifications(id) ON DELETE CASCADE,
  CONSTRAINT fk_alert_user FOREIGN KEY (acknowledged_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_alert_status (status)
) ENGINE=InnoDB;

-- 9. Lab results
CREATE TABLE lab_results (
  id INT AUTO_INCREMENT PRIMARY KEY,
  inspection_id INT NOT NULL UNIQUE,
  lab_reference VARCHAR(50),
  outcome ENUM('positive','negative','inconclusive') NOT NULL,
  substance_class VARCHAR(80),
  received_at DATETIME,
  entered_by INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_lab_insp FOREIGN KEY (inspection_id) REFERENCES inspections(id) ON DELETE CASCADE,
  CONSTRAINT fk_lab_user FOREIGN KEY (entered_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 10. Evidence log (hash chain)
-- record_hash = SHA256(previous_hash + inspection_id + action + performed_by + created_at)
CREATE TABLE evidence_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  inspection_id INT NOT NULL,
  action ENUM('screened','sample_collected','sent_to_lab','lab_result_received','released','closed') NOT NULL,
  performed_by INT NOT NULL,
  notes VARCHAR(500),
  latitude DECIMAL(10,7),
  longitude DECIMAL(10,7),
  previous_hash CHAR(64),
  record_hash CHAR(64) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ev_insp FOREIGN KEY (inspection_id) REFERENCES inspections(id) ON DELETE CASCADE,
  CONSTRAINT fk_ev_user FOREIGN KEY (performed_by) REFERENCES users(id)
) ENGINE=InnoDB;

-- 11. Audit log
CREATE TABLE audit_logs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id INT,
  action VARCHAR(60) NOT NULL,
  entity VARCHAR(40),
  entity_id INT,
  ip_address VARCHAR(45),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- View: confusion matrix numbers for the evaluation chapter
CREATE OR REPLACE VIEW v_model_evaluation AS
SELECT
  m.id AS model_id, m.name, m.version,
  SUM(c.label='suspicious' AND l.outcome='positive') AS true_positives,
  SUM(c.label='suspicious' AND l.outcome='negative') AS false_positives,
  SUM(c.label='normal'     AND l.outcome='negative') AS true_negatives,
  SUM(c.label='normal'     AND l.outcome='positive') AS false_negatives,
  ROUND(AVG(c.response_time_ms)) AS avg_response_ms
FROM classifications c
JOIN ml_models m ON m.id = c.model_id
JOIN lab_results l ON l.inspection_id = c.inspection_id
WHERE l.outcome <> 'inconclusive'
GROUP BY m.id, m.name, m.version;

-- Seed data
-- Admin login: admin@dec.test / ChangeMe@123 (change after first login)
INSERT INTO stations (name, station_type, province, latitude, longitude) VALUES
  ('DEC Headquarters',           'office',      'Lusaka',   -15.4167000, 28.2833000),
  ('Kenneth Kaunda Intl Airport','airport',     'Lusaka',   -15.3308000, 28.4526000),
  ('Chirundu Border Post',       'border_post', 'Lusaka',   -16.0333000, 28.8500000),
  ('Nakonde Border Post',        'border_post', 'Muchinga',  -9.3417000, 32.7500000),
  ('Kazungula Border Post',      'border_post', 'Southern', -17.7833000, 25.2667000);

INSERT INTO users (service_number, full_name, email, password_hash, role, station_id) VALUES
  ('ADM-0001', 'System Administrator', 'admin@dec.test',
   '$2b$10$H0kXxMpPKiTkoO6XaoN1Te.9loTBndniuOy1a8H9vPh2NYCcDC8zu', 'admin', 1);

INSERT INTO ml_models (name, version, algorithm, is_active) VALUES
  ('substance_classifier', '1.0.0', 'RandomForest', 1);

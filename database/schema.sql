-- Skema Basis Data Relasional PostgreSQL / SQLite untuk SHIELD.ID (v5)
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(120) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'user',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sessions (
    token VARCHAR(128) PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE scan_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    input_source VARCHAR(30) NOT NULL DEFAULT 'text',
    input_text TEXT NOT NULL,
    heuristic_score NUMERIC(5,2) NOT NULL,
    nlp_score NUMERIC(5,2) NOT NULL,
    final_score NUMERIC(5,2) NOT NULL,
    risk_level VARCHAR(20) NOT NULL,
    predicted_scam_type VARCHAR(80),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE assessments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    respondent_code VARCHAR(30) NOT NULL DEFAULT 'RSP-000',
    respondent_name VARCHAR(100) NOT NULL,
    partner_group VARCHAR(120) NOT NULL,
    phase VARCHAR(20) NOT NULL,
    score_percentage NUMERIC(5,2) NOT NULL,
    correct_count INT NOT NULL,
    total_questions INT NOT NULL,
    avg_response_sec NUMERIC(5,2) NOT NULL,
    completed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE phishing_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reporter_name VARCHAR(100) NOT NULL,
    partner_group VARCHAR(120) NOT NULL,
    raw_content TEXT NOT NULL,
    suspected_category VARCHAR(80) NOT NULL,
    status VARCHAR(30) DEFAULT 'pending',
    validator_notes TEXT,
    validated_by VARCHAR(100),
    promoted_to_corpus INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sus_submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    respondent_code VARCHAR(30) NOT NULL DEFAULT 'RSP-000',
    respondent_name VARCHAR(100) NOT NULL,
    partner_group VARCHAR(120) NOT NULL,
    answers_json TEXT NOT NULL,
    sus_score NUMERIC(5,2) NOT NULL,
    grade_label VARCHAR(80) NOT NULL,
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

import os
import sqlite3
import hashlib
import secrets
from datetime import datetime
from typing import Any, List, Optional, Tuple

try:
    import psycopg
    from psycopg.rows import dict_row
except ImportError:
    psycopg = None
    dict_row = None

DB_PATH = os.path.join(os.path.dirname(__file__), "shield_id.db")
DATABASE_URL = os.getenv("DATABASE_URL", "").strip()


def is_postgres() -> bool:
    return bool(DATABASE_URL and DATABASE_URL.startswith(("postgres://", "postgresql://")) and psycopg is not None)


class UnifiedCursor:
    def __init__(self, raw_cursor: Any, pg_mode: bool):
        self._cur = raw_cursor
        self._pg = pg_mode

    def _adapt_sql(self, sql: str) -> str:
        if not self._pg:
            return sql
        adapted = sql.replace("?", "%s")
        adapted = adapted.replace("INTEGER PRIMARY KEY AUTOINCREMENT", "SERIAL PRIMARY KEY")
        return adapted

    def execute(self, sql: str, params: Tuple = ()) -> "UnifiedCursor":
        adapted = self._adapt_sql(sql)
        if self._pg and adapted.lstrip().upper().startswith("INSERT INTO") and "RETURNING" not in adapted.upper():
            adapted = adapted.rstrip().rstrip(";") + " RETURNING id"
        self._cur.execute(adapted, params)
        return self

    def executemany(self, sql: str, seq_of_params: List[Tuple]) -> "UnifiedCursor":
        adapted = self._adapt_sql(sql)
        self._cur.executemany(adapted, seq_of_params)
        return self

    def fetchone(self):
        return self._cur.fetchone()

    def fetchall(self):
        return self._cur.fetchall()

    @property
    def lastrowid(self) -> Optional[int]:
        if self._pg:
            row = self._cur.fetchone()
            if row is None:
                return None
            return row["id"] if isinstance(row, dict) else row[0]
        return self._cur.lastrowid

    @property
    def rowcount(self) -> int:
        return self._cur.rowcount


class UnifiedConnection:
    def __init__(self, raw_conn: Any, pg_mode: bool):
        self._conn = raw_conn
        self._pg = pg_mode

    def cursor(self) -> UnifiedCursor:
        if self._pg:
            return UnifiedCursor(self._conn.cursor(row_factory=dict_row), True)
        return UnifiedCursor(self._conn.cursor(), False)

    def commit(self) -> None:
        self._conn.commit()

    def close(self) -> None:
        self._conn.close()


def get_connection() -> UnifiedConnection:
    if is_postgres():
        conn = psycopg.connect(DATABASE_URL)
        return UnifiedConnection(conn, True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return UnifiedConnection(conn, False)


def hash_password(raw_password: str, salt: Optional[str] = None) -> str:
    if salt is None:
        salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac(
        "sha256", raw_password.encode("utf-8"), salt.encode("utf-8"), 120_000
    )
    return f"pbkdf2_sha256${salt}${dk.hex()}"


def verify_password(raw_password: str, stored_hash: str) -> bool:
    if stored_hash.startswith("pbkdf2_sha256$"):
        parts = stored_hash.split("$")
        if len(parts) != 3:
            return False
        _, salt, expected_hex = parts
        dk = hashlib.pbkdf2_hmac(
            "sha256", raw_password.encode("utf-8"), salt.encode("utf-8"), 120_000
        )
        return secrets.compare_digest(dk.hex(), expected_hex)
    legacy_hex = hashlib.sha256(raw_password.encode("utf-8")).hexdigest()
    return secrets.compare_digest(legacy_hex, stored_hash)


def _scalar_count(row: Any) -> int:
    if row is None:
        return 0
    if isinstance(row, dict):
        return int(list(row.values())[0])
    return int(row[0])


def seed_sample_research_data(cur: UnifiedCursor) -> None:
    seed_scans = [
        (
            "text",
            "Paket J&E gagal kirim, cek foto resi di Lihat_Foto_Resi.pdf.apk",
            95.0,
            94.2,
            94.52,
            "berbahaya",
            "Modus Distribusi Malware (.APK)",
            "2026-11-28 09:10",
        ),
        (
            "ocr_client",
            "INFO-BRI: Tarif transaksi berubah Rp150.000/bln, batalkan di http://brii-layanan.xyz/batal",
            100.0,
            96.1,
            97.66,
            "berbahaya",
            "Modus Pemalsuan Layanan Perbankan",
            "2026-11-28 10:25",
        ),
        (
            "qr_code",
            "Scan QR Dana Kaget Rp500.000 -> https://bit.ly/klaim-dana-2026",
            25.0,
            72.4,
            72.4,
            "berbahaya",
            "Rekayasa Sosial / Tautan Mencurigakan",
            "2026-11-28 11:40",
        ),
        (
            "text",
            "Pengingat pengisian KRS Semester Genap melalui portal resmi SIAKAD kampus.",
            0.0,
            4.5,
            4.5,
            "aman",
            "Pesan Normal / Informatif",
            "2026-11-28 13:15",
        ),
    ]
    cur.executemany(
        """
        INSERT INTO scan_logs
        (input_source, input_text, heuristic_score, nlp_score, final_score, risk_level, predicted_scam_type, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        seed_scans,
    )

    seed_assessments = [
        ("RSP-001", "Nadia Putri", "SMAN 1 Jakarta - XI IPA 2", "pre_test", 60.0, 3, 5, 11.4, "2026-11-28 09:15"),
        ("RSP-001", "Nadia Putri", "SMAN 1 Jakarta - XI IPA 2", "post_test", 100.0, 5, 5, 6.2, "2026-11-28 09:32"),
        ("RSP-002", "Rizky Pratama", "SMAN 1 Jakarta - XI IPA 2", "pre_test", 40.0, 2, 5, 13.8, "2026-11-28 09:18"),
        ("RSP-002", "Rizky Pratama", "SMAN 1 Jakarta - XI IPA 2", "post_test", 80.0, 4, 5, 7.5, "2026-11-28 09:35"),
        ("RSP-003", "Hendra Wijaya", "Karang Taruna RW 05", "pre_test", 60.0, 3, 5, 14.1, "2026-11-28 14:10"),
        ("RSP-003", "Hendra Wijaya", "Karang Taruna RW 05", "post_test", 80.0, 4, 5, 8.1, "2026-11-28 14:28"),
    ]
    cur.executemany(
        """
        INSERT INTO assessments
        (respondent_code, respondent_name, partner_group, phase, score_percentage, correct_count, total_questions, avg_response_sec, completed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        seed_assessments,
    )

    seed_reports = [
        (
            "Nadia Putri",
            "SMAN 1 Jakarta - XI IPA 2",
            "Surat Panggilan Wawancara Kerja PT Pertamina Persero. Unduh kartu peserta di Surat_Panggilan_Kerja.pdf.apk",
            "Malware Berkedok Lowongan Kerja (.APK)",
            "verified_phishing",
            "Terverifikasi mengandung kamuflase ekstensi ganda (.pdf.apk) yang menyamar sebagai dokumen rekrutmen.",
            "Validator Keamanan Siber",
            1,
            "2026-11-28 10:05",
        ),
        (
            "Hendra Wijaya",
            "Karang Taruna RW 05",
            "Bansos PKH tahap akhir cair Rp900.000! Cek NIK Anda di http://cek-bansos-kemensos.icu/daftar",
            "Phishing Bantuan Sosial / Pemerintah",
            "pending",
            "",
            "",
            0,
            "2026-11-29 08:40",
        ),
    ]
    cur.executemany(
        """
        INSERT INTO phishing_reports
        (reporter_name, partner_group, raw_content, suspected_category, status, validator_notes, validated_by, promoted_to_corpus, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        seed_reports,
    )

    seed_sus = [
        ("RSP-001", "Nadia Putri", "SMAN 1 Jakarta - XI IPA 2", "[5,1,5,1,4,2,5,1,4,1]", 87.5, "Sangat Baik / Excellent (Grade A)", "2026-11-28 09:40"),
        ("RSP-002", "Rizky Pratama", "SMAN 1 Jakarta - XI IPA 2", "[4,2,4,2,4,2,5,1,4,2]", 80.0, "Baik / Good (Grade B - Acceptable)", "2026-11-28 09:44"),
        ("RSP-003", "Hendra Wijaya", "Karang Taruna RW 05", "[4,2,4,2,4,1,4,2,4,2]", 77.5, "Baik / Good (Grade B - Acceptable)", "2026-11-28 14:35"),
    ]
    cur.executemany(
        """
        INSERT INTO sus_submissions
        (respondent_code, respondent_name, partner_group, answers_json, sus_score, grade_label, submitted_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        seed_sus,
    )


def init_db() -> None:
    conn = get_connection()
    cur = conn.cursor()

    tables_ddl = [
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            full_name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            created_at TEXT NOT NULL
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS scan_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            input_source TEXT NOT NULL DEFAULT 'text',
            input_text TEXT NOT NULL,
            heuristic_score REAL NOT NULL,
            nlp_score REAL NOT NULL,
            final_score REAL NOT NULL,
            risk_level TEXT NOT NULL,
            predicted_scam_type TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS assessments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            respondent_code TEXT NOT NULL DEFAULT 'RSP-000',
            respondent_name TEXT NOT NULL,
            partner_group TEXT NOT NULL,
            phase TEXT NOT NULL,
            score_percentage REAL NOT NULL,
            correct_count INTEGER NOT NULL,
            total_questions INTEGER NOT NULL,
            avg_response_sec REAL NOT NULL,
            completed_at TEXT NOT NULL
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS phishing_reports (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            reporter_name TEXT NOT NULL,
            partner_group TEXT NOT NULL,
            raw_content TEXT NOT NULL,
            suspected_category TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending',
            validator_notes TEXT DEFAULT '',
            validated_by TEXT DEFAULT '',
            promoted_to_corpus INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS sus_submissions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            respondent_code TEXT NOT NULL DEFAULT 'RSP-000',
            respondent_name TEXT NOT NULL,
            partner_group TEXT NOT NULL,
            answers_json TEXT NOT NULL,
            sus_score REAL NOT NULL,
            grade_label TEXT NOT NULL,
            submitted_at TEXT NOT NULL
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS corpus_samples (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            text TEXT NOT NULL,
            label INTEGER NOT NULL DEFAULT 1,
            label_name TEXT NOT NULL DEFAULT 'phishing',
            category TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """,
    ]

    for ddl in tables_ddl:
        cur.execute(ddl)

    cur.execute("SELECT COUNT(*) FROM users")
    if _scalar_count(cur.fetchone()) == 0:
        now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        default_users = [
            ("Administrator Sistem", "admin@shield.id", hash_password("admin123"), "admin", now),
            ("Validator Keamanan Siber", "validator@shield.id", hash_password("validator123"), "validator", now),
        ]
        cur.executemany(
            "INSERT INTO users (full_name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)",
            default_users,
        )

    cur.execute("SELECT COUNT(*) FROM assessments")
    if _scalar_count(cur.fetchone()) == 0:
        seed_sample_research_data(cur)

    conn.commit()
    conn.close()


def fetch_persistent_corpus_samples() -> list:
    try:
        conn = get_connection()
        cur = conn.cursor()
        cur.execute("SELECT id, text, label, label_name, category FROM corpus_samples ORDER BY id ASC")
        rows = cur.fetchall()
        conn.close()
        return [dict(r) for r in rows]
    except Exception:
        return []


def insert_persistent_corpus_sample(text: str, category: str) -> None:
    conn = get_connection()
    cur = conn.cursor()
    cur.execute(
        """
        INSERT INTO corpus_samples (text, label, label_name, category, created_at)
        VALUES (?, 1, 'phishing', ?, ?)
        """,
        (text, category, datetime.now().strftime("%Y-%m-%d %H:%M")),
    )
    conn.commit()
    conn.close()

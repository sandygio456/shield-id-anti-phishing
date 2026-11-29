import io
import re
import time
import json
import secrets
from collections import defaultdict
from datetime import datetime
from typing import List, Dict, Optional
from fastapi import FastAPI, HTTPException, Header, UploadFile, File, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from PIL import Image

try:
    import pytesseract
except ImportError:
    pytesseract = None

from database import (
    init_db,
    get_connection,
    hash_password,
    verify_password,
    seed_sample_research_data,
    is_postgres,
)
from evaluate_model import (
    train_and_evaluate,
    append_to_corpus,
    compute_heuristic_score,
    compute_hybrid_score,
)

app = FastAPI(
    title="SHIELD.ID Full-Stack API v7 (PostgreSQL/SQLite + Punycode + QR + RBAC + Active Learning NLP)",
    version="7.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

model_bundle = train_and_evaluate()
vectorizer = model_bundle["vectorizer"]
classifier = model_bundle["classifier"]
evaluation_report = model_bundle["report"]

_RATE_BUCKET: Dict[str, List[float]] = defaultdict(list)
RATE_LIMIT_MAX = 40
RATE_LIMIT_WINDOW = 60.0


def enforce_rate_limit(request: Request) -> None:
    client_ip = request.client.host if request.client else "unknown"
    now = time.time()
    recent = [ts for ts in _RATE_BUCKET[client_ip] if now - ts < RATE_LIMIT_WINDOW]
    if len(recent) >= RATE_LIMIT_MAX:
        raise HTTPException(
            status_code=429,
            detail="Terlalu banyak permintaan dalam 1 menit. Silakan tunggu beberapa saat.",
        )
    recent.append(now)
    _RATE_BUCKET[client_ip] = recent


def reload_nlp_model() -> Dict:
    global vectorizer, classifier, evaluation_report
    bundle = train_and_evaluate()
    vectorizer = bundle["vectorizer"]
    classifier = bundle["classifier"]
    evaluation_report = bundle["report"]
    return evaluation_report


@app.on_event("startup")
def on_startup():
    init_db()
    reload_nlp_model()


TRIGGER_WORDS = [
    "apk", "undangan", "resi", "paket", "blokir", "rekening",
    "tarif", "verifikasi", "hadiah", "selamat", "mendesak",
    "segera", "pin", "otp", "klik", "mutasi", "bansos"
]


class LoginRequest(BaseModel):
    email: str
    password: str


class ChangePasswordRequest(BaseModel):
    currentPassword: str
    newPassword: str


class ResetDataRequest(BaseModel):
    adminPassword: str
    reseedDemo: bool = False


class ScanRequest(BaseModel):
    text: str
    source: Optional[str] = "text"


class AssessmentCreate(BaseModel):
    respondentCode: Optional[str] = "RSP-000"
    respondentName: str
    partnerGroup: str
    phase: str
    scorePercentage: float
    correctCount: int
    totalQuestions: int
    avgResponseSec: float


class ReportCreate(BaseModel):
    reporterName: str
    partnerGroup: str
    rawContent: str
    suspectedCategory: str


class ReportModerate(BaseModel):
    status: str
    validatorNotes: str


class SusCreate(BaseModel):
    respondentCode: Optional[str] = "RSP-000"
    respondentName: str
    partnerGroup: str
    answers: List[int]
    susScore: float
    gradeLabel: str


def verify_staff_token(authorization: Optional[str]) -> Dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token autentikasi staf diperlukan.")
    token = authorization.replace("Bearer ", "").strip()
    conn = get_connection()
    cur = conn.cursor()
    cur.execute(
        """
        SELECT u.id, u.full_name, u.email, u.role, u.password_hash
        FROM sessions s
        JOIN users u ON s.user_id = u.id
        WHERE s.token = ?
        """,
        (token,),
    )
    row = cur.fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=401, detail="Sesi tidak valid atau telah berakhir.")
    return dict(row)


def run_hybrid_analysis(raw_text: str, source: str = "text") -> Dict:
    h_res = compute_heuristic_score(raw_text, resolve_redirects=True)
    h_score = h_res["heuristic_score"]
    urls = h_res["urls"]

    vec = vectorizer.transform([raw_text])
    nlp_prob = float(classifier.predict_proba(vec)[0][1])
    nlp_score = round(nlp_prob * 100, 2)

    final_score = compute_hybrid_score(h_score, nlp_score, h_res["critical_override"])

    if final_score >= 70:
        risk_level = "berbahaya"
    elif final_score >= 35:
        risk_level = "waspada"
    else:
        risk_level = "aman"

    lower_text = raw_text.lower()
    if risk_level == "aman":
        scam_type = "Pesan Normal / Informatif"
    elif re.search(r"apk|undangan|resi|paket", lower_text):
        scam_type = "Modus Distribusi Malware (.APK)"
    elif re.search(r"blokir|tarif|rekening|mutasi", lower_text):
        scam_type = "Modus Pemalsuan Layanan Perbankan"
    else:
        scam_type = "Rekayasa Sosial / Tautan Mencurigakan"

    highlighted = [
        w for w in TRIGGER_WORDS if re.search(rf"\b{re.escape(w)}\b", lower_text)
    ]

    flags = h_res["flags"]
    if not flags and risk_level == "aman":
        flags = ["Tidak ditemukan pola tautan berbahaya maupun kata kunci tekanan psikologis."]

    conn = get_connection()
    cur = conn.cursor()
    cur.execute(
        """
        INSERT INTO scan_logs (input_source, input_text, heuristic_score, nlp_score, final_score, risk_level, predicted_scam_type, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            source,
            raw_text,
            h_score,
            nlp_score,
            final_score,
            risk_level,
            scam_type,
            datetime.now().strftime("%Y-%m-%d %H:%M"),
        ),
    )
    conn.commit()
    conn.close()

    return {
        "extracted_urls": urls,
        "heuristic_score": h_score,
        "nlp_score": nlp_score,
        "final_score": final_score,
        "risk_level": risk_level,
        "predicted_scam_type": scam_type,
        "explanation_flags": flags,
        "highlighted_keywords": highlighted,
    }


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "version": "7.0.0",
        "database_driver": "postgresql" if is_postgres() else "sqlite",
    }


@app.get("/api/model-metrics")
def get_model_metrics():
    return evaluation_report


@app.get("/api/scan-logs")
def list_scan_logs(limit: int = 50):
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("SELECT * FROM scan_logs ORDER BY id DESC LIMIT ?", (limit,))
    rows = cur.fetchall()
    conn.close()
    return [
        {
            "id": str(r["id"]),
            "inputSource": r["input_source"],
            "inputText": r["input_text"],
            "heuristicScore": r["heuristic_score"],
            "nlpScore": r["nlp_score"],
            "finalScore": r["final_score"],
            "riskLevel": r["risk_level"],
            "predictedScamType": r["predicted_scam_type"],
            "createdAt": r["created_at"],
        }
        for r in rows
    ]


@app.post("/api/retrain-model")
def trigger_retrain(authorization: Optional[str] = Header(default=None)):
    staff = verify_staff_token(authorization)
    if staff["role"] not in ("validator", "admin"):
        raise HTTPException(status_code=403, detail="Hak akses ditolak.")
    updated_report = reload_nlp_model()
    return {
        "retrained": True,
        "triggeredBy": staff["full_name"],
        "report": updated_report,
    }


@app.post("/api/auth/login")
def login_staff(payload: LoginRequest):
    conn = get_connection()
    cur = conn.cursor()
    cur.execute(
        "SELECT id, full_name, email, password_hash, role FROM users WHERE email = ?",
        (payload.email.strip().lower(),),
    )
    user = cur.fetchone()
    if not user or not verify_password(payload.password, user["password_hash"]):
        conn.close()
        raise HTTPException(status_code=401, detail="Email atau kata sandi staf salah.")

    token = secrets.token_hex(24)
    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    cur.execute(
        "INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)",
        (token, user["id"], now),
    )
    conn.commit()
    conn.close()

    return {
        "token": token,
        "user": {
            "id": user["id"],
            "fullName": user["full_name"],
            "email": user["email"],
            "role": user["role"],
        },
    }


@app.post("/api/auth/change-password")
def change_staff_password(
    payload: ChangePasswordRequest,
    authorization: Optional[str] = Header(default=None),
):
    staff = verify_staff_token(authorization)
    if len(payload.newPassword.strip()) < 6:
        raise HTTPException(status_code=400, detail="Kata sandi baru minimal 6 karakter.")
    if not verify_password(payload.currentPassword, staff["password_hash"]):
        raise HTTPException(status_code=400, detail="Kata sandi saat ini tidak cocok.")

    new_hash = hash_password(payload.newPassword.strip())
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("UPDATE users SET password_hash = ? WHERE id = ?", (new_hash, staff["id"]))
    conn.commit()
    conn.close()
    return {"updated": True}


@app.post("/api/admin/reset-trial-data")
def reset_trial_data(
    payload: ResetDataRequest,
    authorization: Optional[str] = Header(default=None),
):
    staff = verify_staff_token(authorization)
    if staff["role"] != "admin":
        raise HTTPException(status_code=403, detail="Hanya Administrator yang dapat mereset data.")
    if not verify_password(payload.adminPassword, staff["password_hash"]):
        raise HTTPException(status_code=401, detail="Konfirmasi kata sandi Administrator salah.")

    conn = get_connection()
    cur = conn.cursor()
    cur.execute("DELETE FROM assessments")
    cur.execute("DELETE FROM sus_submissions")
    cur.execute("DELETE FROM scan_logs")
    cur.execute("DELETE FROM phishing_reports")

    if payload.reseedDemo:
        seed_sample_research_data(cur)

    conn.commit()
    conn.close()
    return {"reset": True, "reseeded": payload.reseedDemo}


@app.post("/api/scan")
def scan_message(payload: ScanRequest, request: Request):
    enforce_rate_limit(request)
    return run_hybrid_analysis(payload.text, source=payload.source or "text")


@app.post("/api/scan-image")
async def scan_screenshot(request: Request, file: UploadFile = File(...)):
    enforce_rate_limit(request)
    contents = await file.read()
    try:
        img = Image.open(io.BytesIO(contents))
    except Exception:
        raise HTTPException(status_code=400, detail="Berkas gambar tidak valid.")

    if pytesseract is None:
        raise HTTPException(
            status_code=501,
            detail="Engine OCR server belum terpasang; gunakan OCR/QR klien browser.",
        )

    try:
        extracted_text = pytesseract.image_to_string(img, lang="ind+eng").strip()
    except Exception:
        try:
            extracted_text = pytesseract.image_to_string(img).strip()
        except Exception as exc:
            raise HTTPException(
                status_code=501,
                detail=f"Binary Tesseract OS tidak ditemukan ({exc}); gunakan OCR/QR klien browser.",
            )

    if not extracted_text:
        raise HTTPException(status_code=422, detail="Teks tidak terbaca pada gambar tangkapan layar.")

    analysis = run_hybrid_analysis(extracted_text, source="ocr_server")
    return {
        "extracted_text": extracted_text,
        "analysis": analysis,
    }


@app.get("/api/assessments")
def list_assessments():
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("SELECT * FROM assessments ORDER BY id DESC")
    rows = cur.fetchall()
    conn.close()
    return [
        {
            "id": str(r["id"]),
            "respondentCode": r["respondent_code"] or "RSP-000",
            "respondentName": r["respondent_name"],
            "partnerGroup": r["partner_group"],
            "phase": r["phase"],
            "scorePercentage": r["score_percentage"],
            "correctCount": r["correct_count"],
            "totalQuestions": r["total_questions"],
            "avgResponseSec": r["avg_response_sec"],
            "completedAt": r["completed_at"],
        }
        for r in rows
    ]


@app.post("/api/assessments")
def create_assessment(payload: AssessmentCreate):
    conn = get_connection()
    cur = conn.cursor()
    now = datetime.now().strftime("%Y-%m-%d %H:%M")
    clean_code = (payload.respondentCode or "RSP-000").strip().upper()

    # Cegah duplikasi data pada fase yang sama untuk kode responden yang sama
    cur.execute(
        "SELECT id FROM assessments WHERE UPPER(respondent_code) = ? AND phase = ?",
        (clean_code, payload.phase),
    )
    existing = cur.fetchone()
    if existing:
        conn.close()
        raise HTTPException(
            status_code=409,
            detail=f"Kode responden {clean_code} sudah menyelesaikan sesi {payload.phase}. Gunakan kode baru atau lanjut ke tahap berikutnya.",
        )

    cur.execute(
        """
        INSERT INTO assessments
        (respondent_code, respondent_name, partner_group, phase, score_percentage, correct_count, total_questions, avg_response_sec, completed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            clean_code,
            payload.respondentName,
            payload.partnerGroup,
            payload.phase,
            payload.scorePercentage,
            payload.correctCount,
            payload.totalQuestions,
            payload.avgResponseSec,
            now,
        ),
    )
    new_id = cur.lastrowid
    conn.commit()
    conn.close()
    return {"id": str(new_id), "respondentCode": clean_code, "completedAt": now}


@app.get("/api/reports")
def list_reports():
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("SELECT * FROM phishing_reports ORDER BY id DESC")
    rows = cur.fetchall()
    conn.close()
    return [
        {
            "id": str(r["id"]),
            "reporterName": r["reporter_name"],
            "partnerGroup": r["partner_group"],
            "rawContent": r["raw_content"],
            "suspectedCategory": r["suspected_category"],
            "status": r["status"],
            "validatorNotes": r["validator_notes"] or "",
            "validatedBy": r["validated_by"] or "",
            "promotedToCorpus": bool(r["promoted_to_corpus"]),
            "createdAt": r["created_at"],
        }
        for r in rows
    ]


@app.post("/api/reports")
def create_report(payload: ReportCreate, request: Request):
    enforce_rate_limit(request)
    conn = get_connection()
    cur = conn.cursor()
    now = datetime.now().strftime("%Y-%m-%d %H:%M")
    cur.execute(
        """
        INSERT INTO phishing_reports
        (reporter_name, partner_group, raw_content, suspected_category, status, validator_notes, validated_by, promoted_to_corpus, created_at)
        VALUES (?, ?, ?, ?, 'pending', '', '', 0, ?)
        """,
        (
            payload.reporterName,
            payload.partnerGroup,
            payload.rawContent,
            payload.suspectedCategory,
            now,
        ),
    )
    new_id = cur.lastrowid
    conn.commit()
    conn.close()
    return {"id": str(new_id), "createdAt": now}


@app.patch("/api/reports/{report_id}")
def moderate_report(
    report_id: int,
    payload: ReportModerate,
    authorization: Optional[str] = Header(default=None),
):
    staff = verify_staff_token(authorization)
    if staff["role"] not in ("validator", "admin"):
        raise HTTPException(status_code=403, detail="Hak akses ditolak.")

    conn = get_connection()
    cur = conn.cursor()
    cur.execute(
        """
        UPDATE phishing_reports
        SET status = ?, validator_notes = ?, validated_by = ?
        WHERE id = ?
        """,
        (payload.status, payload.validatorNotes, staff["full_name"], report_id),
    )
    if cur.rowcount == 0:
        conn.close()
        raise HTTPException(status_code=404, detail="Laporan tidak ditemukan.")
    conn.commit()
    conn.close()
    return {"updated": True, "validatedBy": staff["full_name"]}


@app.post("/api/reports/{report_id}/promote")
def promote_report_to_corpus(
    report_id: int,
    authorization: Optional[str] = Header(default=None),
):
    staff = verify_staff_token(authorization)
    if staff["role"] not in ("validator", "admin"):
        raise HTTPException(status_code=403, detail="Hak akses ditolak.")

    conn = get_connection()
    cur = conn.cursor()
    cur.execute("SELECT * FROM phishing_reports WHERE id = ?", (report_id,))
    row = cur.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Laporan tidak ditemukan.")

    added = append_to_corpus(row["raw_content"], row["suspected_category"])
    cur.execute(
        """
        UPDATE phishing_reports
        SET status = 'verified_phishing',
            promoted_to_corpus = 1,
            validated_by = CASE WHEN validated_by = '' THEN ? ELSE validated_by END
        WHERE id = ?
        """,
        (staff["full_name"], report_id),
    )
    conn.commit()
    conn.close()

    updated_report = reload_nlp_model()
    return {
        "promoted": True,
        "addedNewRow": added,
        "report": updated_report,
    }


@app.get("/api/sus")
def list_sus():
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("SELECT * FROM sus_submissions ORDER BY id DESC")
    rows = cur.fetchall()
    conn.close()
    return [
        {
            "id": str(r["id"]),
            "respondentCode": r["respondent_code"] or "RSP-000",
            "respondentName": r["respondent_name"],
            "partnerGroup": r["partner_group"],
            "answers": json.loads(r["answers_json"]),
            "susScore": r["sus_score"],
            "gradeLabel": r["grade_label"],
            "submittedAt": r["submitted_at"],
        }
        for r in rows
    ]


@app.post("/api/sus")
def create_sus(payload: SusCreate):
    conn = get_connection()
    cur = conn.cursor()
    now = datetime.now().strftime("%Y-%m-%d %H:%M")
    clean_code = (payload.respondentCode or "RSP-000").strip().upper()

    cur.execute(
        "SELECT id FROM sus_submissions WHERE UPPER(respondent_code) = ?",
        (clean_code,),
    )
    if cur.fetchone():
        conn.close()
        raise HTTPException(
            status_code=409,
            detail=f"Kode responden {clean_code} sudah mengisi kuesioner SUS sebelumnya.",
        )

    cur.execute(
        """
        INSERT INTO sus_submissions
        (respondent_code, respondent_name, partner_group, answers_json, sus_score, grade_label, submitted_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            clean_code,
            payload.respondentName,
            payload.partnerGroup,
            json.dumps(payload.answers),
            payload.susScore,
            payload.gradeLabel,
            now,
        ),
    )
    new_id = cur.lastrowid
    conn.commit()
    conn.close()
    return {"id": str(new_id), "respondentCode": clean_code, "submittedAt": now}

import os
import csv
import json
import re
import socket
import ipaddress
import urllib.request
import urllib.parse
from typing import Dict, Optional
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    confusion_matrix,
)

from database import fetch_persistent_corpus_samples, insert_persistent_corpus_sample

DATASET_PATH = os.path.join(os.path.dirname(__file__), "dataset", "phishing_corpus_id.csv")
REPORT_JSON_PATH = os.path.join(os.path.dirname(__file__), "evaluation_report.json")

SUSPICIOUS_TLDS = (".xyz", ".top", ".click", ".icu", ".vip", ".loan")
SHORTENERS = ("bit.ly", "tinyurl.com", "is.gd", "cutt.ly", "rb.gy", "s.id")
PROTECTED_DOMAINS = [
    "bca.co.id",
    "bri.co.id",
    "bankmandiri.co.id",
    "bni.co.id",
    "jne.co.id",
    "dana.id",
    "ovo.id",
    "gopay.co.id",
    "shopee.co.id",
    "pln.co.id",
    "bpjs-kesehatan.go.id",
    "pajak.go.id",
    "kemensos.go.id",
    "polri.go.id",
]
KEYWORDS_ONLY_LIST = ["apk", "blokir", "otp", "pin", "hadiah", "tarif", "bansos", "verifikasi"]


def levenshtein_distance(s1: str, s2: str) -> int:
    if len(s1) < len(s2):
        return levenshtein_distance(s2, s1)
    if len(s2) == 0:
        return len(s1)
    previous_row = range(len(s2) + 1)
    for i, c1 in enumerate(s1):
        current_row = [i + 1]
        for j, c2 in enumerate(s2):
            insertions = previous_row[j + 1] + 1
            deletions = current_row[j] + 1
            substitutions = previous_row[j] + (c1 != c2)
            current_row.append(min(insertions, deletions, substitutions))
        previous_row = current_row
    return previous_row[-1]


def _is_public_hostname(hostname: str) -> bool:
    try:
        infos = socket.getaddrinfo(hostname, None)
        for info in infos:
            ip_str = info[4][0]
            ip_obj = ipaddress.ip_address(ip_str)
            if (
                ip_obj.is_private
                or ip_obj.is_loopback
                or ip_obj.is_link_local
                or ip_obj.is_reserved
                or ip_obj.is_multicast
            ):
                return False
        return True
    except Exception:
        return False


class _NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def resolve_short_url(url: str, max_hops: int = 3) -> Optional[str]:
    """Melacak tujuan akhir URL pemendek secara aman via HTTP HEAD tanpa mengunduh payload."""
    current = url
    opener = urllib.request.build_opener(_NoRedirectHandler)
    for _ in range(max_hops):
        parsed = urllib.parse.urlparse(current)
        if parsed.scheme not in ("http", "https") or not parsed.hostname:
            break
        if not _is_public_hostname(parsed.hostname):
            break
        try:
            req = urllib.request.Request(
                current,
                method="HEAD",
                headers={"User-Agent": "SHIELD-ID-SafeInspector/7.0"},
            )
            with opener.open(req, timeout=2.0) as resp:
                loc = resp.headers.get("Location")
                if loc:
                    current = urllib.parse.urljoin(current, loc)
                else:
                    break
        except urllib.error.HTTPError as err:
            loc = err.headers.get("Location") if err.headers else None
            if loc and err.code in (301, 302, 303, 307, 308):
                current = urllib.parse.urljoin(current, loc)
            else:
                break
        except Exception:
            break
    return current if current != url else None


def _inspect_single_url(url: str, resolve_redirects: bool = False) -> Dict:
    score = 0.0
    flags = []
    critical = False
    clean_url = url.lower()

    if clean_url.startswith("http://"):
        score += 25.0
        flags.append(f"Tautan menggunakan protokol HTTP tidak terenkripsi: {url}")

    domain_match = re.search(r"https?://([^/]+)", url)
    if domain_match:
        raw_domain = domain_match.group(1)
        domain = raw_domain.lower()

        # Deteksi IDN Punycode Homograph (karakter Unicode mirip Latin)
        try:
            punycode_domain = raw_domain.encode("idna").decode("ascii").lower()
            if punycode_domain.startswith("xn--") or ".xn--" in punycode_domain:
                score += 65.0
                critical = True
                flags.append(
                    f"Terdeteksi domain IDN Homograph ({raw_domain} -> {punycode_domain}) yang menyamarkan karakter Unicode."
                )
        except Exception:
            pass

        if any(short in domain for short in SHORTENERS):
            score += 25.0
            flags.append(f"Menggunakan pemendek tautan yang menyembunyikan tujuan asli ({domain}).")
            if resolve_redirects:
                resolved = resolve_short_url(url)
                if resolved:
                    flags.append(f"Hasil pelacakan redirect shortlink mengarah ke: {resolved}")
                    nested = _inspect_single_url(resolved, resolve_redirects=False)
                    score += nested["score"]
                    flags.extend(nested["flags"])
                    critical = critical or nested["critical"]

        if domain.endswith(SUSPICIOUS_TLDS):
            score += 25.0
            flags.append(f"Domain menggunakan ekstensi TLD berisiko tinggi ({domain}).")

        for official in PROTECTED_DOMAINS:
            dist = levenshtein_distance(domain, official)
            if 1 <= dist <= 2:
                score += 50.0
                critical = True
                flags.append(
                    f"Domain '{domain}' sangat mirip dengan domain resmi '{official}' (indikasi typosquatting)."
                )

    return {"score": score, "flags": flags, "critical": critical}


def compute_heuristic_score(text: str, resolve_redirects: bool = False) -> Dict:
    normalized = re.sub(r"\[dot\]|\(dot\)|\[\.\]", ".", text, flags=re.IGNORECASE)
    urls = re.findall(r"https?://[^\s]+", normalized)
    score = 0.0
    flags = []
    critical_override = False

    if re.search(r"\.(pdf|doc|docx|jpg|jpeg|png|xls|xlsx)\.(apk|exe|bat|scr)\b", normalized.lower()):
        score += 95.0
        critical_override = True
        flags.append(
            "Terdeteksi teknik kamuflase ekstensi ganda (mis. .pdf.apk / .jpg.exe) untuk menipu pengguna."
        )
    elif re.search(r"\.(apk|exe|bat|scr)\b", normalized.lower()):
        score += 85.0
        critical_override = True
        flags.append("Terdeteksi penyebutan atau tautan berkas instalasi berbahaya (.apk/.exe).")

    for url in urls:
        u_res = _inspect_single_url(url, resolve_redirects=resolve_redirects)
        score += u_res["score"]
        flags.extend(u_res["flags"])
        critical_override = critical_override or u_res["critical"]

    return {
        "urls": urls,
        "heuristic_score": min(score, 100.0),
        "flags": list(dict.fromkeys(flags)),
        "critical_override": critical_override,
    }


def compute_hybrid_score(heuristic_score: float, nlp_score: float, critical_override: bool) -> float:
    if heuristic_score > 0:
        blended = (0.40 * heuristic_score) + (0.60 * nlp_score)
        final_score = max(nlp_score, blended)
    else:
        final_score = nlp_score

    if critical_override and final_score < 85.0:
        final_score = 85.0

    return round(min(final_score, 100.0), 2)


def load_corpus():
    rows = []
    seen_texts = set()
    with open(DATASET_PATH, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            clean = row["text"].strip()
            seen_texts.add(clean.lower())
            rows.append(
                {
                    "id": int(row["id"]),
                    "text": clean,
                    "label": int(row["label"]),
                    "label_name": row["label_name"],
                    "category": row["category"],
                }
            )

    # Gabungkan sampel persisten dari database (PostgreSQL / SQLite)
    db_samples = fetch_persistent_corpus_samples()
    next_id = max((r["id"] for r in rows), default=0) + 1
    for item in db_samples:
        clean = item["text"].strip()
        if clean.lower() not in seen_texts:
            seen_texts.add(clean.lower())
            rows.append(
                {
                    "id": next_id,
                    "text": clean,
                    "label": int(item["label"]),
                    "label_name": item["label_name"],
                    "category": item["category"],
                }
            )
            next_id += 1
    return rows


def append_to_corpus(text: str, category: str) -> bool:
    clean_text = " ".join(text.strip().split())
    rows = load_corpus()
    if any(r["text"].lower() == clean_text.lower() for r in rows):
        return False

    next_id = max((r["id"] for r in rows), default=0) + 1
    try:
        with open(DATASET_PATH, "a", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=["id", "text", "label", "label_name", "category"])
            writer.writerow(
                {
                    "id": next_id,
                    "text": clean_text,
                    "label": 1,
                    "label_name": "phishing",
                    "category": category or "Laporan Terverifikasi",
                }
            )
    except Exception:
        pass

    try:
        insert_persistent_corpus_sample(clean_text, category or "Laporan Terverifikasi")
    except Exception:
        pass

    return True


def train_and_evaluate() -> Dict:
    rows = load_corpus()
    texts = [r["text"] for r in rows]
    labels = [r["label"] for r in rows]

    X_train_raw, X_test_raw, y_train, y_test = train_test_split(
        texts, labels, test_size=0.25, random_state=42, stratify=labels
    )

    vectorizer = TfidfVectorizer(ngram_range=(1, 2), lowercase=True)
    X_train = vectorizer.fit_transform(X_train_raw)
    X_test = vectorizer.transform(X_test_raw)

    classifier = LogisticRegression(max_iter=1000)
    classifier.fit(X_train, y_train)

    y_pred_kw = [
        1 if any(re.search(rf"\b{kw}\b", t.lower()) for kw in KEYWORDS_ONLY_LIST) else 0
        for t in X_test_raw
    ]

    y_pred_nlp = classifier.predict(X_test).tolist()

    probs = classifier.predict_proba(X_test)[:, 1]
    y_pred_hybrid = []
    for raw_t, prob in zip(X_test_raw, probs):
        h_res = compute_heuristic_score(raw_t, resolve_redirects=False)
        final_sc = compute_hybrid_score(
            h_res["heuristic_score"], float(prob) * 100.0, h_res["critical_override"]
        )
        y_pred_hybrid.append(1 if final_sc >= 50.0 else 0)

    def pack_metrics(y_true, y_pred):
        cm = confusion_matrix(y_true, y_pred)
        tn, fp, fn, tp = cm.ravel()
        return {
            "accuracy": round(accuracy_score(y_true, y_pred) * 100, 2),
            "precision": round(precision_score(y_true, y_pred) * 100, 2),
            "recall": round(recall_score(y_true, y_pred) * 100, 2),
            "f1_score": round(f1_score(y_true, y_pred) * 100, 2),
            "confusion_matrix": {
                "tn": int(tn),
                "fp": int(fp),
                "fn": int(fn),
                "tp": int(tp),
            },
        }

    report = {
        "dataset_summary": {
            "total_samples": len(rows),
            "phishing_samples": sum(1 for r in rows if r["label"] == 1),
            "normal_samples": sum(1 for r in rows if r["label"] == 0),
            "train_size": len(X_train_raw),
            "test_size": len(X_test_raw),
            "split_ratio": "75% Latih / 25% Uji (Stratified)",
        },
        "models": {
            "keyword_baseline": pack_metrics(y_test, y_pred_kw),
            "nlp_only": pack_metrics(y_test, y_pred_nlp),
            "hybrid_engine": pack_metrics(y_test, y_pred_hybrid),
        },
    }

    try:
        with open(REPORT_JSON_PATH, "w", encoding="utf-8") as f:
            json.dump(report, f, indent=2)
    except Exception:
        pass

    return {
        "vectorizer": vectorizer,
        "classifier": classifier,
        "report": report,
    }


if __name__ == "__main__":
    output = train_and_evaluate()
    print("=== LAPORAN EVALUASI ALGORITMA SHIELD.ID v7 (BAB IV) ===")
    print(json.dumps(output["report"], indent=2))

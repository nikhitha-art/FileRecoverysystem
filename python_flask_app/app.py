import os
import re
import shutil
import sqlite3
import uuid
import mimetypes
from datetime import datetime, timezone
from functools import wraps
from pathlib import Path
from flask import Flask, jsonify, render_template, request, send_file, session
from werkzeug.utils import secure_filename

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
STORAGE_DIR = BASE_DIR / "storage"
ACTIVE_DIR = STORAGE_DIR / "active"
BIN_DIR = STORAGE_DIR / "recycle_bin"
DB_PATH = DATA_DIR / "recycle_rescue.db"

DEFAULT_FOLDERS = ["Documents", "Pictures", "Projects", "Downloads", "Desktop"]

app = Flask(__name__)
app.secret_key = os.environ.get("FLASK_SECRET_KEY", "recycle-rescue-local-dev-secret")
app.config["MAX_CONTENT_LENGTH"] = 100 * 1024 * 1024  # 100 MB max upload
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def format_bytes_human(num_bytes: int) -> str:
    if not num_bytes or num_bytes <= 0:
        return "0 B"
    units = ["B", "KB", "MB", "GB", "TB"]
    idx = 0
    val = float(num_bytes)
    while val >= 1024.0 and idx < len(units) - 1:
        val /= 1024.0
        idx += 1
    return f"{int(val)} B" if idx == 0 else f"{val:.2f} {units[idx]}"


def get_db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def ensure_storage_dirs() -> None:
    for directory in (DATA_DIR, STORAGE_DIR, ACTIVE_DIR, BIN_DIR):
        directory.mkdir(parents=True, exist_ok=True)


def sanitize_folder_name(name: str) -> str:
    cleaned = "".join(c for c in name.strip() if c not in '\\/:*?"<>|')
    return cleaned.replace("..", "").strip()


def classify_file(filename: str, mime_type: str) -> str:
    ext = Path(filename).suffix.lower()
    mime = (mime_type or "").lower()
    if mime.startswith("image/") or ext in {".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".bmp"}:
        return "image"
    if mime == "application/pdf" or ext == ".pdf":
        return "pdf"
    if mime.startswith("video/") or ext in {".mp4", ".webm", ".mov", ".avi", ".mkv"}:
        return "video"
    if mime.startswith("text/") or ext in {
        ".txt", ".md", ".csv", ".json", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".log"
    }:
        return "document"
    return "other"


def resolve_storage_path(rel_path: str) -> Path:
    resolved = (STORAGE_DIR / rel_path).resolve()
    if not str(resolved).startswith(str(STORAGE_DIR.resolve())):
        raise ValueError("Invalid storage path.")
    return resolved


def init_db() -> None:
    ensure_storage_dirs()
    with get_db() as conn:
        cols = [r["name"] for r in conn.execute("PRAGMA table_info(users)").fetchall()]
        if cols and "email" not in cols:
            conn.execute("DROP TABLE IF EXISTS sessions")
            conn.execute("DROP TABLE IF EXISTS users")

        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                created_at TEXT NOT NULL,
                last_login_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS folders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT UNIQUE NOT NULL,
                is_default INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS files (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                stored_name TEXT NOT NULL,
                mime_type TEXT NOT NULL,
                extension TEXT NOT NULL,
                category TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                original_folder TEXT NOT NULL,
                current_folder TEXT NOT NULL,
                disk_path TEXT NOT NULL,
                status TEXT NOT NULL CHECK(status IN ('active', 'deleted')),
                created_at TEXT NOT NULL,
                deleted_at TEXT,
                restored_at TEXT,
                restored_folder TEXT
            );

            CREATE TABLE IF NOT EXISTS recovery_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                file_id INTEGER NOT NULL,
                file_name TEXT NOT NULL,
                category TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                original_folder TEXT NOT NULL,
                restored_folder TEXT NOT NULL,
                used_fallback INTEGER NOT NULL DEFAULT 0,
                recovered_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS app_settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            """
        )

        defaults = {
            "storage_quota_mb": "500",
            "auto_warn_percent": "80",
            "default_upload_folder": "Documents",
            "retention_days": "30",
            "total_deleted_all_time": "0",
        }
        for key, val in defaults.items():
            conn.execute(
                "INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)",
                (key, val),
            )

        count = conn.execute("SELECT COUNT(*) FROM folders").fetchone()[0]
        if count == 0:
            now = utc_now_iso()
            for folder in DEFAULT_FOLDERS:
                (ACTIVE_DIR / folder).mkdir(parents=True, exist_ok=True)
                conn.execute(
                    "INSERT OR IGNORE INTO folders (name, is_default, created_at) VALUES (?, 1, ?)",
                    (folder, now),
                )
        else:
            for row in conn.execute("SELECT name FROM folders").fetchall():
                (ACTIVE_DIR / row["name"]).mkdir(parents=True, exist_ok=True)


def get_setting(conn: sqlite3.Connection, key: str, fallback: str) -> str:
    row = conn.execute("SELECT value FROM app_settings WHERE key = ?", (key,)).fetchone()
    return row["value"] if row else fallback


def set_setting(conn: sqlite3.Connection, key: str, value: str) -> None:
    conn.execute(
        """
        INSERT INTO app_settings (key, value) VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
        """,
        (key, value),
    )


def enrich_file(conn: sqlite3.Connection, row: sqlite3.Row) -> dict:
    item = dict(row)
    try:
        abs_path = resolve_storage_path(item["disk_path"])
        item["fileMissingOnDisk"] = not abs_path.exists()
    except ValueError:
        item["fileMissingOnDisk"] = True

    folder_row = conn.execute(
        "SELECT name FROM folders WHERE name = ?", (item["original_folder"],)
    ).fetchone()
    item["originalFolderExists"] = bool(
        folder_row and (ACTIVE_DIR / item["original_folder"]).exists()
    )
    return item


def get_current_user():
    user_id = session.get("user_id")
    if not user_id:
        return None
    with get_db() as conn:
        row = conn.execute(
            "SELECT id, name, email, created_at, last_login_at FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
        return dict(row) if row else None


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_current_user()
        if not user:
            return jsonify({"error": "Authentication required."}), 401
        return fn(*args, **kwargs)

    return wrapper


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/auth/me", methods=["GET"])
def api_auth_me():
    user = get_current_user()
    if not user:
        return jsonify({"authenticated": False, "user": None})
    return jsonify({"authenticated": True, "user": user})


@app.route("/api/auth/login", methods=["POST"])
def api_auth_login():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()

    if len(name) < 2 or len(name) > 80:
        return jsonify({"error": "Please enter your name (2 to 80 characters)."}), 400
    if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", email):
        return jsonify({"error": "Please enter a valid email address."}), 400

    now = utc_now_iso()
    with get_db() as conn:
        existing = conn.execute("SELECT * FROM users WHERE LOWER(email) = ?", (email,)).fetchone()
        if existing:
            conn.execute(
                "UPDATE users SET name = ?, last_login_at = ? WHERE id = ?",
                (name, now, existing["id"]),
            )
            user_id = existing["id"]
        else:
            cur = conn.execute(
                "INSERT INTO users (name, email, created_at, last_login_at) VALUES (?, ?, ?, ?)",
                (name, email, now, now),
            )
            user_id = cur.lastrowid
        user_row = conn.execute(
            "SELECT id, name, email, created_at, last_login_at FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()

    session["user_id"] = user_id
    return jsonify({"authenticated": True, "user": dict(user_row)})


@app.route("/api/auth/logout", methods=["POST"])
def api_auth_logout():
    session.pop("user_id", None)
    return jsonify({"authenticated": False})


@app.route("/api/chat", methods=["POST"])
@login_required
def api_chat():
    data = request.get_json(silent=True) or {}
    query = str(data.get("message", "")).strip()
    if not query:
        return jsonify({"error": "Please enter a message for the file assistant."}), 400

    with get_db() as conn:
        rows = conn.execute("SELECT * FROM files ORDER BY id ASC").fetchall()
        all_files = [enrich_file(conn, r) for r in rows]
        quota_mb = max(10, int(get_setting(conn, "storage_quota_mb", "500")))

    active_bytes = sum(f["size_bytes"] for f in all_files if f["status"] == "active")
    bin_bytes = sum(f["size_bytes"] for f in all_files if f["status"] == "deleted")
    total_bytes = active_bytes + bin_bytes
    quota_bytes = quota_mb * 1024 * 1024
    bin_pct = (bin_bytes / quota_bytes * 100.0) if quota_bytes else 0.0

    q_low = query.lower()
    tokens = [t for t in re.findall(r"[a-z0-9._-]+", q_low) if len(t) > 1]
    stop_words = {
        "where", "is", "the", "file", "files", "my", "how", "much", "storage",
        "occupied", "occupies", "does", "use", "size", "location", "located",
        "find", "search", "all", "what", "are", "in", "of", "and", "or", "for",
        "with", "their", "info", "information", "about", "me", "tell", "show",
    }
    search_terms = [t for t in tokens if t not in stop_words]

    matched = []
    if any(k in q_low for k in ("all files", "every file", "list all", "all my files")):
        matched = list(all_files)
    elif any(k in q_low for k in ("deleted", "recycle bin", "restore", "recoverable")) and not search_terms:
        matched = [f for f in all_files if f["status"] == "deleted"]
    elif "active" in q_low and not search_terms:
        matched = [f for f in all_files if f["status"] == "active"]
    else:
        for f in all_files:
            haystack = " ".join([
                f["name"].lower(),
                f["category"].lower(),
                f["extension"].lower(),
                f["current_folder"].lower(),
                f["original_folder"].lower(),
                f["mime_type"].lower(),
                f["status"].lower(),
            ])
            if not search_terms or any(term in haystack for term in search_terms):
                matched.append(f)

    if any(k in q_low for k in ("largest", "biggest", "most storage", "heavy")):
        matched = sorted(all_files, key=lambda x: x["size_bytes"], reverse=True)[:5]

    lines = [
        f"Vault Storage Summary: {len(all_files)} tracked file(s) using {format_bytes_human(total_bytes)} ({total_bytes:,} bytes).",
        f"• Active Vault: {sum(1 for f in all_files if f['status'] == 'active')} file(s) · {format_bytes_human(active_bytes)} ({active_bytes:,} bytes)",
        f"• Recycle Bin: {sum(1 for f in all_files if f['status'] == 'deleted')} file(s) · {format_bytes_human(bin_bytes)} ({bin_bytes:,} bytes) · {bin_pct:.2f}% of {quota_mb} MB quota",
    ]

    if matched:
        lines.append(f"\nMatched {len(matched)} file(s):")
        for f in matched[:12]:
            loc = f"My Files / {f['current_folder']}" if f["status"] == "active" else f"Recycle Bin (from /{f['original_folder']})"
            lines.append(
                f"• {f['name']} — {format_bytes_human(f['size_bytes'])} ({f['size_bytes']:,} bytes) · Location: {loc} · Disk: storage/{f['disk_path']}"
            )
    else:
        lines.append("\nNo files matched your query. Try searching by filename, extension (.pdf, .png), or folder.")

    return jsonify({"reply": "\n".join(lines), "matchedFiles": matched[:12]})


@app.route("/api/dashboard", methods=["GET"])
@login_required
def api_dashboard():
    with get_db() as conn:
        deleted_rows = conn.execute(
            "SELECT * FROM files WHERE status = 'deleted' ORDER BY datetime(deleted_at) DESC"
        ).fetchall()
        active_stats = conn.execute(
            "SELECT COUNT(*) AS c, COALESCE(SUM(size_bytes), 0) AS bytes FROM files WHERE status = 'active'"
        ).fetchone()
        bin_stats = conn.execute(
            "SELECT COUNT(*) AS c, COALESCE(SUM(size_bytes), 0) AS bytes FROM files WHERE status = 'deleted'"
        ).fetchone()
        recovered_count = conn.execute("SELECT COUNT(*) AS c FROM recovery_history").fetchone()["c"]
        cat_rows = conn.execute(
            "SELECT category, COUNT(*) AS count, COALESCE(SUM(size_bytes), 0) AS bytes FROM files WHERE status = 'deleted' GROUP BY category"
        ).fetchall()

        quota_mb = max(10, int(get_setting(conn, "storage_quota_mb", "500")))
        warn_pct = int(get_setting(conn, "auto_warn_percent", "80"))
        total_deleted_all_time = max(
            bin_stats["c"], int(get_setting(conn, "total_deleted_all_time", str(bin_stats["c"])))
        )

        return jsonify({
            "totalDeletedAllTime": total_deleted_all_time,
            "recoverableCount": bin_stats["c"],
            "activeCount": active_stats["c"],
            "recoveredCount": recovered_count,
            "recycleBinBytes": bin_stats["bytes"],
            "activeBytes": active_stats["bytes"],
            "quotaBytes": quota_mb * 1024 * 1024,
            "autoWarnPercent": warn_pct,
            "recentDeleted": [enrich_file(conn, r) for r in deleted_rows[:6]],
            "categoryBreakdown": [dict(r) for r in cat_rows],
        })


@app.route("/api/folders", methods=["GET"])
@login_required
def api_list_folders():
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM folders ORDER BY is_default DESC, name ASC").fetchall()
        folders = []
        for r in rows:
            stats = conn.execute(
                "SELECT COUNT(*) AS c, COALESCE(SUM(size_bytes), 0) AS bytes FROM files WHERE status = 'active' AND current_folder = ?",
                (r["name"],),
            ).fetchone()
            item = dict(r)
            item["activeCount"] = stats["c"]
            item["activeBytes"] = stats["bytes"]
            item["existsOnDisk"] = (ACTIVE_DIR / r["name"]).exists()
            folders.append(item)
        return jsonify(folders)


@app.route("/api/folders", methods=["POST"])
@login_required
def api_create_folder():
    data = request.get_json(silent=True) or {}
    name = sanitize_folder_name(str(data.get("name", "")))
    if not name or name.lower() == "recycle bin":
        return jsonify({"error": "Please enter a valid folder name."}), 400

    with get_db() as conn:
        exists = conn.execute("SELECT id FROM folders WHERE LOWER(name) = LOWER(?)", (name,)).fetchone()
        if exists:
            return jsonify({"error": f'Folder "{name}" already exists.'}), 409

        (ACTIVE_DIR / name).mkdir(parents=True, exist_ok=True)
        now = utc_now_iso()
        cur = conn.execute(
            "INSERT INTO folders (name, is_default, created_at) VALUES (?, 0, ?)",
            (name, now),
        )
        return jsonify({
            "id": cur.lastrowid,
            "name": name,
            "is_default": 0,
            "created_at": now,
            "activeCount": 0,
            "activeBytes": 0,
            "existsOnDisk": True,
        }), 201


@app.route("/api/folders/<folder_name>", methods=["DELETE"])
@login_required
def api_delete_folder(folder_name: str):
    clean = sanitize_folder_name(folder_name)
    if not clean:
        return jsonify({"error": "Invalid folder name."}), 400

    with get_db() as conn:
        active_count = conn.execute(
            "SELECT COUNT(*) FROM files WHERE status = 'active' AND current_folder = ?",
            (clean,),
        ).fetchone()[0]
        if active_count > 0:
            return jsonify({"error": f'Folder "{clean}" still contains {active_count} active file(s).'}), 409

        conn.execute("DELETE FROM folders WHERE name = ?", (clean,))
        disk_dir = ACTIVE_DIR / clean
        if disk_dir.exists():
            shutil.rmtree(disk_dir, ignore_errors=True)
        return jsonify({"deleted": clean})


@app.route("/api/files", methods=["GET"])
@login_required
def api_list_files():
    status = request.args.get("status", "")
    folder = request.args.get("folder", "")
    category = request.args.get("category", "")
    search = request.args.get("search", "").strip().lower()
    sort = request.args.get("sort", "date_desc")

    conditions = []
    params = []

    if status in ("active", "deleted"):
        conditions.append("status = ?")
        params.append(status)
    if folder and folder != "all":
        conditions.append("current_folder = ?")
        params.append(folder)
    if category and category != "all":
        conditions.append("category = ?")
        params.append(category)
    if search:
        conditions.append("(LOWER(name) LIKE ? OR LOWER(original_folder) LIKE ? OR LOWER(extension) LIKE ?)")
        q = f"%{search}%"
        params.extend([q, q, q])

    order_map = {
        "date_asc": "datetime(COALESCE(deleted_at, created_at)) ASC",
        "name_asc": "LOWER(name) ASC",
        "size_desc": "size_bytes DESC",
    }
    order_by = order_map.get(sort, "datetime(COALESCE(deleted_at, created_at)) DESC")
    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""

    with get_db() as conn:
        rows = conn.execute(f"SELECT * FROM files {where_clause} ORDER BY {order_by}", params).fetchall()
        return jsonify([enrich_file(conn, r) for r in rows])


@app.route("/api/files/upload", methods=["POST"])
@login_required
def api_upload_files():
    uploaded = request.files.getlist("files")
    if not uploaded:
        return jsonify({"error": "No files were uploaded."}), 400

    with get_db() as conn:
        default_folder = get_setting(conn, "default_upload_folder", "Documents")
        target_folder = sanitize_folder_name(request.form.get("folder", default_folder)) or "Documents"

        if not conn.execute("SELECT name FROM folders WHERE name = ?", (target_folder,)).fetchone():
            conn.execute(
                "INSERT INTO folders (name, is_default, created_at) VALUES (?, 0, ?)",
                (target_folder, utc_now_iso()),
            )
        (ACTIVE_DIR / target_folder).mkdir(parents=True, exist_ok=True)

        created = []
        now = utc_now_iso()
        for f in uploaded:
            if not f or not f.filename:
                continue
            original_name = Path(f.filename).name
            safe_name = secure_filename(original_name) or f"file_{uuid.uuid4().hex[:8]}"
            stored_name = f"{uuid.uuid4().hex[:8]}_{safe_name}"
            rel_path = f"active/{target_folder}/{stored_name}"
            dest_abs = resolve_storage_path(rel_path)
            f.save(dest_abs)

            size_bytes = dest_abs.stat().st_size
            mime_type = f.mimetype or mimetypes.guess_type(original_name)[0] or "application/octet-stream"
            ext = Path(original_name).suffix.lower() or ".bin"
            category = classify_file(original_name, mime_type)

            cur = conn.execute(
                """
                INSERT INTO files (
                    name, stored_name, mime_type, extension, category, size_bytes,
                    original_folder, current_folder, disk_path, status, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
                """,
                (
                    original_name, stored_name, mime_type, ext, category, size_bytes,
                    target_folder, target_folder, rel_path, now,
                ),
            )
            row = conn.execute("SELECT * FROM files WHERE id = ?", (cur.lastrowid,)).fetchone()
            created.append(enrich_file(conn, row))

        return jsonify({"uploaded": created, "count": len(created)}), 201


@app.route("/api/files/delete", methods=["POST"])
@login_required
def api_delete_to_bin():
    data = request.get_json(silent=True) or {}
    ids = [int(i) for i in data.get("ids", []) if str(i).isdigit()]
    if not ids:
        return jsonify({"error": "No valid file IDs provided."}), 400

    moved = []
    now = utc_now_iso()
    with get_db() as conn:
        for file_id in ids:
            row = conn.execute("SELECT * FROM files WHERE id = ? AND status = 'active'", (file_id,)).fetchone()
            if not row:
                continue

            src_abs = resolve_storage_path(row["disk_path"])
            new_rel = f"recycle_bin/{row['stored_name']}"
            dest_abs = resolve_storage_path(new_rel)
            dest_abs.parent.mkdir(parents=True, exist_ok=True)
            if src_abs.exists():
                shutil.move(str(src_abs), str(dest_abs))

            conn.execute(
                "UPDATE files SET status = 'deleted', current_folder = 'Recycle Bin', disk_path = ?, deleted_at = ? WHERE id = ?",
                (new_rel, now, file_id),
            )
            updated = conn.execute("SELECT * FROM files WHERE id = ?", (file_id,)).fetchone()
            moved.append(enrich_file(conn, updated))

        prev_total = int(get_setting(conn, "total_deleted_all_time", "0"))
        set_setting(conn, "total_deleted_all_time", str(prev_total + len(moved)))

    return jsonify({"moved": moved, "message": f"Moved {len(moved)} file(s) to the Recycle Bin."})


@app.route("/api/files/restore", methods=["POST"])
@login_required
def api_restore_files():
    data = request.get_json(silent=True) or {}
    ids = [int(i) for i in data.get("ids", []) if str(i).isdigit()]
    target_folder = sanitize_folder_name(str(data.get("targetFolder", "")))
    if not ids:
        return jsonify({"error": "No valid file IDs provided."}), 400

    with get_db() as conn:
        files_to_restore = []
        for file_id in ids:
            row = conn.execute("SELECT * FROM files WHERE id = ? AND status = 'deleted'", (file_id,)).fetchone()
            if row:
                files_to_restore.append(row)

        if not files_to_restore:
            return jsonify({"error": "Selected files were not found in the Recycle Bin."}), 404

        if not target_folder:
            missing_folder_files = []
            for r in files_to_restore:
                folder_exists = conn.execute(
                    "SELECT name FROM folders WHERE name = ?", (r["original_folder"],)
                ).fetchone()
                if not folder_exists or not (ACTIVE_DIR / r["original_folder"]).exists():
                    missing_folder_files.append(r)

            if missing_folder_files:
                missing_folders = sorted({r["original_folder"] for r in missing_folder_files})
                return jsonify({
                    "restored": [],
                    "needsDestination": {
                        "fileIds": [r["id"] for r in files_to_restore],
                        "missingFolders": missing_folders,
                        "files": [enrich_file(conn, r) for r in missing_folder_files],
                    },
                    "message": "Original folder is unavailable. Choose a new destination.",
                })

        now = utc_now_iso()
        if target_folder:
            if not conn.execute("SELECT name FROM folders WHERE name = ?", (target_folder,)).fetchone():
                conn.execute(
                    "INSERT INTO folders (name, is_default, created_at) VALUES (?, 0, ?)",
                    (target_folder, now),
                )
            (ACTIVE_DIR / target_folder).mkdir(parents=True, exist_ok=True)

        restored = []
        for r in files_to_restore:
            dest_folder = target_folder or r["original_folder"]
            used_fallback = 1 if dest_folder != r["original_folder"] else 0

            src_abs = resolve_storage_path(r["disk_path"])
            if not src_abs.exists():
                continue

            new_rel = f"active/{dest_folder}/{r['stored_name']}"
            dest_abs = resolve_storage_path(new_rel)
            dest_abs.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(str(src_abs), str(dest_abs))

            conn.execute(
                """
                UPDATE files
                SET status = 'active', current_folder = ?, disk_path = ?, restored_at = ?, restored_folder = ?
                WHERE id = ?
                """,
                (dest_folder, new_rel, now, dest_folder, r["id"]),
            )
            conn.execute(
                """
                INSERT INTO recovery_history (
                    file_id, file_name, category, size_bytes, original_folder, restored_folder, used_fallback, recovered_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (r["id"], r["name"], r["category"], r["size_bytes"], r["original_folder"], dest_folder, used_fallback, now),
            )
            updated = conn.execute("SELECT * FROM files WHERE id = ?", (r["id"],)).fetchone()
            restored.append(enrich_file(conn, updated))

        if not restored:
            return jsonify({"error": "Physical file binary missing from local storage."}), 404

        return jsonify({
            "restored": restored,
            "message": f"Successfully restored {len(restored)} file(s).",
        })


@app.route("/api/files/permanent-delete", methods=["POST"])
@login_required
def api_permanent_delete():
    data = request.get_json(silent=True) or {}
    ids = [int(i) for i in data.get("ids", []) if str(i).isdigit()]
    if not ids:
        return jsonify({"error": "No valid file IDs provided."}), 400

    deleted_count = 0
    with get_db() as conn:
        for file_id in ids:
            row = conn.execute("SELECT * FROM files WHERE id = ?", (file_id,)).fetchone()
            if not row:
                continue
            abs_path = resolve_storage_path(row["disk_path"])
            if abs_path.exists():
                abs_path.unlink()
            conn.execute("DELETE FROM files WHERE id = ?", (file_id,))
            deleted_count += 1

    return jsonify({"deletedCount": deleted_count, "message": f"Permanently deleted {deleted_count} file(s)."})


@app.route("/api/recycle-bin/empty", methods=["POST"])
@login_required
def api_empty_bin():
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM files WHERE status = 'deleted'").fetchall()
        removed = 0
        for row in rows:
            abs_path = resolve_storage_path(row["disk_path"])
            if abs_path.exists():
                abs_path.unlink()
            removed += 1
        conn.execute("DELETE FROM files WHERE status = 'deleted'")
    return jsonify({"removed": removed, "message": f"Emptied Recycle Bin ({removed} file(s) permanently erased)."})


@app.route("/api/files/<int:file_id>/content", methods=["GET"])
@login_required
def api_file_content(file_id: int):
    with get_db() as conn:
        row = conn.execute("SELECT * FROM files WHERE id = ?", (file_id,)).fetchone()
        if not row:
            return jsonify({"error": "File record not found."}), 404

        abs_path = resolve_storage_path(row["disk_path"])
        if not abs_path.exists():
            return jsonify({"error": "File is missing from local storage."}), 404

        as_attachment = request.args.get("download") == "1"
        return send_file(
            abs_path,
            mimetype=row["mime_type"],
            as_attachment=as_attachment,
            download_name=row["name"],
        )


@app.route("/api/recovered", methods=["GET"])
@login_required
def api_recovered_history():
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM recovery_history ORDER BY datetime(recovered_at) DESC").fetchall()
        results = []
        for r in rows:
            item = dict(r)
            f_row = conn.execute("SELECT status, disk_path FROM files WHERE id = ?", (r["file_id"],)).fetchone()
            item["fileExists"] = bool(f_row and resolve_storage_path(f_row["disk_path"]).exists())
            item["currentStatus"] = f_row["status"] if f_row else None
            results.append(item)
        return jsonify(results)


@app.route("/api/settings", methods=["GET", "PUT"])
@login_required
def api_settings():
    with get_db() as conn:
        if request.method == "PUT":
            data = request.get_json(silent=True) or {}
            for key in ("storage_quota_mb", "auto_warn_percent", "default_upload_folder", "retention_days"):
                if key in data:
                    set_setting(conn, key, str(data[key]))
        rows = conn.execute("SELECT key, value FROM app_settings").fetchall()
        return jsonify({r["key"]: r["value"] for r in rows})


init_db()

if __name__ == "__main__":
    print("Recycle Rescue running at http://127.0.0.1:5000")
    app.run(host="127.0.0.1", port=5000, debug=True)

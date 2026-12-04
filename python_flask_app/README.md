# Recycle Rescue – File Recovery System (Python + Flask + SQLite)

Recycle Rescue is an application-level file recovery and recycle bin manager. It lets you upload files into managed local folders, delete them into an isolated Recycle Bin, preview images/PDFs/documents before restoring, restore files to their original or custom locations, and permanently erase unwanted files.

> **Important Scope Note:** Recycle Rescue is an **application-level recycle bin**. It recovers files that were uploaded into and deleted through this application, and does not claim to recover files permanently deleted from Windows Explorer or external drives.

---

## Folder Structure

```text
python_flask_app/
├── app.py                  # Flask server, SQLite database & local disk operations
├── requirements.txt        # Python dependencies (Flask, Werkzeug)
├── run_windows.bat         # One-click Windows startup script
├── README.md               # Setup & usage instructions
├── data/
│   └── recycle_rescue.db   # SQLite database (auto-created on first run)
├── storage/
│   ├── active/             # Managed folders (Documents, Pictures, Projects, etc.)
│   └── recycle_bin/        # Quarantined deleted files awaiting recovery
├── templates/
│   └── index.html          # Desktop-style HTML interface
└── static/
    ├── css/
    │   └── style.css       # Dark blue & indigo-purple theme
    └── js/
        └── app.js          # Frontend interactions, previews & API calls
```

---

## How to Install & Run on Windows

### Prerequisites
- **Python 3.10 or newer** installed from [python.org](https://www.python.org/downloads/) (check **"Add Python to PATH"** during installation).

### Option A: One-Click Run
1. Open the `python_flask_app` folder in Windows Explorer.
2. Double-click **`run_windows.bat`**.
3. Your browser will open automatically to `http://127.0.0.1:5000`.

### Option B: Command Prompt (Manual)
1. Open **Command Prompt** or **PowerShell** inside the `python_flask_app` folder.
2. *(Optional)* Create and activate a virtual environment:
   ```bat
   python -m venv venv
   venv\Scripts\activate
   ```
3. Install dependencies:
   ```bat
   pip install -r requirements.txt
   ```
4. Start the application:
   ```bat
   python app.py
   ```
5. Open your browser and visit:
   ```text
   http://127.0.0.1:5000
   ```

---

## Features Implemented
- **File Finder Assistant (`Ctrl+J`):** Conversational drawer to locate files across active folders and the Recycle Bin and inspect occupied storage and disk paths.
- **Dashboard:** Total deleted files, recoverable count, Recycle Bin disk usage, and recent deletions.
- **My Files:** Upload real files from your computer into local folders, create/remove folders, preview files, and move files to the Recycle Bin.
- **Recycle Bin:** Search, filter by file type, multi-select checkboxes, restore to original or custom folder, and permanently delete individual files or empty the entire bin.
- **Recovered Files:** Audit log of all restored files with original and target folder paths.
- **File Preview:** Inline preview for Images, PDFs, Videos, and Text/CSV/JSON documents before restoring.
- **Settings:** Configurable quota threshold and default upload folder stored in SQLite.

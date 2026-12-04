let currentView = "dashboard";
let currentFolder = "all";
let foldersCache = [];
let activeFilesCache = [];
let binFilesCache = [];
let pendingRestoreIds = [];
let currentUser = null;

function isLightMode() {
  return document.documentElement.classList.contains("light");
}

function syncThemeButtons() {
  const light = isLightMode();
  document.querySelectorAll(".theme-toggle-btn").forEach((btn) => {
    btn.textContent = light ? "Dark Mode" : "Light Mode";
  });
  const label = document.getElementById("settings-theme-label");
  if (label) {
    label.textContent = `Currently active: ${light ? "Light Mode" : "Dark Mode"}`;
  }
}

function toggleTheme() {
  const nextLight = !isLightMode();
  document.documentElement.classList.toggle("light", nextLight);
  try {
    localStorage.setItem("rr_theme", nextLight ? "light" : "dark");
  } catch (e) {}
  syncThemeButtons();
}

function setAuthenticatedUser(user, notice = "") {
  currentUser = user;
  const loginView = document.getElementById("login-view");
  const appShell = document.getElementById("app-shell");
  const noticeEl = document.getElementById("login-notice");
  const errEl = document.getElementById("login-error");

  if (errEl) errEl.classList.add("hidden");

  if (user) {
    loginView.classList.add("hidden");
    appShell.classList.remove("hidden");
    const initials = String(user.name || "U")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join("") || "U";
    document.getElementById("sidebar-user-initials").textContent = initials;
    document.getElementById("sidebar-user-name").textContent = user.name;
    document.getElementById("sidebar-user-email").textContent = user.email;
    document.getElementById("settings-user-label").textContent = `${user.name} · ${user.email}`;
  } else {
    appShell.classList.add("hidden");
    loginView.classList.remove("hidden");
    if (notice) {
      noticeEl.textContent = notice;
      noticeEl.classList.remove("hidden");
    } else {
      noticeEl.classList.add("hidden");
    }
  }
}

async function logoutUser() {
  try {
    await fetch("/api/auth/logout", { method: "POST" });
  } catch (e) {}
  ["modal-upload", "modal-preview", "modal-dest"].forEach((id) => closeModal(id));
  closeAssistant();
  setAuthenticatedUser(null, "You have been signed out of Recycle Rescue.");
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, idx);
  return `${idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

function formatDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString();
}

function showToast(msg, type = "success") {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.className = `toast ${type}`;
  setTimeout(() => {
    el.className = "toast hidden";
  }, 4000);
}

function openModal(id) {
  document.getElementById(id).classList.remove("hidden");
}

function closeModal(id) {
  document.getElementById(id).classList.add("hidden");
}

function openAssistant() {
  document.getElementById("assistant-drawer").classList.remove("hidden");
  setTimeout(() => document.getElementById("assistant-input").focus(), 50);
}

function closeAssistant() {
  document.getElementById("assistant-drawer").classList.add("hidden");
}

function switchView(view) {
  currentView = view;
  document.querySelectorAll(".view").forEach((el) => el.classList.remove("active"));
  document.getElementById(`view-${view}`).classList.add("active");

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === view);
  });

  const titles = {
    dashboard: "Dashboard",
    "my-files": "My Files",
    "recycle-bin": "Recycle Bin",
    recovered: "Recovered Files",
    settings: "Settings",
  };
  document.getElementById("page-title").textContent = titles[view] || "Dashboard";
  updateTopBarEmptyButton();
}

function updateTopBarEmptyButton() {
  const btn = document.getElementById("btn-empty-bin-top");
  if (currentView === "recycle-bin" && binFilesCache.length > 0) {
    btn.classList.remove("hidden");
  } else {
    btn.classList.add("hidden");
  }
}

async function refreshAll() {
  if (!currentUser) return;
  try {
    const responses = await Promise.all([
      fetch("/api/dashboard"),
      fetch("/api/folders"),
      fetch("/api/files?status=active"),
      fetch("/api/files?status=deleted"),
      fetch("/api/recovered"),
      fetch("/api/settings"),
    ]);

    if (responses.some((r) => r.status === 401)) {
      setAuthenticatedUser(null);
      return;
    }

    const [dash, folders, active, bin, recovered, settings] = await Promise.all(
      responses.map((r) => r.json())
    );

    foldersCache = folders;
    activeFilesCache = active;
    binFilesCache = bin;

    renderDashboard(dash);
    renderFolders(folders);
    renderActiveFiles();
    renderBinFiles();
    renderRecovered(recovered);
    renderSettings(settings, folders);
    updateTopBarEmptyButton();
  } catch (err) {
    showToast("Failed to load data from Flask backend.", "error");
  }
}

function renderDashboard(dash) {
  document.getElementById("kpi-total-deleted").textContent = dash.totalDeletedAllTime;
  document.getElementById("kpi-recoverable").textContent = dash.recoverableCount;
  document.getElementById("kpi-bin-space").textContent = formatBytes(dash.recycleBinBytes);
  document.getElementById("kpi-quota-sub").textContent = `Quota limit ${formatBytes(dash.quotaBytes)}`;
  document.getElementById("kpi-recovered").textContent = dash.recoveredCount;
  document.getElementById("kpi-active-sub").textContent = `${dash.activeCount} active files in vault`;

  document.getElementById("nav-bin-count").textContent = dash.recoverableCount;
  document.getElementById("sidebar-capacity-text").textContent =
    `${formatBytes(dash.recycleBinBytes)} / ${formatBytes(dash.quotaBytes)}`;
  const pct = dash.quotaBytes > 0 ? Math.min(100, (dash.recycleBinBytes / dash.quotaBytes) * 100) : 0;
  document.getElementById("sidebar-capacity-fill").style.width = `${pct}%`;

  const tbody = document.getElementById("recent-deleted-body");
  if (!dash.recentDeleted.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="muted">No deleted files in Recycle Bin.</td></tr>`;
    return;
  }

  tbody.innerHTML = dash.recentDeleted
    .map(
      (f) => `
      <tr>
        <td><button class="btn-link" onclick="previewFile(${f.id})">${escapeHtml(f.name)}</button></td>
        <td>${escapeHtml(f.category)} · ${escapeHtml(f.extension)}</td>
        <td class="mono">/${escapeHtml(f.original_folder)}</td>
        <td class="right mono">${formatBytes(f.size_bytes)}</td>
        <td>${formatDate(f.deleted_at)}</td>
        <td class="right">
          <button class="btn btn-secondary btn-sm" onclick="previewFile(${f.id})">Preview</button>
          <button class="btn btn-success btn-sm" onclick="restoreFiles([${f.id}])">Restore</button>
          <button class="btn btn-danger btn-sm" onclick="permanentDelete([${f.id}])">Delete</button>
        </td>
      </tr>
    `
    )
    .join("");
}

function renderFolders(folders) {
  const container = document.getElementById("folder-chips");
  const allBtn = `<button class="folder-chip ${currentFolder === "all" ? "active" : ""}" onclick="selectFolder('all')">All Folders (${activeFilesCache.length})</button>`;
  const folderBtns = folders
    .map(
      (f) => `
      <button class="folder-chip ${currentFolder === f.name ? "active" : ""}" onclick="selectFolder('${escapeAttr(f.name)}')">
        /${escapeHtml(f.name)} (${f.activeCount})
      </button>
      ${
        currentFolder === f.name && f.activeCount === 0
          ? `<button class="btn btn-danger btn-sm" onclick="deleteFolder('${escapeAttr(f.name)}')">Remove</button>`
          : ""
      }
    `
    )
    .join("");
  container.innerHTML = allBtn + folderBtns;

  const opts = folders
    .map((f) => `<option value="${escapeAttr(f.name)}">/${escapeHtml(f.name)}</option>`)
    .join("");
  document.getElementById("upload-folder-select").innerHTML = opts;
  document.getElementById("dest-folder-select").innerHTML = opts;
}

function selectFolder(folder) {
  currentFolder = folder;
  renderFolders(foldersCache);
  renderActiveFiles();
}

function renderActiveFiles() {
  const q = document.getElementById("active-search").value.trim().toLowerCase();
  const rows = activeFilesCache.filter((f) => {
    if (currentFolder !== "all" && f.current_folder !== currentFolder) return false;
    if (q && !f.name.toLowerCase().includes(q) && !f.current_folder.toLowerCase().includes(q)) return false;
    return true;
  });

  const tbody = document.getElementById("active-files-body");
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="muted">No active files match this view.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows
    .map(
      (f) => `
      <tr>
        <td><input type="checkbox" class="active-cb" value="${f.id}" onchange="updateActiveSelection()" /></td>
        <td><button class="btn-link" onclick="previewFile(${f.id})">${escapeHtml(f.name)}</button></td>
        <td>${escapeHtml(f.category)} · ${escapeHtml(f.extension)}</td>
        <td class="mono">/${escapeHtml(f.current_folder)}</td>
        <td class="right mono">${formatBytes(f.size_bytes)}</td>
        <td>${formatDate(f.created_at)}</td>
        <td class="right">
          <button class="btn btn-secondary btn-sm" onclick="previewFile(${f.id})">Preview</button>
          <button class="btn btn-danger btn-sm" onclick="moveToBin([${f.id}])">Delete</button>
        </td>
      </tr>
    `
    )
    .join("");
}

function renderBinFiles() {
  const q = document.getElementById("bin-search").value.trim().toLowerCase();
  const cat = document.getElementById("bin-category").value;
  const sort = document.getElementById("bin-sort").value;

  let rows = binFilesCache.filter((f) => {
    if (cat !== "all" && f.category !== cat) return false;
    if (q && !f.name.toLowerCase().includes(q) && !f.original_folder.toLowerCase().includes(q)) return false;
    return true;
  });

  rows.sort((a, b) => {
    if (sort === "date_asc") return new Date(a.deleted_at) - new Date(b.deleted_at);
    if (sort === "name_asc") return a.name.localeCompare(b.name);
    if (sort === "size_desc") return b.size_bytes - a.size_bytes;
    return new Date(b.deleted_at) - new Date(a.deleted_at);
  });

  const tbody = document.getElementById("bin-files-body");
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="muted">Recycle Bin is empty.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows
    .map(
      (f) => `
      <tr>
        <td><input type="checkbox" class="bin-cb" value="${f.id}" onchange="updateBinSelection()" /></td>
        <td><button class="btn-link" onclick="previewFile(${f.id})">${escapeHtml(f.name)}</button></td>
        <td>${escapeHtml(f.category)} · ${escapeHtml(f.extension)}</td>
        <td class="mono">/${escapeHtml(f.original_folder)}${f.originalFolderExists ? "" : " (unavailable)"}</td>
        <td class="right mono">${formatBytes(f.size_bytes)}</td>
        <td>${formatDate(f.deleted_at)}</td>
        <td class="right">
          <button class="btn btn-secondary btn-sm" onclick="previewFile(${f.id})">Preview</button>
          <button class="btn btn-success btn-sm" onclick="restoreFiles([${f.id}])">Restore</button>
          <button class="btn btn-danger btn-sm" onclick="permanentDelete([${f.id}])">Delete Forever</button>
        </td>
      </tr>
    `
    )
    .join("");
}

function renderRecovered(records) {
  const tbody = document.getElementById("recovered-body");
  if (!records.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="muted">No files have been restored yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = records
    .map(
      (r) => `
      <tr>
        <td>${escapeHtml(r.file_name)}</td>
        <td>${escapeHtml(r.category)}</td>
        <td class="mono">/${escapeHtml(r.original_folder)} → /${escapeHtml(r.restored_folder)}</td>
        <td class="right mono">${formatBytes(r.size_bytes)}</td>
        <td>${formatDate(r.recovered_at)}</td>
        <td class="right">
          ${r.fileExists ? `<button class="btn btn-secondary btn-sm" onclick="previewFile(${r.file_id})">Preview</button>` : `<span class="muted-small">Erased</span>`}
        </td>
      </tr>
    `
    )
    .join("");
}

function renderSettings(settings, folders) {
  document.getElementById("set-quota").value = settings.storage_quota_mb || "500";
  document.getElementById("set-warn").value = settings.auto_warn_percent || "80";
  document.getElementById("set-retention").value = settings.retention_days || "30";
  const sel = document.getElementById("set-default-folder");
  sel.innerHTML = folders
    .map((f) => `<option value="${escapeAttr(f.name)}">/${escapeHtml(f.name)}</option>`)
    .join("");
  sel.value = settings.default_upload_folder || "Documents";
}

function appendChatMessage(role, text, matchedFiles = []) {
  const box = document.getElementById("assistant-messages");
  const msgEl = document.createElement("div");
  msgEl.className = `chat-msg ${role}`;
  msgEl.textContent = text;
  box.appendChild(msgEl);

  if (Array.isArray(matchedFiles) && matchedFiles.length > 0) {
    for (const f of matchedFiles) {
      const card = document.createElement("div");
      card.className = "chat-file-card";
      const loc = f.status === "deleted" ? "Recycle Bin" : `/${f.current_folder}`;
      card.innerHTML = `
        <strong>${escapeHtml(f.name)}</strong>
        <span class="mono">${formatBytes(f.size_bytes)} (${f.size_bytes.toLocaleString()} B) · ${escapeHtml(loc)}</span>
        <span class="mono muted">storage/${escapeHtml(f.disk_path)}</span>
        <div class="inline-actions">
          <button class="btn btn-secondary btn-sm" onclick="previewFile(${f.id})">Preview</button>
          ${
            f.status === "deleted"
              ? `<button class="btn btn-success btn-sm" onclick="restoreFiles([${f.id}])">Restore</button>`
              : ""
          }
        </div>
      `;
      box.appendChild(card);
    }
  }
  box.scrollTop = box.scrollHeight;
}

async function sendAssistantPrompt(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return;
  appendChatMessage("user", trimmed);
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: trimmed }),
  });
  const data = await res.json();
  if (!res.ok) {
    appendChatMessage("assistant", data.error || "Assistant request failed.");
    return;
  }
  appendChatMessage("assistant", data.reply, data.matchedFiles || []);
}

async function moveToBin(ids) {
  const res = await fetch("/api/files/delete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids }),
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.error || "Delete failed.", "error");
  showToast(data.message);
  await refreshAll();
}

async function restoreFiles(ids, targetFolder = "") {
  const res = await fetch("/api/files/restore", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids, targetFolder }),
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.error || "Restore failed.", "error");

  if (data.needsDestination) {
    pendingRestoreIds = data.needsDestination.fileIds;
    document.getElementById("dest-message").textContent =
      `Original folder (${data.needsDestination.missingFolders.join(", ")}) is unavailable. Choose a new destination:`;
    openModal("modal-dest");
    return;
  }

  closeModal("modal-preview");
  showToast(data.message);
  await refreshAll();
}

async function permanentDelete(ids) {
  if (!confirm(`Permanently delete ${ids.length} file(s)? This cannot be undone.`)) return;
  const res = await fetch("/api/files/permanent-delete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids }),
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.error || "Delete failed.", "error");
  closeModal("modal-preview");
  showToast(data.message);
  await refreshAll();
}

async function emptyRecycleBin() {
  if (!confirm("Empty the entire Recycle Bin? All deleted files will be permanently erased.")) return;
  const res = await fetch("/api/recycle-bin/empty", { method: "POST" });
  const data = await res.json();
  if (!res.ok) return showToast(data.error || "Failed to empty bin.", "error");
  showToast(data.message);
  await refreshAll();
}

async function deleteFolder(name) {
  const res = await fetch(`/api/folders/${encodeURIComponent(name)}`, { method: "DELETE" });
  const data = await res.json();
  if (!res.ok) return showToast(data.error || "Failed to remove folder.", "error");
  currentFolder = "all";
  showToast(`Removed folder /${name}.`);
  await refreshAll();
}

async function previewFile(id) {
  const file = [...activeFilesCache, ...binFilesCache].find((f) => f.id === id);
  if (!file) return showToast("File record not found.", "error");

  document.getElementById("preview-title").textContent = file.name;
  document.getElementById("preview-subtitle").textContent =
    `${file.category} · ${formatBytes(file.size_bytes)} · Original: /${file.original_folder}`;

  const body = document.getElementById("preview-body");
  const url = `/api/files/${file.id}/content`;
  if (file.fileMissingOnDisk) {
    body.innerHTML = `<p class="muted">File binary is missing from disk storage.</p>`;
  } else if (file.category === "image") {
    body.innerHTML = `<img src="${url}" alt="${escapeAttr(file.name)}" />`;
  } else if (file.category === "pdf") {
    body.innerHTML = `<iframe src="${url}" title="PDF Preview"></iframe>`;
  } else if (file.category === "video") {
    body.innerHTML = `<video src="${url}" controls style="max-width:100%;max-height:55vh"></video>`;
  } else if (file.mime_type.startsWith("text/") || [".txt", ".csv", ".json", ".md", ".log"].includes(file.extension)) {
    const text = await fetch(url).then((r) => r.text());
    body.innerHTML = `<pre>${escapeHtml(text)}</pre>`;
  } else {
    body.innerHTML = `<p class="muted">Inline preview unavailable for ${escapeHtml(file.extension)}. Use Download below.</p>`;
  }

  const actions = document.getElementById("preview-actions");
  actions.innerHTML = `
    <a class="btn btn-secondary" href="${url}?download=1">Download</a>
    ${
      file.status === "deleted"
        ? `<button class="btn btn-success" onclick="restoreFiles([${file.id}])">Restore</button>
           <button class="btn btn-danger" onclick="permanentDelete([${file.id}])">Delete Forever</button>`
        : ""
    }
  `;
  openModal("modal-preview");
}

function updateActiveSelection() {
  const checked = Array.from(document.querySelectorAll(".active-cb:checked"));
  document.getElementById("btn-bulk-delete").classList.toggle("hidden", checked.length === 0);
}

function updateBinSelection() {
  const checked = Array.from(document.querySelectorAll(".bin-cb:checked"));
  document.getElementById("btn-bin-restore-sel").classList.toggle("hidden", checked.length === 0);
  document.getElementById("btn-bin-perm-sel").classList.toggle("hidden", checked.length === 0);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/'/g, "&#39;");
}

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  document.getElementById("btn-open-upload").addEventListener("click", () => openModal("modal-upload"));
  document.getElementById("btn-empty-bin-top").addEventListener("click", emptyRecycleBin);
  document.getElementById("btn-open-assistant").addEventListener("click", openAssistant);
  document.getElementById("btn-sidebar-assistant").addEventListener("click", openAssistant);

  appendChatMessage(
    "assistant",
    "Ask me to find any file, check its active folder or Recycle Bin location, or report how much storage it occupies."
  );

  document.getElementById("assistant-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("assistant-input");
    const text = input.value;
    input.value = "";
    await sendAssistantPrompt(text);
  });

  document.getElementById("upload-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const files = document.getElementById("upload-file-input").files;
    const folder = document.getElementById("upload-folder-select").value;
    if (!files.length) return;
    const fd = new FormData();
    fd.append("folder", folder);
    for (const f of files) fd.append("files", f);
    const res = await fetch("/api/files/upload", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) return showToast(data.error || "Upload failed.", "error");
    closeModal("modal-upload");
    document.getElementById("upload-form").reset();
    showToast(`Uploaded ${data.count} file(s) to /${folder}.`);
    await refreshAll();
  });

  document.getElementById("btn-create-folder").addEventListener("click", async () => {
    const input = document.getElementById("new-folder-input");
    const name = input.value.trim();
    if (!name) return;
    const res = await fetch("/api/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const data = await res.json();
    if (!res.ok) return showToast(data.error || "Folder creation failed.", "error");
    input.value = "";
    showToast(`Created folder /${data.name}.`);
    await refreshAll();
  });

  document.getElementById("active-search").addEventListener("input", renderActiveFiles);
  document.getElementById("bin-search").addEventListener("input", renderBinFiles);
  document.getElementById("bin-category").addEventListener("change", renderBinFiles);
  document.getElementById("bin-sort").addEventListener("change", renderBinFiles);

  document.getElementById("active-select-all").addEventListener("change", (e) => {
    document.querySelectorAll(".active-cb").forEach((cb) => (cb.checked = e.target.checked));
    updateActiveSelection();
  });
  document.getElementById("bin-select-all").addEventListener("change", (e) => {
    document.querySelectorAll(".bin-cb").forEach((cb) => (cb.checked = e.target.checked));
    updateBinSelection();
  });

  document.getElementById("btn-bulk-delete").addEventListener("click", () => {
    const ids = Array.from(document.querySelectorAll(".active-cb:checked")).map((cb) => Number(cb.value));
    moveToBin(ids);
  });
  document.getElementById("btn-bin-restore-sel").addEventListener("click", () => {
    const ids = Array.from(document.querySelectorAll(".bin-cb:checked")).map((cb) => Number(cb.value));
    restoreFiles(ids);
  });
  document.getElementById("btn-bin-perm-sel").addEventListener("click", () => {
    const ids = Array.from(document.querySelectorAll(".bin-cb:checked")).map((cb) => Number(cb.value));
    permanentDelete(ids);
  });

  document.getElementById("dest-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const custom = document.getElementById("dest-custom-input").value.trim();
    const selected = document.getElementById("dest-folder-select").value;
    closeModal("modal-dest");
    document.getElementById("dest-custom-input").value = "";
    await restoreFiles(pendingRestoreIds, custom || selected);
  });

  document.getElementById("settings-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      storage_quota_mb: document.getElementById("set-quota").value,
      auto_warn_percent: document.getElementById("set-warn").value,
      default_upload_folder: document.getElementById("set-default-folder").value,
      retention_days: document.getElementById("set-retention").value,
    };
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      showToast("Settings saved.");
      await refreshAll();
    }
  });

  document.querySelectorAll(".theme-toggle-btn").forEach((btn) => {
    btn.addEventListener("click", toggleTheme);
  });
  syncThemeButtons();

  document.getElementById("btn-sidebar-logout").addEventListener("click", logoutUser);
  document.getElementById("btn-topbar-logout").addEventListener("click", logoutUser);
  document.getElementById("btn-settings-logout").addEventListener("click", logoutUser);

  document.getElementById("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = document.getElementById("login-error");
    const noticeEl = document.getElementById("login-notice");
    errEl.classList.add("hidden");
    noticeEl.classList.add("hidden");

    const name = document.getElementById("login-name").value.trim();
    const email = document.getElementById("login-email").value.trim().toLowerCase();
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email }),
    });
    const data = await res.json();
    if (!res.ok) {
      errEl.textContent = data.error || "Sign in failed.";
      errEl.classList.remove("hidden");
      return;
    }
    setAuthenticatedUser(data.user);
    switchView("dashboard");
    await refreshAll();
  });

  // Global keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if (!currentUser) return;
    const target = e.target;
    const typing =
      target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable);
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();

    if (e.key === "Escape") {
      ["modal-upload", "modal-preview", "modal-dest"].forEach((id) => closeModal(id));
      closeAssistant();
      return;
    }

    if (mod && !e.shiftKey && !e.altKey && key === "j") {
      e.preventDefault();
      const drawer = document.getElementById("assistant-drawer");
      if (drawer.classList.contains("hidden")) openAssistant();
      else closeAssistant();
      return;
    }

    if (mod && !e.shiftKey && !e.altKey && key === "u") {
      e.preventDefault();
      openModal("modal-upload");
      return;
    }

    if (mod && !e.shiftKey && !e.altKey && key === "k") {
      e.preventDefault();
      if (currentView === "my-files") {
        document.getElementById("active-search").focus();
      } else {
        switchView("recycle-bin");
        document.getElementById("bin-search").focus();
      }
      return;
    }

    if (mod && !e.shiftKey && !e.altKey && (e.key === "Delete" || e.key === "Backspace")) {
      if (typing) return;
      e.preventDefault();
      if (currentView === "my-files") {
        const ids = Array.from(document.querySelectorAll(".active-cb:checked")).map((cb) => Number(cb.value));
        if (!ids.length) return showToast("Select files first, then press Ctrl+Delete.", "error");
        moveToBin(ids);
      } else if (currentView === "recycle-bin") {
        const ids = Array.from(document.querySelectorAll(".bin-cb:checked")).map((cb) => Number(cb.value));
        if (!ids.length) return showToast("Select deleted files first, then press Ctrl+Delete.", "error");
        permanentDelete(ids);
      }
      return;
    }

    if (e.altKey && !mod && !e.shiftKey && key === "r" && currentView === "recycle-bin") {
      if (typing) return;
      e.preventDefault();
      const ids = Array.from(document.querySelectorAll(".bin-cb:checked")).map((cb) => Number(cb.value));
      if (!ids.length) return showToast("Select deleted files first, then press Alt+R.", "error");
      restoreFiles(ids);
      return;
    }

    if (e.altKey && !mod && !e.shiftKey && ["1", "2", "3", "4", "5"].includes(e.key)) {
      e.preventDefault();
      const views = ["dashboard", "my-files", "recycle-bin", "recovered", "settings"];
      switchView(views[Number(e.key) - 1]);
      return;
    }

    if (!typing && !mod && !e.altKey && e.key === "/") {
      e.preventDefault();
      if (currentView === "my-files") {
        document.getElementById("active-search").focus();
      } else {
        switchView("recycle-bin");
        document.getElementById("bin-search").focus();
      }
    }
  });

  fetch("/api/auth/me")
    .then((r) => r.json())
    .then((data) => {
      if (data.authenticated && data.user) {
        setAuthenticatedUser(data.user);
        refreshAll();
      } else {
        setAuthenticatedUser(null);
      }
    })
    .catch(() => setAuthenticatedUser(null));
});

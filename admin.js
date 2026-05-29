const adminPassword = "753421";
const messageStorageKey = "absinthe-character-guestbook";
const blockedWordsKey = "absinthe-blocked-words";
const isCloud = location.protocol !== "file:";

const uploadPasswordInput = document.querySelector("#uploadPasswordInput");
const uploadPasswordError = document.querySelector("#uploadPasswordError");
const imageUpload = document.querySelector("#imageUpload");
const songUpload = document.querySelector("#songUpload");
const videoUpload = document.querySelector("#videoUpload");
const adminList = document.querySelector("#adminList");
const commentList = document.querySelector("#commentList");
const toast = document.querySelector("#toast");
const exportButton = document.querySelector("#exportData");
const importInput = document.querySelector("#importData");
const clearButton = document.querySelector("#clearData");
const clearCommentsButton = document.querySelector("#clearComments");
const filterForm = document.querySelector("#filterForm");
const blockedWordsInput = document.querySelector("#blockedWordsInput");

function createId(prefix) {
  const random =
    crypto.randomUUID?.() || `${Math.random().toString(16).slice(2)}-${performance.now().toString(16)}`;
  return `${prefix}-${Date.now()}-${random}`;
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "请求失败");
  return data;
}

async function adminApi(action, payload = {}) {
  return api("/api/admin", {
    method: "POST",
    body: JSON.stringify({ action, password: uploadPasswordInput.value, ...payload }),
  });
}

function requireAdminPassword() {
  uploadPasswordError.textContent = "";
  if (uploadPasswordInput.value === adminPassword) return true;
  uploadPasswordError.textContent = "管理密码不正确。";
  uploadPasswordInput.focus();
  uploadPasswordInput.select();
  return false;
}

function showToast(text) {
  toast.textContent = text;
  toast.classList.add("is-visible");
  window.setTimeout(() => toast.classList.remove("is-visible"), 2200);
}

function mediaUrl(item) {
  return item.url || URL.createObjectURL(item.blob);
}

function formatKind(kind) {
  if (kind === "song") return "音乐";
  if (kind === "video") return "视频";
  return "图片";
}

function getLocalMessages() {
  const saved = localStorage.getItem(messageStorageKey);
  if (!saved) return [];
  try {
    return JSON.parse(saved).map((message) => ({ ...message, id: message.id || createId("message") }));
  } catch {
    return [];
  }
}

function saveLocalMessages(messages) {
  localStorage.setItem(messageStorageKey, JSON.stringify(messages));
}

function getLocalBlockedWords() {
  const saved = localStorage.getItem(blockedWordsKey);
  if (!saved) return [];
  try {
    return JSON.parse(saved).filter(Boolean);
  } catch {
    return [];
  }
}

function saveLocalBlockedWords(words) {
  localStorage.setItem(blockedWordsKey, JSON.stringify(words));
}

async function loadData() {
  if (isCloud) return api("/api/list");
  const [images, songs, videos] = await Promise.all([
    AbsintheStore.list("image"),
    AbsintheStore.list("song"),
    AbsintheStore.list("video"),
  ]);
  return {
    media: [...images, ...songs, ...videos],
    comments: getLocalMessages(),
    blockedWords: getLocalBlockedWords(),
  };
}

async function renderList() {
  const { media } = await loadData();
  adminList.innerHTML = "";
  if (!media.length) {
    adminList.innerHTML = '<div class="empty-admin">还没有上传内容。</div>';
    return;
  }

  media.forEach((item) => {
    const row = document.createElement("article");
    row.className = "admin-item";

    const preview = document.createElement("div");
    preview.className = "admin-preview";

    if (item.kind === "song") {
      const audio = document.createElement("audio");
      audio.controls = true;
      audio.src = mediaUrl(item);
      preview.append(audio);
    } else if (item.kind === "video") {
      const video = document.createElement("video");
      video.controls = true;
      video.src = mediaUrl(item);
      preview.append(video);
    } else {
      const image = document.createElement("img");
      image.src = mediaUrl(item);
      image.alt = item.title;
      preview.append(image);
    }

    const info = document.createElement("div");
    info.className = "admin-item-info";
    const title = document.createElement("strong");
    title.textContent = item.title;
    const detail = document.createElement("span");
    detail.textContent = `${formatKind(item.kind)} · ${item.file_name || item.fileName || ""}`;
    info.append(title, detail);

    const removeButton = document.createElement("button");
    removeButton.className = "button danger compact";
    removeButton.type = "button";
    removeButton.textContent = "删除";
    removeButton.addEventListener("click", async () => {
      if (!requireAdminPassword()) return;
      if (isCloud) {
        await adminApi("deleteMedia", { id: item.id });
      } else {
        await AbsintheStore.remove(item.id);
      }
      showToast("已删除");
      renderList();
    });

    row.append(preview, info, removeButton);
    adminList.append(row);
  });
}

async function renderComments() {
  const { comments } = await loadData();
  commentList.innerHTML = "";
  if (!comments.length) {
    commentList.innerHTML = '<div class="empty-admin">还没有评论。</div>';
    return;
  }

  comments.forEach((message) => {
    const row = document.createElement("article");
    row.className = "admin-item comment-admin-item";
    const badge = document.createElement("div");
    badge.className = "comment-badge";
    badge.textContent = "评论";
    const info = document.createElement("div");
    info.className = "admin-item-info";
    const title = document.createElement("strong");
    title.textContent = `${message.name} · ${(message.created_at || message.date || "").slice(0, 10)}`;
    const text = document.createElement("span");
    text.textContent = message.text;
    info.append(title, text);

    const removeButton = document.createElement("button");
    removeButton.className = "button danger compact";
    removeButton.type = "button";
    removeButton.textContent = "删除评论";
    removeButton.addEventListener("click", async () => {
      if (!requireAdminPassword()) return;
      if (isCloud) {
        await adminApi("deleteComment", { id: message.id });
      } else {
        saveLocalMessages(getLocalMessages().filter((item) => item.id !== message.id));
      }
      showToast("评论已删除");
      renderComments();
    });

    row.append(badge, info, removeButton);
    commentList.append(row);
  });
}

async function renderBlockedWords() {
  const { blockedWords } = await loadData();
  blockedWordsInput.value = (blockedWords || []).join("\n");
}

function parseWords(value) {
  return Array.from(new Set(value.split(/[\n,，]+/).map((word) => word.trim()).filter(Boolean)));
}

async function uploadCloudFile(file, kind) {
  if (!window.supabase) throw new Error("上传组件还没有加载完成，请刷新页面后再试。");

  const signed = await adminApi("createUpload", {
    kind,
    fileName: file.name,
    mime: file.type,
  });

  const client = window.supabase.createClient(signed.supabaseUrl, signed.supabaseAnonKey);
  const { error } = await client.storage
    .from(signed.bucket)
    .uploadToSignedUrl(signed.upload.path, signed.upload.token, file, {
      contentType: file.type,
    });
  if (error) throw error;

  await adminApi("finalizeUpload", {
    kind,
    fileName: file.name,
    mime: file.type,
    path: signed.path,
    title: file.name.replace(/\.[^.]+$/, ""),
  });
}

async function handleUpload(event, kind) {
  const files = Array.from(event.target.files || []);
  if (!files.length) return;
  if (!requireAdminPassword()) {
    event.target.value = "";
    return;
  }

  try {
    if (isCloud) {
      for (const file of files) {
        await uploadCloudFile(file, kind);
      }
    } else {
      await AbsintheStore.addFiles(files, kind);
    }

    event.target.value = "";
    const label = kind === "song" ? "音乐" : kind === "video" ? "视频" : "图片";
    showToast(`${label}已上传`);
    renderList();
  } catch (error) {
    uploadPasswordError.textContent = error.message;
  }
}

imageUpload.addEventListener("change", (event) => handleUpload(event, "image"));
songUpload.addEventListener("change", (event) => handleUpload(event, "song"));
videoUpload.addEventListener("change", (event) => handleUpload(event, "video"));

exportButton.addEventListener("click", async () => {
  if (!requireAdminPassword()) return;
  const payload = isCloud
    ? await adminApi("exportData")
    : await AbsintheStore.exportData();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `absinthe-archive-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
  showToast("备份已导出");
});

importInput.addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  if (!requireAdminPassword()) {
    event.target.value = "";
    return;
  }
  if (isCloud) {
    uploadPasswordError.textContent = "上线版导入需要通过重新上传文件完成。";
    event.target.value = "";
    return;
  }
  const text = await file.text();
  const count = await AbsintheStore.importData(JSON.parse(text));
  event.target.value = "";
  showToast(`已导入 ${count} 个内容`);
  renderList();
});

clearButton.addEventListener("click", async () => {
  if (!requireAdminPassword()) return;
  if (!confirm("确定清空所有上传内容吗？")) return;
  if (isCloud) {
    await adminApi("clearMedia");
  } else {
    await AbsintheStore.clear();
  }
  showToast("已清空上传内容");
  renderList();
});

clearCommentsButton.addEventListener("click", async () => {
  if (!requireAdminPassword()) return;
  if (!confirm("确定清空所有评论吗？")) return;
  if (isCloud) {
    await adminApi("clearComments");
  } else {
    saveLocalMessages([]);
  }
  showToast("评论已清空");
  renderComments();
});

filterForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!requireAdminPassword()) return;
  const words = parseWords(blockedWordsInput.value);
  if (isCloud) {
    await adminApi("saveBlockedWords", { words });
  } else {
    saveLocalBlockedWords(words);
  }
  showToast("屏蔽词已保存");
});

renderList().catch((error) => (uploadPasswordError.textContent = error.message));
renderComments().catch((error) => (uploadPasswordError.textContent = error.message));
renderBlockedWords().catch((error) => (uploadPasswordError.textContent = error.message));

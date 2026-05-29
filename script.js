const form = document.querySelector("#messageForm");
const nameInput = document.querySelector("#nameInput");
const messageInput = document.querySelector("#messageInput");
const messageError = document.querySelector("#messageError");
const messageList = document.querySelector("#messageList");
const songGrid = document.querySelector("#songGrid");
const videoGrid = document.querySelector("#videoGrid");
const galleryGrid = document.querySelector("#galleryGrid");
const wallpaperGrid = document.querySelector("#wallpaperGrid");
const messageStorageKey = "absinthe-character-guestbook";
const blockedWordsKey = "absinthe-blocked-words";
const isCloud = location.protocol !== "file:";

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

function findLocalBlockedWord(name, text) {
  const content = `${name} ${text}`.toLowerCase();
  return getLocalBlockedWords().find((word) => content.includes(word.toLowerCase()));
}

function renderMessages(messages) {
  messageList.innerHTML = "";
  if (messages.length === 0) {
    messageList.innerHTML = '<div class="empty-message">还没有留言。</div>';
    return;
  }

  messages.forEach((message) => {
    const card = document.createElement("article");
    card.className = "message-card";

    const meta = document.createElement("div");
    meta.className = "message-meta";

    const author = document.createElement("span");
    author.textContent = message.name;

    const time = document.createElement("time");
    time.dateTime = message.created_at || message.date;
    time.textContent = (message.created_at || message.date || "").slice(0, 10);

    const text = document.createElement("p");
    text.textContent = message.text;

    meta.append(author, time);
    card.append(meta, text);
    messageList.append(card);
  });
}

function mediaUrl(item) {
  return item.url || URL.createObjectURL(item.blob);
}

function renderImage(item) {
  const figure = document.createElement("figure");
  const image = document.createElement("img");
  const caption = document.createElement("figcaption");
  image.src = mediaUrl(item);
  image.alt = `${item.title} - absinthe 图片`;
  caption.textContent = item.title;
  figure.append(image, caption);
  galleryGrid.append(figure);
}

function renderSong(item) {
  const card = document.createElement("article");
  card.className = "song-card uploaded-song";
  const tag = document.createElement("p");
  tag.className = "song-tag";
  tag.textContent = "Uploaded";
  const title = document.createElement("h3");
  title.textContent = item.title;
  const audio = document.createElement("audio");
  audio.controls = true;
  audio.src = mediaUrl(item);
  card.append(tag, title, audio);
  songGrid.append(card);
}

function renderVideo(item) {
  const card = document.createElement("article");
  card.className = "video-card";
  const video = document.createElement("video");
  video.controls = true;
  video.src = mediaUrl(item);
  const title = document.createElement("h3");
  title.textContent = item.title;
  card.append(video, title);
  videoGrid.append(card);
}

function renderWallpaper(item) {
  const href = mediaUrl(item);
  const link = document.createElement("a");
  link.className = "wallpaper uploaded-wallpaper";
  link.href = href;
  link.download = item.file_name || item.fileName || item.title;
  link.style.setProperty("--wallpaper-image", `url("${href}")`);
  const label = document.createElement("span");
  label.textContent = "上传背景";
  const title = document.createElement("strong");
  title.textContent = item.title;
  link.append(label, title);
  wallpaperGrid.append(link);
}

function renderMedia(media) {
  const images = media.filter((item) => item.kind === "image");
  const songs = media.filter((item) => item.kind === "song");
  const videos = media.filter((item) => item.kind === "video");

  images.forEach((item) => {
    renderImage(item);
    renderWallpaper(item);
  });
  songs.forEach(renderSong);
  if (videos.length > 0) {
    videoGrid.innerHTML = "";
    videos.forEach(renderVideo);
  }
}

async function loadCloudData() {
  const data = await api("/api/list");
  renderMedia(data.media || []);
  renderMessages(data.comments || []);
}

async function loadLocalData() {
  renderMessages(getLocalMessages());
  if (!window.AbsintheStore) return;
  const [images, songs, videos] = await Promise.all([
    AbsintheStore.list("image"),
    AbsintheStore.list("song"),
    AbsintheStore.list("video"),
  ]);
  renderMedia([...images, ...songs, ...videos]);
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  messageError.textContent = "";

  const name = nameInput.value.trim();
  const text = messageInput.value.trim();
  if (!name || !text) return;

  try {
    if (isCloud) {
      await api("/api/comment", {
        method: "POST",
        body: JSON.stringify({ name, text }),
      });
      form.reset();
      await loadCloudData();
      return;
    }

    if (findLocalBlockedWord(name, text)) {
      messageError.textContent = "留言包含屏蔽词，不能发布。";
      return;
    }

    const message = { id: createId("message"), name, text, date: new Date().toISOString().slice(0, 10) };
    const messages = [message, ...getLocalMessages()].slice(0, 60);
    saveLocalMessages(messages);
    form.reset();
    renderMessages(messages);
  } catch (error) {
    messageError.textContent = error.message;
  }
});

(isCloud ? loadCloudData() : loadLocalData()).catch((error) => {
  messageError.textContent = error.message;
});

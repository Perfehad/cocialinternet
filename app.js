// MiniSocial X — Frontend only (localStorage)
// Features: follow, repost, media (image/video), nicer UI.
let regAvatarDataUrl = "";

const LS = {
  USERS: "msx_users",
  SESSION: "msx_session",
  POSTS: "msx_posts",
  FOLLOWS: "msx_follows" // { [userId]: [followedUserId...] }
};

const $ = (s) => document.querySelector(s);
const toastEl = $("#toast");

function toast(msg){
  toastEl.textContent = msg;
  toastEl.classList.remove("hidden");
  setTimeout(()=> toastEl.classList.add("hidden"), 2200);
}

function readJSON(key, fallback){
  try{ return JSON.parse(localStorage.getItem(key) || "") ?? fallback; }
  catch{ return fallback; }
}
function writeJSON(key, value){
  localStorage.setItem(key, JSON.stringify(value));
}

function uid(prefix="id"){
  return `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`;
}
function nowISO(){ return new Date().toISOString(); }
function formatTime(iso){
  const d = new Date(iso);
  return d.toLocaleString("ru-RU", { dateStyle:"medium", timeStyle:"short" });
}

// demo hash (not secure)
function pseudoHash(s){
  let h = 0;
  for (let i=0;i<s.length;i++) h = (h*31 + s.charCodeAt(i)) >>> 0;
  return h.toString(16);
}
function esc(s){
  return String(s)
    .replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
    .replaceAll('"',"&quot;").replaceAll("'","&#039;");
}

// storage helpers
const getUsers = () => readJSON(LS.USERS, []);
const setUsers = (v) => writeJSON(LS.USERS, v);

const getPosts = () => readJSON(LS.POSTS, []);
const setPosts = (v) => writeJSON(LS.POSTS, v);

const getFollows = () => readJSON(LS.FOLLOWS, {});
const setFollows = (v) => writeJSON(LS.FOLLOWS, v);

const getSession = () => readJSON(LS.SESSION, null);
const setSession = (v) => writeJSON(LS.SESSION, v);
const clearSession = () => localStorage.removeItem(LS.SESSION);

function currentUser(){
  const sess = getSession();
  if (!sess) return null;
  return getUsers().find(u => u.id === sess.userId) || null;
}

// UI refs
const authView = $("#authView");
const feedView = $("#feedView");
const exploreView = $("#exploreView");
const profileView = $("#profileView");
const followingView = $("#followingView");

const navFeed = $("#navFeed");
const navExplore = $("#navExplore");
const navProfile = $("#navProfile");
const navFollowing = $("#navFollowing");

const btnLogout = $("#btnLogout");
const btnOpenComposer = $("#btnOpenComposer");

const meAvatar = $("#meAvatar");
const meName = $("#meName");
const meUser = $("#meUser");

const feedEl = $("#feed");
const myPostsEl = $("#myPosts");
const exploreList = $("#exploreList");
const suggestionsEl = $("#suggestions");
const followingList = $("#followingList");

const chipFollowing = $("#chipFollowing");
const chipAll = $("#chipAll");

const searchUsers = $("#searchUsers");

// Composer
const composerModal = $("#composerModal");
const btnCloseComposer = $("#btnCloseComposer");
const btnClearMedia = $("#btnClearMedia");
const postForm = $("#postForm");
const postText = $("#postText");
const postMedia = $("#postMedia");
const mediaPreview = $("#mediaPreview");

let feedMode = "following"; // "following" | "all"
let composerMedia = [];     // [{type:"image"|"video", dataUrl, name, size}]

function setActiveNav(btn){
  [navFeed, navExplore, navProfile, navFollowing].forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
}

function showOnly(view){
  [authView, feedView, exploreView, profileView, followingView].forEach(v => v.classList.add("hidden"));
  view.classList.remove("hidden");
}

// AUTH UI
function showAuth(){
  showOnly(authView);
  btnLogout.classList.add("hidden");
  updateMeCard(null);
  setActiveNav(navFeed);
}
function requireAuth(){
  const me = currentUser();
  if (!me){ showAuth(); return null; }
  return me;
}

function updateMeCard(me){
  if (!me){
    meAvatar.textContent = "?";
    meName.textContent = "Гость";
    meUser.textContent = "@guest";
    return;
  }
  meAvatar.textContent = (me.name || me.username).slice(0,1).toUpperCase();
  meName.textContent = me.name;
  meUser.textContent = "@" + me.username;
}

// NAV
function showFeed(){
  const me = requireAuth(); if (!me) return;
  btnLogout.classList.remove("hidden");
  updateMeCard(me);
  setActiveNav(navFeed);
  showOnly(feedView);
  renderFeed();
  renderSuggestions();
}
function showExplore(){
  const me = requireAuth(); if (!me) return;
  btnLogout.classList.remove("hidden");
  updateMeCard(me);
  setActiveNav(navExplore);
  showOnly(exploreView);
  renderExplore();
  renderSuggestions();
}
function showProfile(){
  const me = requireAuth(); if (!me) return;
  btnLogout.classList.remove("hidden");
  updateMeCard(me);
  setActiveNav(navProfile);
  showOnly(profileView);
  renderProfile();
  renderSuggestions();
}
function showFollowing(){
  const me = requireAuth(); if (!me) return;
  btnLogout.classList.remove("hidden");
  updateMeCard(me);
  setActiveNav(navFollowing);
  showOnly(followingView);
  renderFollowing();
  renderSuggestions();
}

// FOLLOW logic
function isFollowing(meId, otherId){
  const follows = getFollows();
  const arr = follows[meId] || [];
  return arr.includes(otherId);
}
function toggleFollow(meId, otherId){
  if (meId === otherId) return;
  const follows = getFollows();
  const arr = follows[meId] || [];
  const idx = arr.indexOf(otherId);
  if (idx >= 0) arr.splice(idx, 1);
  else arr.push(otherId);
  follows[meId] = arr;
  setFollows(follows);
}

// POSTS model:
// { id, userId, createdAt, text, media:[{type,dataUrl,name,size}], likes:[userId...], repostOf?:postId }
function addPost({userId, text, media}){
  const posts = getPosts();
  posts.unshift({
    id: uid("p"),
    userId,
    createdAt: nowISO(),
    text,
    media,
    likes: []
  });
  setPosts(posts);
}
function addRepost({userId, originalPostId, text}){
  const posts = getPosts();
  posts.unshift({
    id: uid("p"),
    userId,
    createdAt: nowISO(),
    text: text || "",
    media: [],
    likes: [],
    repostOf: originalPostId
  });
  setPosts(posts);
}
function toggleLike(postId, meId){
  const posts = getPosts();
  const p = posts.find(x => x.id === postId);
  if (!p) return;
  const idx = p.likes.indexOf(meId);
  if (idx >= 0) p.likes.splice(idx, 1);
  else p.likes.push(meId);
  setPosts(posts);
}
function deletePost(postId, meId){
  const posts = getPosts();
  const p = posts.find(x => x.id === postId);
  if (!p) return;
  if (p.userId !== meId){ toast("Нельзя удалить чужой пост"); return; }
  setPosts(posts.filter(x => x.id !== postId));
  toast("Пост удалён");
}

// FEED rendering
function renderFeed(){
  const me = requireAuth(); if (!me) return;
  const users = getUsers();
  const posts = getPosts();
  const follows = getFollows();
  const following = new Set((follows[me.id] || []));

  const visible = posts.filter(p => {
    if (feedMode === "all") return true;
    return p.userId === me.id || following.has(p.userId);
  });

  feedEl.innerHTML = "";
  if (visible.length === 0){
    feedEl.innerHTML = `<div class="card muted">Пока пусто. Подпишись на людей или создай пост 🙂</div>`;
    return;
  }

  for (const p of visible){
    feedEl.appendChild(postCard(p, me, users));
  }
}

function postCard(p, me, users){
  const author = users.find(u => u.id === p.userId) || {name:"Unknown", username:"unknown"};
  const liked = p.likes.includes(me.id);

  const wrap = document.createElement("div");
  wrap.className = "post";

  let repostHtml = "";
  let original = null;
  if (p.repostOf){
    original = getPosts().find(x => x.id === p.repostOf) || null;
    if (original){
      const oa = users.find(u => u.id === original.userId) || {name:"Unknown", username:"unknown"};
      repostHtml = `
        <div class="repostBox">
          Репост: <b>${esc(oa.name)}</b> <span class="muted">@${esc(oa.username)}</span><br/>
          ${original.text ? esc(original.text).slice(0, 140) + (original.text.length>140 ? "…" : "") : "<span class='muted'>без текста</span>"}
        </div>
      `;
    } else {
      repostHtml = `<div class="repostBox">Репост: <span class="muted">оригинал удалён</span></div>`;
    }
  }

  const mediaHtml = renderPostMedia(p.media);

  wrap.innerHTML = `
    <div class="postHead">
      <div class="postUser">
        <div class="avatar">${esc((author.name||author.username).slice(0,1).toUpperCase())}</div>
        <div>
          <div class="uName">${esc(author.name)}</div>
          <div class="uTag">@${esc(author.username)} · <span class="postMeta">${formatTime(p.createdAt)}</span></div>
        </div>
      </div>
      <div class="postMeta">${p.likes.length} ❤</div>
    </div>

    ${p.text ? `<div class="postText">${esc(p.text)}</div>` : ""}
    ${repostHtml}
    ${mediaHtml}

    <div class="actions">
      <button class="iconBtn ${liked ? "primary" : ""}" data-like>❤ ${liked ? "Лайкнут" : "Лайк"}</button>
      <button class="iconBtn" data-repost>🔁 Репост</button>
      ${p.userId === me.id ? `<button class="iconBtn red" data-del>🗑 Удалить</button>` : ""}
      ${p.userId !== me.id ? `<button class="iconBtn" data-follow>➕ ${isFollowing(me.id, p.userId) ? "Отписаться" : "Подписаться"}</button>` : ""}
    </div>
  `;

  wrap.querySelector("[data-like]").addEventListener("click", ()=>{
    toggleLike(p.id, me.id);
    renderFeed();
    renderProfileIfOpen();
  });

  const delBtn = wrap.querySelector("[data-del]");
  if (delBtn){
    delBtn.addEventListener("click", ()=>{
      deletePost(p.id, me.id);
      renderFeed();
      renderProfileIfOpen();
    });
  }

  const followBtn = wrap.querySelector("[data-follow]");
  if (followBtn){
    followBtn.addEventListener("click", ()=>{
      toggleFollow(me.id, p.userId);
      renderFeed();
      renderExplore();
      renderFollowing();
      renderSuggestions();
    });
  }

  wrap.querySelector("[data-repost]").addEventListener("click", ()=>{
    // быстрый репост без текста
    addRepost({ userId: me.id, originalPostId: p.repostOf ? p.repostOf : p.id, text: "" });
    toast("Репост сделан");
    renderFeed();
    renderProfileIfOpen();
  });

  return wrap;
}

function renderPostMedia(media){
  if (!media || media.length === 0) return "";
  const items = media.map(m=>{
    if (m.type === "image"){
      return `<div class="mediaItem"><img src="${m.dataUrl}" alt="photo" loading="lazy"/></div>`;
    }
    return `<div class="mediaItem"><video src="${m.dataUrl}" controls playsinline></video></div>`;
  }).join("");
  return `<div class="postMedia">${items}</div>`;
}

// PROFILE
function renderProfileIfOpen(){
  if (!profileView.classList.contains("hidden")) renderProfile();
}
function renderProfile(){
  const me = requireAuth(); if (!me) return;
  const users = getUsers();
  const posts = getPosts();
  const follows = getFollows();
  const following = (follows[me.id] || []);
  const followersCount = Object.values(follows).filter(arr => arr.includes(me.id)).length;

  $("#profileAvatar").textContent = (me.name||me.username).slice(0,1).toUpperCase();
  $("#profileName").textContent = me.name;
  $("#profileUser").textContent = "@" + me.username;

  const myPosts = posts.filter(p => p.userId === me.id);
  $("#profileStats").textContent = `Постов: ${myPosts.length} · Подписки: ${following.length} · Подписчики: ${followersCount}`;

  myPostsEl.innerHTML = "";
  if (myPosts.length === 0){
    myPostsEl.innerHTML = `<div class="muted">Постов пока нет.</div>`;
    return;
  }
  for (const p of myPosts){
    myPostsEl.appendChild(postCard(p, me, users));
  }
}

// EXPLORE
function renderExplore(){
  const me = currentUser();
  if (!me) return;

  const q = (searchUsers.value || "").trim().toLowerCase();
  const users = getUsers()
    .filter(u => u.id !== me.id)
    .filter(u => !q || u.username.includes(q) || (u.name||"").toLowerCase().includes(q));

  exploreList.innerHTML = "";
  if (users.length === 0){
    exploreList.innerHTML = `<div class="muted">Никого не найдено.</div>`;
    return;
  }

  for (const u of users){
    exploreList.appendChild(userRow(me, u));
  }
}

function renderSuggestions(){
  const me = currentUser();
  if (!me) return;

  const users = getUsers().filter(u => u.id !== me.id);
  // simple: show first 5 not followed
  const sug = users.filter(u => !isFollowing(me.id, u.id)).slice(0, 5);

  suggestionsEl.innerHTML = "";
  if (sug.length === 0){
    suggestionsEl.innerHTML = `<div class="muted small">Пока нет рекомендаций.</div>`;
    return;
  }
  for (const u of sug){
    const row = userRow(me, u, true);
    suggestionsEl.appendChild(row);
  }
}

function renderFollowing(){
  const me = currentUser();
  if (!me) return;

  const users = getUsers();
  const follows = getFollows();
  const arr = follows[me.id] || [];
  const list = arr.map(id => users.find(u => u.id === id)).filter(Boolean);

  followingList.innerHTML = "";
  if (list.length === 0){
    followingList.innerHTML = `<div class="muted">Ты ни на кого не подписан.</div>`;
    return;
  }
  for (const u of list){
    followingList.appendChild(userRow(me, u));
  }
}

function userRow(me, u, compact=false){
  const div = document.createElement("div");
  div.className = compact ? "item" : "item";
  div.innerHTML = `
    <div class="itemLeft">
      <div class="avatar">${esc((u.name||u.username).slice(0,1).toUpperCase())}</div>
      <div>
        <div class="itemTitle">${esc(u.name)}</div>
        <div class="itemSub">@${esc(u.username)}</div>
      </div>
    </div>
    <button class="btn ${isFollowing(me.id, u.id) ? "" : "primary"}" data-f>
      ${isFollowing(me.id, u.id) ? "Отписаться" : "Подписаться"}
    </button>
  `;
  div.querySelector("[data-f]").addEventListener("click", ()=>{
    toggleFollow(me.id, u.id);
    renderExplore();
    renderFollowing();
    renderSuggestions();
    renderFeed();
  });
  return div;
}

// AUTH forms
$("#registerForm").addEventListener("submit", (e)=>{
  e.preventDefault();
  const name = $("#regName").value.trim();
  const username = $("#regUsername").value.trim().toLowerCase();
  const password = $("#regPassword").value;

  if (!name || !username || !password) return;

  const users = getUsers();
  if (users.some(u => u.username === username)){
    toast("Логин занят");
    return;
  }
  const user = { id: uid("u"), name, username, pass: pseudoHash(password), createdAt: nowISO() };
  users.push(user);
  setUsers(users);
  setSession({ userId: user.id });

  toast("Аккаунт создан ✅");
  $("#registerForm").reset();
  showFeed();
});

$("#loginForm").addEventListener("submit", (e)=>{
  e.preventDefault();
  const username = $("#loginUsername").value.trim().toLowerCase();
  const password = $("#loginPassword").value;

  const user = getUsers().find(u => u.username === username);
  if (!user || user.pass !== pseudoHash(password)){
    toast("Неверный логин или пароль");
    return;
  }
  setSession({ userId: user.id });
  toast("Вход выполнен ✅");
  $("#loginForm").reset();
  showFeed();
});

btnLogout.addEventListener("click", ()=>{
  clearSession();
  toast("Вы вышли");
  showAuth();
});

// chips
chipFollowing.addEventListener("click", ()=>{
  feedMode = "following";
  chipFollowing.classList.add("active");
  chipAll.classList.remove("active");
  renderFeed();
});
chipAll.addEventListener("click", ()=>{
  feedMode = "all";
  chipAll.classList.add("active");
  chipFollowing.classList.remove("active");
  renderFeed();
});

// nav buttons
navFeed.addEventListener("click", showFeed);
navExplore.addEventListener("click", showExplore);
navProfile.addEventListener("click", showProfile);
navFollowing.addEventListener("click", showFollowing);
searchUsers.addEventListener("input", renderExplore);

// composer modal
function openComposer(){
  const me = requireAuth(); if (!me) return;
  composerModal.classList.remove("hidden");
  postText.focus();
}
function closeComposer(){
  composerModal.classList.add("hidden");
}

btnOpenComposer.addEventListener("click", openComposer);
btnCloseComposer.addEventListener("click", closeComposer);
composerModal.addEventListener("click", (e)=>{
  if (e.target === composerModal) closeComposer();
});

btnClearMedia.addEventListener("click", ()=>{
  composerMedia = [];
  postMedia.value = "";
  renderMediaPreview();
});

// media selection -> base64 dataUrls
postMedia.addEventListener("change", async ()=>{
  const files = Array.from(postMedia.files || []);
  if (files.length === 0) return;

  // simple limit
  const maxFiles = 4;
  const picked = files.slice(0, maxFiles);

  composerMedia = [];
  for (const f of picked){
    // limit size to reduce LS issues
    const maxSizeMB = 3;
    if (f.size > maxSizeMB * 1024 * 1024){
      toast(`Файл слишком большой: ${f.name} (лимит ~${maxSizeMB}MB)`);
      continue;
    }
    const type = f.type.startsWith("video/") ? "video" : "image";
    const dataUrl = await fileToDataURL(f);
    composerMedia.push({ type, dataUrl, name: f.name, size: f.size });
  }
  renderMediaPreview();
});

function fileToDataURL(file){
  return new Promise((resolve, reject)=>{
    const r = new FileReader();
    r.onload = ()=> resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

function renderMediaPreview(){
  mediaPreview.innerHTML = "";
  if (composerMedia.length === 0) return;

  for (const m of composerMedia){
    const div = document.createElement("div");
    div.className = "preview";
    div.innerHTML = m.type === "image"
      ? `<img src="${m.dataUrl}" alt="preview"/>`
      : `<video src="${m.dataUrl}" controls playsinline></video>`;
    mediaPreview.appendChild(div);
  }
}

// submit post
postForm.addEventListener("submit", (e)=>{
  e.preventDefault();
  const me = requireAuth(); if (!me) return;

  const text = postText.value.trim();
  if (!text && composerMedia.length === 0){
    toast("Добавь текст или медиа");
    return;
  }

  // extra protection against LS blowup
  const approxBytes = JSON.stringify(composerMedia).length + text.length;
  if (approxBytes > 2_000_000){
    toast("Слишком много медиа для localStorage. Уменьши файлы.");
    return;
  }

  addPost({ userId: me.id, text, media: composerMedia });
  toast("Пост опубликован");
  postText.value = "";
  composerMedia = [];
  postMedia.value = "";
  renderMediaPreview();
  closeComposer();

  renderFeed();
  renderProfileIfOpen();
});

// boot
(function init(){
  const me = currentUser();
  if (me) showFeed();
  else showAuth();
})();
const regAvatarInput = document.querySelector("#regAvatar");
const avatarPreview = document.querySelector("#avatarPreview");

if (regAvatarInput && avatarPreview) {
  regAvatarInput.addEventListener("change", async () => {
    const file = regAvatarInput.files?.[0];
    if (!file) { regAvatarDataUrl = ""; avatarPreview.textContent = "?"; return; }

    // лимит размера (например 1MB)
    const max = 1 * 1024 * 1024;
    if (file.size > max) {
      alert("Файл слишком большой. Выбери до 1MB.");
      regAvatarInput.value = "";
      regAvatarDataUrl = "";
      avatarPreview.textContent = "?";
      return;
    }

    regAvatarDataUrl = await fileToDataURL(file);

    avatarPreview.innerHTML = `<img src="${regAvatarDataUrl}" alt="avatar">`;
  });
}

// если у тебя уже есть fileToDataURL — не добавляй второй раз
function fileToDataURL(file){
  return new Promise((resolve, reject)=>{
    const r = new FileReader();
    r.onload = ()=> resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}
const user = {
  id: uid("u"),
  name,
  username,
  pass: pseudoHash(password),
  createdAt: nowISO(),
  avatar: regAvatarDataUrl || ""   // ✅ вот это
};
regAvatarDataUrl = "";
if (regAvatarInput) regAvatarInput.value = "";
if (avatarPreview) avatarPreview.textContent = "?";
if (me.avatar) {
  meAvatar.innerHTML = `<img src="${me.avatar}" alt="me" style="width:100%;height:100%;object-fit:cover;display:block;border-radius:14px;">`;
} else {
  meAvatar.textContent = (me.name || me.username).slice(0,1).toUpperCase();
}
const aLetter = (author.name || author.username).slice(0,1).toUpperCase();
const aAvatar = author.avatar
  ? `<img src="${author.avatar}" alt="a" style="width:100%;height:100%;object-fit:cover;display:block;border-radius:14px;">`
  : esc(aLetter);

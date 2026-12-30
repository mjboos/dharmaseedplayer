import { createPlaylistStore } from "./playlist.js";
import { makeReorderable } from "./reorder.js";
import { linkTo, copyLink } from "./share.js";

const store = createPlaylistStore(localStorage);

const listEl = document.getElementById("queue-list");
const countEl = document.getElementById("queue-count");
const panel = document.getElementById("queue-panel");
const toggleBtn = document.getElementById("queue-btn");
const closeBtn = document.getElementById("queue-close");
const switchBtn = document.getElementById("playlist-switch-btn");
const activeNameEl = document.getElementById("playlist-active-name");
const picker = document.getElementById("playlist-picker");
const pickerList = document.getElementById("playlist-picker-list");
const newPlaylistBtn = document.getElementById("new-playlist-btn");
const toolbar = document.getElementById("playlist-toolbar");
const talkCountEl = document.getElementById("playlist-talk-count");
const deleteActiveBtn = document.getElementById("playlist-delete-btn");

let onPlayCallback = null;
let onOpenRetreatCallback = null;

function showTalkList() {
  picker.classList.add("hidden");
  toolbar.hidden = false;
  listEl.classList.remove("hidden");
}

function showPicker() {
  renderPicker();
  picker.classList.remove("hidden");
  toolbar.hidden = true;
  listEl.classList.add("hidden");
}

toggleBtn.addEventListener("click", () => {
  panel.classList.toggle("hidden");
  // Always start on the talk list view, not the picker
  showTalkList();
});
closeBtn.addEventListener("click", () => panel.classList.add("hidden"));

// Toggle between picker and talk list
switchBtn.addEventListener("click", () => {
  const showingPicker = !picker.classList.contains("hidden");
  if (showingPicker) showTalkList();
  else showPicker();
});

// The Queue always exists, so it can only be emptied
deleteActiveBtn.addEventListener("click", () => {
  const pl = store.getPlaylist(store.getActivePlaylistId());
  if (pl.id === "queue") {
    if (!confirm(`Remove all ${talkCount(pl.talks)} from the queue?`)) return;
    store.clearPlaylist(pl.id);
    render();
  } else if (confirmAndDelete(pl)) {
    showPicker();
  }
});

makeReorderable(listEl, {
  handleSelector: ".queue-drag",
  onMove: (el, toIndex) => {
    store.moveTalk(store.getActivePlaylistId(), Number(el.dataset.talkId), toIndex);
  },
});

newPlaylistBtn.addEventListener("click", () => {
  const name = prompt("Playlist name:");
  if (!name || !name.trim()) return;
  const id = store.createPlaylist(name.trim());
  store.setActivePlaylist(id);
  showTalkList();
  render();
});

export function initQueue({ onPlay, onOpenRetreat }) {
  onPlayCallback = onPlay;
  onOpenRetreatCallback = onOpenRetreat;
  updateHeader();
  render();
}

export function add(talk) {
  store.addTalk(store.getActivePlaylistId(), talk);
  render();
}

export function addAll(talks) {
  store.addTalks(store.getActivePlaylistId(), talks);
  render();
}

export function addToPlaylist(playlistId, talk) {
  store.addTalk(playlistId, talk);
  if (playlistId === store.getActivePlaylistId()) render();
}

export function remove(id) {
  store.removeTalk(store.getActivePlaylistId(), id);
  render();
}

export function nextAfter(talkId) {
  return store.getNext(store.getActivePlaylistId(), talkId);
}

export function getAll() {
  return store.getAll(store.getActivePlaylistId());
}

export function findById(id) {
  return store.findById(store.getActivePlaylistId(), id);
}

export function getPlaylists() {
  return store.getPlaylists();
}

function talkCount(talks) {
  return `${talks.length} talk${talks.length !== 1 ? "s" : ""}`;
}

/** Deletes the playlist if the user confirms. Returns whether it was deleted. */
function confirmAndDelete(pl) {
  const contents = pl.talks.length ? ` and its ${talkCount(pl.talks)}` : "";
  if (!confirm(`Delete "${pl.name}"${contents}?`)) return false;
  store.deletePlaylist(pl.id);
  render();
  return true;
}

function updateHeader() {
  const pl = store.getPlaylist(store.getActivePlaylistId());
  activeNameEl.textContent = pl ? pl.name : "Queue";
  updateToggleCount();
}

function updateToggleCount() {
  const total = store.getPlaylists().reduce((sum, pl) => sum + pl.talks.length, 0);
  countEl.textContent = String(total);
}

function renderPicker() {
  const playlists = store.getPlaylists();
  const activeId = store.getActivePlaylistId();
  pickerList.innerHTML = "";

  for (const pl of playlists) {
    const el = document.createElement("div");
    el.className = "playlist-picker-item" + (pl.id === activeId ? " active" : "");

    const btn = document.createElement("button");
    btn.className = "playlist-picker-btn";
    btn.innerHTML = `
      <span class="playlist-picker-name">${esc(pl.name)}</span>
      <span class="playlist-picker-count">${talkCount(pl.talks)}</span>
    `;
    btn.addEventListener("click", () => {
      store.setActivePlaylist(pl.id);
      showTalkList();
      render();
    });
    el.appendChild(btn);

    // Actions for custom playlists (not queue)
    if (pl.id !== "queue") {
      const actions = document.createElement("div");
      actions.className = "playlist-picker-actions";

      const renameBtn = document.createElement("button");
      renameBtn.className = "playlist-action-btn";
      renameBtn.textContent = "Rename";
      renameBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const name = prompt("New name:", pl.name);
        if (!name || !name.trim()) return;
        store.renamePlaylist(pl.id, name.trim());
        updateHeader();
        renderPicker();
      });

      const deleteBtn = document.createElement("button");
      deleteBtn.className = "playlist-action-btn delete";
      deleteBtn.textContent = "Delete";
      deleteBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (confirmAndDelete(pl)) renderPicker();
      });

      actions.appendChild(renameBtn);
      actions.appendChild(deleteBtn);
      el.appendChild(actions);
    }

    pickerList.appendChild(el);
  }
}

function render() {
  const activeId = store.getActivePlaylistId();
  const talks = store.getAll(activeId);
  updateHeader();

  talkCountEl.textContent = talkCount(talks);
  deleteActiveBtn.textContent = activeId === "queue" ? "Clear queue" : "Delete playlist";
  deleteActiveBtn.hidden = activeId === "queue" && talks.length === 0;

  if (talks.length === 0) {
    listEl.innerHTML = '<div class="empty-state">Playlist is empty</div>';
    return;
  }

  listEl.innerHTML = "";
  talks.forEach((talk) => {
    const el = document.createElement("div");
    el.className = "queue-item";
    el.dataset.talkId = talk.id;
    el.innerHTML = `
      <button class="queue-drag" title="Drag to reorder" aria-label="Reorder: drag, or use the up and down arrow keys"></button>
      <div class="queue-item-info">
        <div class="queue-item-title">${esc(talk.title)}</div>
        <div class="queue-item-teacher">${esc(talk.teacher)}</div>
        <div class="queue-item-links">
          ${talk.retreatId ? '<button class="queue-item-link queue-retreat">Retreat</button>' : ""}
          <button class="queue-item-link queue-share" title="Copy link to talk">Share</button>
        </div>
      </div>
      <button class="queue-play" title="Play">&#9654;</button>
      <button class="queue-remove" title="Remove">&times;</button>
    `;
    el.querySelector(".queue-play").addEventListener("click", () => {
      if (onPlayCallback) onPlayCallback(talk);
    });
    const retreatBtn = el.querySelector(".queue-retreat");
    if (retreatBtn) {
      retreatBtn.title = talk.retreatTitle ? `Go to retreat: ${talk.retreatTitle}` : "Go to retreat";
      retreatBtn.addEventListener("click", () => {
        panel.classList.add("hidden");
        if (onOpenRetreatCallback) onOpenRetreatCallback(talk);
      });
    }
    const shareBtn = el.querySelector(".queue-share");
    shareBtn.addEventListener("click", () => copyLink(linkTo(`talk/${talk.id}`), shareBtn));
    el.querySelector(".queue-remove").addEventListener("click", () => {
      remove(talk.id);
    });
    listEl.appendChild(el);
  });
}

function esc(str) {
  const d = document.createElement("div");
  d.textContent = str;
  return d.innerHTML;
}

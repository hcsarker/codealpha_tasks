const socket = io();

// State
let token = localStorage.getItem('rtc_token');
let currentUser = JSON.parse(localStorage.getItem('rtc_user'));
let currentRoomId = null;
let currentRoomPasscode = '';

// Modules
let webrtcManager = null;
let whiteboard = null;

// DOM Elements
const authScreen = document.getElementById('authScreen');
const lobbyScreen = document.getElementById('lobbyScreen');
const roomScreen = document.getElementById('roomScreen');

const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const showRegisterBtn = document.getElementById('showRegister');
const showLoginBtn = document.getElementById('showLogin');

const joinRoomForm = document.getElementById('joinRoomForm');
const chatMessagesEl = document.getElementById('chatMessages');

// Initialize
init();

function init() {
  setupEventListeners();

  if (token && currentUser) {
    showLobbyScreen();
  } else {
    showAuthScreen();
  }

  // Socket listeners
  setupSocketListeners();
}

function setupEventListeners() {
  // Auth view toggles
  showRegisterBtn.addEventListener('click', (e) => {
    e.preventDefault();
    loginForm.style.display = 'none';
    registerForm.style.display = 'block';
  });

  showLoginBtn.addEventListener('click', (e) => {
    e.preventDefault();
    registerForm.style.display = 'none';
    loginForm.style.display = 'block';
  });

  // Auth form submissions
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed');

      saveAuth(data.user, data.token);
      showLobbyScreen();
      showToast('Logged in successfully!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('regUsername').value;
    const email = document.getElementById('regEmail').value;
    const password = document.getElementById('regPassword').value;

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, email, password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Registration failed');

      saveAuth(data.user, data.token);
      showLobbyScreen();
      showToast('Account created!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('logoutBtn').addEventListener('click', () => {
    localStorage.removeItem('rtc_token');
    localStorage.removeItem('rtc_user');
    token = null;
    currentUser = null;
    showAuthScreen();
  });

  // Join Room
  joinRoomForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const roomId = document.getElementById('roomIdInput').value.trim();
    const passcode = document.getElementById('roomPasscodeInput').value.trim();

    if (!roomId) return showToast('Please enter a Room ID', 'error');

    currentRoomId = roomId;
    currentRoomPasscode = passcode || 'codealpha_default_e2e_key_2026';

    // Initialize Web Crypto key for E2E encryption
    await cryptoManager.initKey(currentRoomPasscode);

    showRoomScreen();
  });

  // Call Controls
  document.getElementById('toggleMicBtn').addEventListener('click', () => {
    if (!webrtcManager) return;
    const isMuted = webrtcManager.toggleAudio();
    const btn = document.getElementById('toggleMicBtn');
    btn.classList.toggle('off', isMuted);
    btn.querySelector('i').className = isMuted ? 'fa-solid fa-microphone-slash' : 'fa-solid fa-microphone';
    showToast(isMuted ? 'Microphone Muted' : 'Microphone Unmuted');
  });

  document.getElementById('toggleCamBtn').addEventListener('click', () => {
    if (!webrtcManager) return;
    const isOff = webrtcManager.toggleVideo();
    const btn = document.getElementById('toggleCamBtn');
    btn.classList.toggle('off', isOff);
    btn.querySelector('i').className = isOff ? 'fa-solid fa-video-slash' : 'fa-solid fa-video';
    showToast(isOff ? 'Camera Disabled' : 'Camera Enabled');
  });

  document.getElementById('shareScreenBtn').addEventListener('click', async () => {
    if (!webrtcManager) return;
    const isSharing = await webrtcManager.toggleScreenShare();
    const btn = document.getElementById('shareScreenBtn');
    btn.classList.toggle('active', isSharing);
  });

  document.getElementById('toggleWhiteboardBtn').addEventListener('click', () => {
    const drawer = document.getElementById('whiteboardDrawer');
    drawer.classList.toggle('active');
    if (whiteboard) whiteboard.resizeCanvas();
  });

  document.getElementById('toggleChatBtn').addEventListener('click', () => {
    const sidebar = document.getElementById('chatSidebar');
    sidebar.classList.toggle('active');
  });

  document.getElementById('leaveCallBtn').addEventListener('click', () => {
    location.reload();
  });

  // Whiteboard Toolbar Actions
  document.querySelectorAll('.wb-tool-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.wb-tool-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      if (whiteboard) whiteboard.currentTool = btn.dataset.tool;
    });
  });

  document.getElementById('wbColorPicker').addEventListener('input', (e) => {
    if (whiteboard) whiteboard.currentColor = e.target.value;
  });

  document.getElementById('wbBrushWidth').addEventListener('input', (e) => {
    if (whiteboard) whiteboard.currentWidth = parseInt(e.target.value);
  });

  document.getElementById('wbClearBtn').addEventListener('click', () => {
    if (whiteboard) whiteboard.clearCanvas(true);
  });

  // Encrypted Chat Input
  document.getElementById('sendChatBtn').addEventListener('click', sendEncryptedChatMessage);
  document.getElementById('chatInput').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') sendEncryptedChatMessage();
  });

  // File Upload Handling
  document.getElementById('fileUploadInput').addEventListener('change', handleFileUpload);
}

function setupSocketListeners() {
  socket.on('all_peers', (peers) => {
    peers.forEach(peer => {
      webrtcManager.createPeerConnection(peer.socketId, peer.username, true);
    });
  });

  socket.on('user_joined', ({ socketId, username }) => {
    showToast(`${username} joined the room`);
  });

  socket.on('signal_offer', ({ callerSocketId, offer }) => {
    webrtcManager.handleOffer(callerSocketId, offer);
  });

  socket.on('signal_answer', ({ responderSocketId, answer }) => {
    webrtcManager.handleAnswer(responderSocketId, answer);
  });

  socket.on('signal_ice_candidate', ({ senderSocketId, candidate }) => {
    webrtcManager.handleIceCandidate(senderSocketId, candidate);
  });

  socket.on('user_left', ({ socketId }) => {
    webrtcManager.removePeer(socketId);
    showToast('A participant left the room');
  });

  // Whiteboard sync
  socket.on('whiteboard_draw', (drawData) => {
    if (whiteboard) whiteboard.handleRemoteDraw(drawData);
  });

  socket.on('whiteboard_clear', () => {
    if (whiteboard) whiteboard.clearCanvas(false);
  });

  // Encrypted Chat Sync
  socket.on('encrypted_chat_message', async ({ encryptedPayload, sender, timestamp }) => {
    const decryptedText = await cryptoManager.decrypt(encryptedPayload.ciphertext, encryptedPayload.iv);
    appendChatMessage(sender, decryptedText, timestamp, sender === currentUser.username);
  });

  // File Share Broadcast
  socket.on('file_shared', (fileData) => {
    appendFileMessage(fileData);
  });
}

function saveAuth(user, jwtToken) {
  currentUser = user;
  token = jwtToken;
  localStorage.setItem('rtc_user', JSON.stringify(user));
  localStorage.setItem('rtc_token', jwtToken);
}

function showAuthScreen() {
  authScreen.style.display = 'flex';
  lobbyScreen.style.display = 'none';
  roomScreen.style.display = 'none';
}

function showLobbyScreen() {
  authScreen.style.display = 'none';
  lobbyScreen.style.display = 'flex';
  roomScreen.style.display = 'none';
  document.getElementById('lobbyUserName').innerText = currentUser.username;
}

async function showRoomScreen() {
  lobbyScreen.style.display = 'none';
  roomScreen.style.display = 'flex';
  document.getElementById('roomDisplayId').innerText = currentRoomId;

  // Initialize WebRTC
  webrtcManager = new WebRTCManager(() => socket, 'videoGrid', (count) => {
    document.getElementById('participantCount').innerText = `${count} User${count > 1 ? 's' : ''}`;
  });

  await webrtcManager.startLocalStream();

  // Initialize Whiteboard
  whiteboard = new Whiteboard('whiteboardCanvas', () => socket, () => currentRoomId);

  // Join Socket Room
  socket.emit('join_room', {
    roomId: currentRoomId,
    username: currentUser.username
  });

  showToast(`Joined Room #${currentRoomId} with E2E Encryption active!`);
}

async function sendEncryptedChatMessage() {
  const input = document.getElementById('chatInput');
  const text = input.value.trim();
  if (!text || !currentRoomId) return;

  try {
    const encryptedPayload = await cryptoManager.encrypt(text);
    socket.emit('encrypted_chat_message', {
      roomId: currentRoomId,
      encryptedPayload,
      sender: currentUser.username
    });
    input.value = '';
  } catch (err) {
    showToast('Failed to encrypt message', 'error');
  }
}

function appendChatMessage(sender, text, timestamp, isMe) {
  const msgDiv = document.createElement('div');
  msgDiv.className = `chat-msg ${isMe ? 'me' : ''}`;
  msgDiv.innerHTML = `
    <div class="msg-header">
      <span class="sender">${escapeHtml(sender)}</span>
      <span class="time">${timestamp}</span>
      <span class="lock-tag" title="256-bit AES-GCM Encrypted"><i class="fa-solid fa-lock"></i></span>
    </div>
    <div class="msg-text">${escapeHtml(text)}</div>
  `;
  chatMessagesEl.appendChild(msgDiv);
  chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
}

async function handleFileUpload(e) {
  const file = e.target.files[0];
  if (!file) return;

  const formData = new FormData();
  formData.append('file', file);

  try {
    showToast('Uploading file...');
    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` },
      body: formData
    });
    const fileData = await res.json();
    if (!res.ok) throw new Error(fileData.error);

    socket.emit('file_shared', { roomId: currentRoomId, ...fileData });
    showToast('File shared successfully!');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function appendFileMessage(fileData) {
  const msgDiv = document.createElement('div');
  msgDiv.className = 'chat-msg file-msg';
  msgDiv.innerHTML = `
    <div class="msg-header">
      <span class="sender">${escapeHtml(fileData.sender)}</span>
      <span class="time">Shared File</span>
    </div>
    <div class="file-box">
      <i class="fa-solid fa-file-lines file-icon"></i>
      <div class="file-info">
        <div class="filename">${escapeHtml(fileData.filename)}</div>
        <div class="filesize">${(fileData.size / 1024).toFixed(1)} KB</div>
      </div>
      <a href="${fileData.url}" download target="_blank" class="download-btn"><i class="fa-solid fa-download"></i></a>
    </div>
  `;
  chatMessagesEl.appendChild(msgDiv);
  chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
}

function showToast(msg, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = 'toast';
  if (type === 'error') toast.style.borderColor = '#ef4444';
  toast.innerText = msg;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m]));
}

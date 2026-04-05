// Socket.io connection
const socket = io();

// DOM elements
const joinModal = document.getElementById('join-modal');
const usernameInput = document.getElementById('username-input');
const roomInput = document.getElementById('room-input');
const joinBtn = document.getElementById('join-btn');
const canvas = document.getElementById('whiteboard');
const ctx = canvas.getContext('2d');
const roomNameDisplay = document.getElementById('room-name');
const userCountDisplay = document.getElementById('user-count');
const usersListDiv = document.getElementById('users-list');
const connectionStatus = document.getElementById('connection-status');
const canvasInfo = document.getElementById('canvas-info');

// Chat elements
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const sendChatBtn = document.getElementById('send-chat');
const themeToggle = document.getElementById('theme-toggle');

// Tab switching
const tabBtns = document.querySelectorAll('.tab-btn');
const tabContents = document.querySelectorAll('.tab-content');

// Tool elements
const penTool = document.getElementById('pen-tool');
const eraserTool = document.getElementById('eraser-tool');
const colorPicker = document.getElementById('color-picker');
const colorBtns = document.querySelectorAll('.color-btn');
const brushSize = document.getElementById('brush-size');
const brushSizeDisplay = document.getElementById('brush-size-display');
const undoBtn = document.getElementById('undo-btn');
const clearBtn = document.getElementById('clear-btn');
const downloadBtn = document.getElementById('download-btn');

let roomId = '';
let username = '';
let isDrawing = false;
let currentTool = 'pen';
let currentColor = '#000000';
let currentSize = 3;
let lastX = 0;
let lastY = 0;

// Initialize dark mode from localStorage
if (localStorage.getItem('darkMode') === 'true') {
  document.body.classList.add('dark-mode');
  themeToggle.textContent = '☀️';
}

// Setup canvas
function setupCanvas() {
  canvas.width = canvas.offsetWidth;
  canvas.height = canvas.offsetHeight;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

setupCanvas();
window.addEventListener('resize', setupCanvas);

// Show join modal on load
window.addEventListener('load', () => {
  joinModal.style.display = 'flex';
  usernameInput.focus();
});

// Handle Enter key in inputs
usernameInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') roomInput.focus();
});

roomInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') joinRoom();
});

// Join room
joinBtn.addEventListener('click', joinRoom);

function joinRoom() {
  const usernameValue = usernameInput.value.trim();
  const roomValue = roomInput.value.trim();

  if (!roomValue) {
    alert('Please enter a room name');
    return;
  }

  username = usernameValue || `User-${Math.random().toString(36).substr(2, 4)}`;
  roomId = roomValue;

  // Get user ID from localStorage if logged in
  const user = JSON.parse(localStorage.getItem('user') || 'null');
  const userId = user ? user._id : null;

  socket.emit('join-room', {
    roomId: roomId,
    username: username,
    type: 'whiteboard',
    userId: userId
  });

  roomNameDisplay.textContent = roomId;
  joinModal.style.display = 'none';
}

// Load existing whiteboard
socket.on('load-whiteboard', (drawing) => {
  drawing.forEach(data => drawLine(data, false));
});

// Reload whiteboard (for undo)
socket.on('reload-whiteboard', (drawing) => {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawing.forEach(data => drawLine(data, false));
});

// Drawing functions
canvas.addEventListener('mousedown', startDrawing);
canvas.addEventListener('mousemove', draw);
canvas.addEventListener('mouseup', stopDrawing);
canvas.addEventListener('mouseout', stopDrawing);

// Touch support
canvas.addEventListener('touchstart', (e) => {
  e.preventDefault();
  const touch = e.touches[0];
  const mouseEvent = new MouseEvent('mousedown', {
    clientX: touch.clientX,
    clientY: touch.clientY
  });
  canvas.dispatchEvent(mouseEvent);
});

canvas.addEventListener('touchmove', (e) => {
  e.preventDefault();
  const touch = e.touches[0];
  const mouseEvent = new MouseEvent('mousemove', {
    clientX: touch.clientX,
    clientY: touch.clientY
  });
  canvas.dispatchEvent(mouseEvent);
});

canvas.addEventListener('touchend', (e) => {
  e.preventDefault();
  const mouseEvent = new MouseEvent('mouseup', {});
  canvas.dispatchEvent(mouseEvent);
});

function startDrawing(e) {
  isDrawing = true;
  const rect = canvas.getBoundingClientRect();
  lastX = e.clientX - rect.left;
  lastY = e.clientY - rect.top;
}

function draw(e) {
  if (!isDrawing) return;

  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;

  const drawData = {
    roomId: roomId,
    x0: lastX,
    y0: lastY,
    x1: x,
    y1: y,
    color: currentTool === 'eraser' ? '#FFFFFF' : currentColor,
    size: currentTool === 'eraser' ? currentSize * 3 : currentSize
  };

  drawLine(drawData, true);
  socket.emit('draw', drawData);

  lastX = x;
  lastY = y;
}

function stopDrawing() {
  isDrawing = false;
}

function drawLine(data, isLocal) {
  ctx.beginPath();
  ctx.strokeStyle = data.color;
  ctx.lineWidth = data.size;
  ctx.moveTo(data.x0, data.y0);
  ctx.lineTo(data.x1, data.y1);
  ctx.stroke();
  ctx.closePath();
}

// Receive drawing from other users
socket.on('draw', (data) => {
  drawLine(data, false);
});

// Tool selection
penTool.addEventListener('click', () => {
  currentTool = 'pen';
  penTool.classList.add('active');
  eraserTool.classList.remove('active');
  canvasInfo.textContent = 'Draw mode • Click and drag to draw';
});

eraserTool.addEventListener('click', () => {
  currentTool = 'eraser';
  eraserTool.classList.add('active');
  penTool.classList.remove('active');
  canvasInfo.textContent = 'Eraser mode • Click and drag to erase';
});

// Color selection
colorPicker.addEventListener('change', (e) => {
  currentColor = e.target.value;
});

colorBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    currentColor = btn.dataset.color;
    colorPicker.value = currentColor;
  });
});

// Brush size
brushSize.addEventListener('input', (e) => {
  currentSize = parseInt(e.target.value);
  brushSizeDisplay.textContent = currentSize;
});

// Undo
undoBtn.addEventListener('click', () => {
  socket.emit('undo', roomId);
});

// Clear whiteboard
clearBtn.addEventListener('click', () => {
  if (confirm('Are you sure you want to clear the whiteboard for everyone?')) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    socket.emit('clear-whiteboard', roomId);
  }
});

// Clear whiteboard from server
socket.on('clear-whiteboard', () => {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
});

// Download whiteboard
downloadBtn.addEventListener('click', () => {
  const link = document.createElement('a');
  link.download = `whiteboard-${roomId}.png`;
  link.href = canvas.toDataURL();
  link.click();
  showNotification('Whiteboard downloaded!', 'success');
});

// Dark mode toggle
themeToggle.addEventListener('click', () => {
  document.body.classList.toggle('dark-mode');
  const isDark = document.body.classList.contains('dark-mode');
  themeToggle.textContent = isDark ? '☀️' : '🌙';
  localStorage.setItem('darkMode', isDark);
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey) {
    switch(e.key.toLowerCase()) {
      case 'z':
        e.preventDefault();
        undoBtn.click();
        break;
      case 's':
        e.preventDefault();
        downloadBtn.click();
        break;
    }
  }
  
  // Tool shortcuts
  if (!chatInput.matches(':focus')) {
    switch(e.key.toLowerCase()) {
      case 'p':
        penTool.click();
        break;
      case 'e':
        eraserTool.click();
        break;
      case 'c':
        e.preventDefault();
        if (confirm('Clear whiteboard?')) clearBtn.click();
        break;
    }
  }
});

// Utility functions
function playNotificationSound() {
  try {
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    oscillator.frequency.value = 800;
    oscillator.type = 'sine';
    
    gainNode.gain.setValueAtTime(0.1, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.1);
    
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.1);
  } catch (e) {
    // Audio not supported
  }
}

// Update user list
socket.on('user-list-update', (users) => {
  userCountDisplay.textContent = users.length;
  usersListDiv.innerHTML = users.map((user, index) => {
    const color = generateColorFromString(user);
    return `<div class="user-item">
      <div class="user-avatar" style="background-color: ${color}">${user.charAt(0).toUpperCase()}</div>
      <span class="user-name">${escapeHtml(user)}</span>
      ${user === username ? '<span class="you-badge">You</span>' : ''}
    </div>`;
  }).join('');
});

function generateColorFromString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E2', '#F8B739', '#52B788'];
  return colors[Math.abs(hash) % colors.length];
}

// Chat functionality
sendChatBtn.addEventListener('click', sendMessage);
chatInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

function sendMessage() {
  const text = chatInput.value.trim();
  if (text) {
    socket.emit('chat-message', { text });
    chatInput.value = '';
  }
}

socket.on('chat-message', (message) => {
  const isOwn = message.userId === socket.id;
  const messageDiv = document.createElement('div');
  messageDiv.className = `chat-message ${isOwn ? 'own-message' : ''}`;
  
  const time = new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const color = generateColorFromString(message.username);
  
  messageDiv.innerHTML = `
    <div class="message-header">
      <div class="message-avatar" style="background-color: ${color}">${message.username.charAt(0).toUpperCase()}</div>
      <strong>${escapeHtml(message.username)}</strong>
      <span class="message-time">${time}</span>
    </div>
    <div class="message-text">${escapeHtml(message.text)}</div>
  `;
  
  chatMessages.appendChild(messageDiv);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  
  if (!isOwn) {
    playNotificationSound();
  }
  
  const chatTab = document.querySelector('[data-tab="chat"]');
  if (!chatTab.classList.contains('active')) {
    chatTab.classList.add('has-notification');
  }
});

// Tab switching
tabBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    const tabName = btn.dataset.tab;
    
    tabBtns.forEach(b => b.classList.remove('active'));
    tabContents.forEach(c => c.classList.remove('active'));
    
    btn.classList.add('active');
    btn.classList.remove('has-notification');
    document.getElementById(`${tabName}-tab`).classList.add('active');
  });
});

// User joined notification
socket.on('user-joined', (username) => {
  showNotification(`${username} joined the room`, 'info');
  playNotificationSound();
});

// User left notification
socket.on('user-left', (username) => {
  showNotification(`${username} left the room`, 'info');
});

// Connection status
socket.on('connect', () => {
  connectionStatus.innerHTML = '🟢 Connected';
  connectionStatus.className = 'status connected';
});

socket.on('disconnect', () => {
  connectionStatus.innerHTML = '🔴 Disconnected';
  connectionStatus.className = 'status disconnected';
});

// Utility functions
function showNotification(message, type = 'info') {
  const notification = document.createElement('div');
  notification.className = `notification notification-${type}`;
  notification.textContent = message;
  document.body.appendChild(notification);
  
  setTimeout(() => {
    notification.classList.add('show');
  }, 10);
  
  setTimeout(() => {
    notification.classList.remove('show');
    setTimeout(() => notification.remove(), 300);
  }, 3000);
}

function escapeHtml(text) {
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return text.replace(/[&<>"']/g, m => map[m]);
}

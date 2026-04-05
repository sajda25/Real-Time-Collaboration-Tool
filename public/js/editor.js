// Socket.io connection
const socket = io();

// DOM elements
const joinModal = document.getElementById('join-modal');
const usernameInput = document.getElementById('username-input');
const roomInput = document.getElementById('room-input');
const joinBtn = document.getElementById('join-btn');
const editor = document.getElementById('editor');
const roomNameDisplay = document.getElementById('room-name');
const userCountDisplay = document.getElementById('user-count');
const usersListDiv = document.getElementById('users-list');
const connectionStatus = document.getElementById('connection-status');
const wordCount = document.getElementById('word-count');
const documentTitle = document.getElementById('document-title');
const saveBtn = document.getElementById('save-btn');
const exportTxtBtn = document.getElementById('export-txt-btn');
const exportPdfBtn = document.getElementById('export-pdf-btn');
const themeToggle = document.getElementById('theme-toggle');
const lastSavedSpan = document.getElementById('last-saved');
const cursorsContainer = document.getElementById('cursors-container');
const typingIndicators = document.getElementById('typing-indicators');

// Chat elements
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const sendChatBtn = document.getElementById('send-chat');

// Tab switching
const tabBtns = document.querySelectorAll('.tab-btn');
const tabContents = document.querySelectorAll('.tab-content');

let roomId = '';
let username = '';
let userColor = generateColor();
let isUpdating = false;
let typingTimeout = null;
let cursors = {};

// Initialize dark mode from localStorage
if (localStorage.getItem('darkMode') === 'true') {
  document.body.classList.add('dark-mode');
  themeToggle.textContent = '☀️';
}

// Generate random color for user avatar
function generateColor() {
  const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E2', '#F8B739', '#52B788'];
  return colors[Math.floor(Math.random() * colors.length)];
}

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
    type: 'document',
    userId: userId
  });

  roomNameDisplay.textContent = roomId;
  joinModal.style.display = 'none';
  editor.focus();
  
  // Add to recent rooms
  addToRecentRooms(roomId);
}

// Load existing document content
socket.on('load-document', (content) => {
  isUpdating = true;
  editor.innerHTML = content || '';
  updateWordCount();
  isUpdating = false;
});

// Handle document updates from other users
socket.on('document-update', (content) => {
  if (!isUpdating) {
    isUpdating = true;
    const selection = saveSelection();
    editor.innerHTML = content;
    restoreSelection(selection);
    updateWordCount();
    isUpdating = false;
  }
});

// Handle local edits
editor.addEventListener('input', () => {
  if (!isUpdating) {
    socket.emit('document-change', {
      roomId: roomId,
      content: editor.innerHTML
    });
    updateWordCount();
    
    // Emit typing indicator
    socket.emit('typing', true);
    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => {
      socket.emit('typing', false);
    }, 1000);
  }
});

// Cursor tracking
editor.addEventListener('mouseup', sendCursorPosition);
editor.addEventListener('keyup', sendCursorPosition);

function sendCursorPosition() {
  const selection = window.getSelection();
  if (selection.rangeCount > 0) {
    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    socket.emit('cursor-position', {
      position: {
        x: rect.left,
        y: rect.top
      },
      color: userColor
    });
  }
}

// Receive cursor updates
socket.on('cursor-update', (data) => {
  updateCursor(data.userId, data.username, data.position, data.color);
});

function updateCursor(userId, username, position, color) {
  let cursor = cursors[userId];
  if (!cursor) {
    cursor = document.createElement('div');
    cursor.className = 'remote-cursor';
    cursor.innerHTML = `
      <div class="cursor-pointer" style="background-color: ${color}"></div>
      <div class="cursor-label" style="background-color: ${color}">${escapeHtml(username)}</div>
    `;
    cursorsContainer.appendChild(cursor);
    cursors[userId] = cursor;
  }
  
  cursor.style.left = position.x + 'px';
  cursor.style.top = position.y + 'px';
  cursor.style.display = 'block';
  
  // Hide cursor after 3 seconds of inactivity
  cursor.dataset.timeout && clearTimeout(cursor.dataset.timeout);
  cursor.dataset.timeout = setTimeout(() => {
    cursor.style.display = 'none';
  }, 3000);
}

// Typing indicators
socket.on('user-typing', (data) => {
  updateTypingIndicator(data.userId, data.username, data.isTyping);
});

function updateTypingIndicator(userId, username, isTyping) {
  const existingIndicator = typingIndicators.querySelector(`[data-user-id="${userId}"]`);
  
  if (isTyping && !existingIndicator) {
    const indicator = document.createElement('div');
    indicator.className = 'typing-indicator';
    indicator.dataset.userId = userId;
    indicator.innerHTML = `<span class="typing-dots">${escapeHtml(username)} is typing</span>`;
    typingIndicators.appendChild(indicator);
  } else if (!isTyping && existingIndicator) {
    existingIndicator.remove();
  }
}

// Rich text formatting
const formatBtns = document.querySelectorAll('.format-btn');
formatBtns.forEach(btn => {
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    const command = btn.dataset.command;
    document.execCommand(command, false, null);
    editor.focus();
  });
});

const fontSize = document.getElementById('font-size');
fontSize.addEventListener('change', () => {
  document.execCommand('fontSize', false, fontSize.value);
  editor.focus();
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey) {
    switch(e.key.toLowerCase()) {
      case 's':
        e.preventDefault();
        saveDocument();
        break;
      case 'b':
        e.preventDefault();
        document.execCommand('bold');
        break;
      case 'i':
        e.preventDefault();
        document.execCommand('italic');
        break;
      case 'u':
        e.preventDefault();
        document.execCommand('underline');
        break;
    }
  }
});

// Update user list with avatars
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
  
  // Play sound notification (if not own message)
  if (!isOwn) {
    playNotificationSound();
  }
  
  // Show badge on chat tab if not active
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

// Word count
function updateWordCount() {
  const text = editor.innerText;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const chars = text.length;
  wordCount.textContent = `Words: ${words} | Characters: ${chars}`;
}

// Save document
saveBtn.addEventListener('click', saveDocument);

function saveDocument() {
  const content = editor.innerHTML;
  const title = documentTitle.value || 'document';
  
  localStorage.setItem(`doc_${roomId}`, JSON.stringify({
    title: title,
    content: content,
    timestamp: new Date().toISOString()
  }));
  
  lastSavedSpan.textContent = `Saved at ${new Date().toLocaleTimeString()}`;
  showNotification('Document saved locally!', 'success');
}

// Export as TXT
exportTxtBtn.addEventListener('click', () => {
  const content = editor.innerText;
  const title = documentTitle.value || 'document';
  const blob = new Blob([content], { type: 'text/plain' });
  downloadFile(blob, `${title}.txt`);
  showNotification('Document exported as TXT!', 'success');
});

// Export as PDF
exportPdfBtn.addEventListener('click', async () => {
  const title = documentTitle.value || 'document';
  showNotification('Generating PDF...', 'info');
  
  try {
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF();
    
    // Add title
    pdf.setFontSize(16);
    pdf.text(title, 20, 20);
    
    // Add content
    pdf.setFontSize(12);
    const content = editor.innerText;
    const lines = pdf.splitTextToSize(content, 170);
    pdf.text(lines, 20, 35);
    
    pdf.save(`${title}.pdf`);
    showNotification('Document exported as PDF!', 'success');
  } catch (error) {
    console.error('PDF export error:', error);
    showNotification('Error exporting PDF', 'error');
  }
});

// Dark mode toggle
themeToggle.addEventListener('click', () => {
  document.body.classList.toggle('dark-mode');
  const isDark = document.body.classList.contains('dark-mode');
  themeToggle.textContent = isDark ? '☀️' : '🌙';
  localStorage.setItem('darkMode', isDark);
});

// Recent rooms
function addToRecentRooms(roomId) {
  let recent = JSON.parse(localStorage.getItem('recentRooms') || '[]');
  recent = [roomId, ...recent.filter(r => r !== roomId)].slice(0, 5);
  localStorage.setItem('recentRooms', JSON.stringify(recent));
}

// Utility functions
function saveSelection() {
  const selection = window.getSelection();
  if (selection.rangeCount > 0) {
    return selection.getRangeAt(0).cloneRange();
  }
  return null;
}

function restoreSelection(range) {
  if (range) {
    try {
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    } catch (e) {
      // Selection restore failed, not critical
    }
  }
}

function downloadFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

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
    // Audio not supported, silent fail
  }
}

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

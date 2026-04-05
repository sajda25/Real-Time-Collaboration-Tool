require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);
const path = require('path');

// Import models
const Document = require('./models/Document');
const Whiteboard = require('./models/Whiteboard');
const Activity = require('./models/Activity');
const User = require('./models/User');

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true
})
.then(() => console.log('✅ MongoDB Connected'))
.catch(err => console.error('❌ MongoDB Connection Error:', err));

// Security middleware
app.use(helmet({
  contentSecurityPolicy: false // Allow inline scripts for Socket.io
}));
app.use(cors());
app.use(compression());

// Body parser middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});
app.use('/api/', limiter);

// API Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/documents', require('./routes/documents'));
app.use('/api/whiteboards', require('./routes/whiteboards'));
app.use('/api/analytics', require('./routes/analytics'));

// Serve static files from public directory
app.use(express.static('public'));

// Store active documents and their content (in-memory cache)
const documents = new Map();
// Store whiteboard data (in-memory cache)
const whiteboards = new Map();
// Store active users in each room
const rooms = new Map();

// Routes
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/editor', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'editor.html'));
});

app.get('/whiteboard', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'whiteboard.html'));
});

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Join a room (document or whiteboard)
  socket.on('join-room', async (data) => {
    const { roomId, username, type, userId } = data;
    socket.join(roomId);
    socket.roomId = roomId;
    socket.username = username || `User-${socket.id.substring(0, 4)}`;
    socket.roomType = type;
    socket.userId = userId;

    // Initialize room if it doesn't exist
    if (!rooms.has(roomId)) {
      rooms.set(roomId, new Set());
    }
    rooms.get(roomId).add({ id: socket.id, username: socket.username });

    try {
      // Load content from database
      if (type === 'document') {
        let doc = await Document.findOne({ roomId });
        
        // If document doesn't exist in DB, create it
        if (!doc) {
          const currentContent = documents.get(roomId) || '';
          doc = await Document.create({
            title: `Document ${roomId}`,
            roomId,
            content: currentContent,
            owner: userId || null
          });
        }
        
        // Cache in memory
        documents.set(roomId, doc.content);
        socket.emit('load-document', doc.content);

        // Log activity
        if (userId) {
          await Activity.create({
            user: userId,
            action: 'user_joined',
            target: 'document',
            targetId: doc._id,
            roomId
          });
        }
      } else if (type === 'whiteboard') {
        let board = await Whiteboard.findOne({ roomId });
        
        // If whiteboard doesn't exist in DB, create it
        if (!board) {
          const currentDrawing = whiteboards.get(roomId) || [];
          board = await Whiteboard.create({
            title: `Whiteboard ${roomId}`,
            roomId,
            drawingData: currentDrawing,
            owner: userId || null
          });
        }
        
        // Cache in memory
        whiteboards.set(roomId, board.drawingData);
        socket.emit('load-whiteboard', board.drawingData);

        // Log activity
        if (userId) {
          await Activity.create({
            user: userId,
            action: 'user_joined',
            target: 'whiteboard',
            targetId: board._id,
            roomId
          });
        }
      }
    } catch (error) {
      console.error('Error loading room data:', error);
      // Fall back to in-memory data
      if (type === 'document') {
        const currentContent = documents.get(roomId) || '';
        socket.emit('load-document', currentContent);
      } else if (type === 'whiteboard') {
        const currentDrawing = whiteboards.get(roomId) || [];
        socket.emit('load-whiteboard', currentDrawing);
      }
    }

    // Notify others about new user
    const userList = Array.from(rooms.get(roomId)).map(u => u.username);
    io.to(roomId).emit('user-list-update', userList);
    socket.to(roomId).emit('user-joined', socket.username);

    console.log(`${socket.username} joined room: ${roomId} (${type})`);
  });

  // Handle document changes
  socket.on('document-change', async (data) => {
    const { roomId, content } = data;
    documents.set(roomId, content);
    socket.to(roomId).emit('document-update', content);

    // Persist to database (debounced in production)
    try {
      const doc = await Document.findOne({ roomId });
      if (doc) {
        doc.content = content;
        doc.wordCount = content.trim().split(/\s+/).filter(w => w).length;
        doc.characterCount = content.length;
        doc.lastModified = Date.now();
        if (socket.userId) {
          doc.lastModifiedBy = socket.userId;
        }
        await doc.save();

        // Log activity (throttled to avoid spam)
        if (socket.userId && !socket.lastActivityLog) {
          await Activity.create({
            user: socket.userId,
            action: 'document_edited',
            target: 'document',
            targetId: doc._id,
            roomId
          });
          socket.lastActivityLog = Date.now();
        } else if (socket.lastActivityLog && Date.now() - socket.lastActivityLog > 60000) {
          await Activity.create({
            user: socket.userId,
            action: 'document_edited',
            target: 'document',
            targetId: doc._id,
            roomId
          });
          socket.lastActivityLog = Date.now();
        }
      }
    } catch (error) {
      console.error('Error saving document:', error);
    }
  });

  // Handle cursor position
  socket.on('cursor-position', (data) => {
    socket.to(socket.roomId).emit('cursor-update', {
      userId: socket.id,
      username: socket.username,
      position: data.position,
      color: data.color
    });
  });

  // Handle typing indicator
  socket.on('typing', (isTyping) => {
    socket.to(socket.roomId).emit('user-typing', {
      userId: socket.id,
      username: socket.username,
      isTyping: isTyping
    });
  });

  // Handle chat messages
  socket.on('chat-message', async (data) => {
    const message = {
      userId: socket.id,
      username: socket.username,
      text: data.text,
      timestamp: new Date().toISOString()
    };
    io.to(socket.roomId).emit('chat-message', message);

    // Log chat activity
    try {
      if (socket.userId) {
        const targetModel = socket.roomType === 'document' ? Document : Whiteboard;
        const target = await targetModel.findOne({ roomId: socket.roomId });
        
        if (target) {
          await Activity.create({
            user: socket.userId,
            action: 'chat_message',
            target: socket.roomType,
            targetId: target._id,
            roomId: socket.roomId,
            details: { message: data.text.substring(0, 100) }
          });
        }
      }
    } catch (error) {
      console.error('Error logging chat activity:', error);
    }
  });

  // Handle whiteboard drawing
  socket.on('draw', async (data) => {
    const { roomId } = data;
    if (!whiteboards.has(roomId)) {
      whiteboards.set(roomId, []);
    }
    whiteboards.get(roomId).push(data);
    socket.to(roomId).emit('draw', data);

    // Persist to database (batch save for performance)
    try {
      const board = await Whiteboard.findOne({ roomId });
      if (board) {
        board.drawingData.push({
          ...data,
          timestamp: Date.now()
        });
        board.lastModified = Date.now();
        if (socket.userId) {
          board.lastModifiedBy = socket.userId;
        }
        await board.save();
      }
    } catch (error) {
      console.error('Error saving drawing:', error);
    }
  });

  // Handle whiteboard clear
  socket.on('clear-whiteboard', async (roomId) => {
    whiteboards.set(roomId, []);
    socket.to(roomId).emit('clear-whiteboard');

    // Clear in database
    try {
      const board = await Whiteboard.findOne({ roomId });
      if (board) {
        board.drawingData = [];
        board.lastModified = Date.now();
        if (socket.userId) {
          board.lastModifiedBy = socket.userId;
        }
        await board.save();

        // Log activity
        if (socket.userId) {
          await Activity.create({
            user: socket.userId,
            action: 'whiteboard_cleared',
            target: 'whiteboard',
            targetId: board._id,
            roomId
          });
        }
      }
    } catch (error) {
      console.error('Error clearing whiteboard:', error);
    }
  });

  // Handle undo on whiteboard
  socket.on('undo', (roomId) => {
    if (whiteboards.has(roomId)) {
      const board = whiteboards.get(roomId);
      board.pop();
      io.to(roomId).emit('reload-whiteboard', board);
    }
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
    
    if (socket.roomId && rooms.has(socket.roomId)) {
      const room = rooms.get(socket.roomId);
      room.forEach(user => {
        if (user.id === socket.id) {
          room.delete(user);
        }
      });

      if (room.size === 0) {
        rooms.delete(socket.roomId);
        // Optionally clean up old documents/whiteboards
      } else {
        const userList = Array.from(room).map(u => u.username);
        io.to(socket.roomId).emit('user-list-update', userList);
        socket.to(socket.roomId).emit('user-left', socket.username);
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
http.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log('Real-time Collaboration Tool is ready!');
  console.log('✨ All Tier 2 & 3 features enabled!');
});

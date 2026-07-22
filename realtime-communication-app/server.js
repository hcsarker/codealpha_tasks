const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const fs = require('fs');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
  maxHttpBufferSize: 1e8 // 100 MB max for file transfers
});

const PORT = process.env.PORT || 3002;
const JWT_SECRET = 'codealpha_task4_realtime_secret_2026';

// Ensure uploads folder exists
const uploadsDir = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Multer Storage Configuration for File Sharing
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + '-' + file.originalname);
  }
});
const upload = multer({ storage });

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// In-Memory User Database
const usersDB = [];

// Auth Middleware
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Access token required' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid token' });
    req.user = user;
    next();
  });
}

// ----------------- AUTH ENDPOINTS -----------------
app.post('/api/auth/register', async (req, res) => {
  const { username, email, password } = req.body;
  if (!username || !email || !password) {
    return res.status(400).json({ error: 'All fields required' });
  }

  const existing = usersDB.find(u => u.email === email);
  if (existing) return res.status(400).json({ error: 'Email already registered' });

  const hashedPassword = await bcrypt.hash(password, 10);
  const user = { id: Date.now().toString(), username, email, password: hashedPassword };
  usersDB.push(user);

  const token = jwt.sign({ id: user.id, username: user.username, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
  res.status(201).json({ user: { id: user.id, username: user.username, email: user.email }, token });
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  const user = usersDB.find(u => u.email === email);
  if (!user) return res.status(400).json({ error: 'Invalid credentials' });

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return res.status(400).json({ error: 'Invalid credentials' });

  const token = jwt.sign({ id: user.id, username: user.username, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ user: { id: user.id, username: user.username, email: user.email }, token });
});

// File Upload Endpoint for File Sharing
app.post('/api/upload', authenticateToken, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  res.json({
    filename: req.file.originalname,
    url: `/uploads/${req.file.filename}`,
    size: req.file.size,
    sender: req.user.username
  });
});

// ----------------- SOCKET.IO SIGNALING & WEBRTC -----------------
const rooms = {}; // roomId -> { socketId: { username, peerId } }

io.on('connection', (socket) => {
  console.log(`Socket connected: ${socket.id}`);

  // Join Room
  socket.on('join_room', ({ roomId, username }) => {
    socket.join(roomId);

    if (!rooms[roomId]) rooms[roomId] = {};
    rooms[roomId][socket.id] = { username, socketId: socket.id };

    // Get list of existing peers in the room
    const peersInRoom = Object.keys(rooms[roomId])
      .filter(id => id !== socket.id)
      .map(id => ({ socketId: id, username: rooms[roomId][id].username }));

    // Send existing peers to newly joined user
    socket.emit('all_peers', peersInRoom);

    // Notify other peers in room about new user
    socket.to(roomId).emit('user_joined', {
      socketId: socket.id,
      username
    });
  });

  // WebRTC Mesh Signaling Relay
  socket.on('signal_offer', ({ targetSocketId, offer }) => {
    io.to(targetSocketId).emit('signal_offer', {
      callerSocketId: socket.id,
      offer
    });
  });

  socket.on('signal_answer', ({ targetSocketId, answer }) => {
    io.to(targetSocketId).emit('signal_answer', {
      responderSocketId: socket.id,
      answer
    });
  });

  socket.on('signal_ice_candidate', ({ targetSocketId, candidate }) => {
    io.to(targetSocketId).emit('signal_ice_candidate', {
      senderSocketId: socket.id,
      candidate
    });
  });

  // Real-Time Canvas Whiteboard Events
  socket.on('whiteboard_draw', ({ roomId, drawData }) => {
    socket.to(roomId).emit('whiteboard_draw', drawData);
  });

  socket.on('whiteboard_clear', ({ roomId }) => {
    socket.to(roomId).emit('whiteboard_clear');
  });

  // End-to-End Encrypted Chat Messages
  socket.on('encrypted_chat_message', ({ roomId, encryptedPayload, sender }) => {
    io.to(roomId).emit('encrypted_chat_message', {
      encryptedPayload,
      sender,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    });
  });

  // File Sharing Alert
  socket.on('file_shared', ({ roomId, fileData }) => {
    io.to(roomId).emit('file_shared', fileData);
  });

  // Disconnect & Room Leave
  socket.on('disconnecting', () => {
    socket.rooms.forEach(roomId => {
      if (rooms[roomId] && rooms[roomId][socket.id]) {
        delete rooms[roomId][socket.id];
        socket.to(roomId).emit('user_left', { socketId: socket.id });
        if (Object.keys(rooms[roomId]).length === 0) {
          delete rooms[roomId];
        }
      }
    });
  });
});

server.listen(PORT, () => {
  console.log(`Task 4 (Real-Time Communication App) running on http://localhost:${PORT}`);
});

# Task 4: Real-Time Communication App (OmniCall)

A full-stack, end-to-end encrypted video conferencing and collaboration platform featuring **WebRTC, Socket.io, HTML5 Canvas Whiteboard, and AES-256 Web Crypto encryption**.

---

## 🌟 Core Features

- 📹 **Multi-User WebRTC Video Calling**: Peer-to-Peer mesh video & audio streaming built with `RTCPeerConnection` and STUN signaling servers.
- 🖥️ **Screen Sharing**: Live high-definition screen & window sharing powered by `navigator.mediaDevices.getDisplayMedia`.
- 🎨 **Real-Time Canvas Whiteboard**: Shared whiteboard with pen, line, rectangle, circle, eraser tools, brush size/color selectors, and instant Socket.io sync across participants.
- 🔒 **End-to-End Payload Encryption**: Web Crypto API (256-bit AES-GCM) client-side encryption for room chat messages and whiteboard payloads.
- 📁 **P2P / Server File Sharing**: Upload and distribute attachments instantly within meeting rooms.
- 🔑 **Authentication & Room Passcodes**: Secure user registration/login and encrypted room passcode protection.

---

## 🚀 Quick Start Instructions

1. **Navigate to project directory:**
   ```bash
   cd realtime-communication-app
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Start the application:**
   ```bash
   npm start
   ```

4. **Access in browser:**
   Open [http://localhost:3002](http://localhost:3002)

---

## 🔑 Demo Login

- **Email**: `alex@example.com`
- **Password**: `password123`

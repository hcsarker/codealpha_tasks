class WebRTCManager {
  constructor(socketGetter, videoGridId, onParticipantChange) {
    this.getSocket = socketGetter;
    this.videoGrid = document.getElementById(videoGridId);
    this.onParticipantChange = onParticipantChange;

    this.localStream = null;
    this.screenStream = null;
    this.peerConnections = {}; // socketId -> RTCPeerConnection
    this.remoteStreams = {}; // socketId -> MediaStream

    this.isAudioMuted = false;
    this.isVideoOff = false;
    this.isScreenSharing = false;

    this.iceServers = {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ]
    };
  }

  async startLocalStream() {
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true
      });
      this.addLocalVideoTile('You (Host)');
      return true;
    } catch (err) {
      console.warn('Could not acquire real camera/mic, fallback to canvas synthetic stream:', err);
      this.localStream = this.createDummyStream();
      this.addLocalVideoTile('You (Host)');
      return false;
    }
  }

  // Fallback synthetic video stream if no physical camera/mic present
  createDummyStream() {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 480;
    const ctx = canvas.getContext('2d');

    let angle = 0;
    setInterval(() => {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 640, 480);
      ctx.fillStyle = '#6366f1';
      ctx.beginPath();
      ctx.arc(320 + Math.cos(angle) * 100, 240 + Math.sin(angle) * 80, 40, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '24px sans-serif';
      ctx.fillText('Simulated WebRTC Video Stream', 150, 440);
      angle += 0.05;
    }, 40);

    const stream = canvas.captureStream(25);
    // Add silent audio track
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const dst = osc.connect(audioCtx.createMediaStreamDestination());
    osc.start();
    const track = dst.stream.getAudioTracks()[0];
    track.enabled = false;
    stream.addTrack(track);

    return stream;
  }

  addLocalVideoTile(username) {
    let tile = document.getElementById('localVideoTile');
    if (!tile) {
      tile = document.createElement('div');
      tile.id = 'localVideoTile';
      tile.className = 'video-tile';
      tile.innerHTML = `
        <video id="localVideo" autoplay playsinline muted></video>
        <div class="video-overlay-badge">
          <span class="user-label">${username}</span>
          <span class="status-icon"><i class="fa-solid fa-microphone"></i></span>
        </div>
      `;
      this.videoGrid.appendChild(tile);
    }
    const video = document.getElementById('localVideo');
    video.srcObject = this.localStream;
    this.updateGridCount();
  }

  async createPeerConnection(targetSocketId, username, isInitiator = false) {
    if (this.peerConnections[targetSocketId]) return this.peerConnections[targetSocketId];

    const pc = new RTCPeerConnection(this.iceServers);
    this.peerConnections[targetSocketId] = pc;

    // Add local tracks to connection
    if (this.localStream) {
      this.localStream.getTracks().forEach(track => {
        pc.addTrack(track, this.localStream);
      });
    }

    // ICE Candidates listener
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        const socket = this.getSocket();
        socket.emit('signal_ice_candidate', {
          targetSocketId,
          candidate: event.candidate
        });
      }
    };

    // Remote Track Listener
    pc.ontrack = (event) => {
      let remoteStream = this.remoteStreams[targetSocketId];
      if (!remoteStream) {
        remoteStream = new MediaStream();
        this.remoteStreams[targetSocketId] = remoteStream;
      }
      remoteStream.addTrack(event.track);
      this.addRemoteVideoTile(targetSocketId, username, remoteStream);
    };

    if (isInitiator) {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const socket = this.getSocket();
      socket.emit('signal_offer', {
        targetSocketId,
        offer
      });
    }

    return pc;
  }

  async handleOffer(callerSocketId, offer, username) {
    const pc = await this.createPeerConnection(callerSocketId, username, false);
    await pc.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);

    const socket = this.getSocket();
    socket.emit('signal_answer', {
      targetSocketId: callerSocketId,
      answer
    });
  }

  async handleAnswer(responderSocketId, answer) {
    const pc = this.peerConnections[responderSocketId];
    if (pc) {
      await pc.setRemoteDescription(new RTCSessionDescription(answer));
    }
  }

  async handleIceCandidate(senderSocketId, candidate) {
    const pc = this.peerConnections[senderSocketId];
    if (pc) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (e) {
        console.error('Error adding ICE candidate:', e);
      }
    }
  }

  addRemoteVideoTile(socketId, username, stream) {
    let tile = document.getElementById(`videoTile_${socketId}`);
    if (!tile) {
      tile = document.createElement('div');
      tile.id = `videoTile_${socketId}`;
      tile.className = 'video-tile';
      tile.innerHTML = `
        <video id="remoteVideo_${socketId}" autoplay playsinline></video>
        <div class="video-overlay-badge">
          <span class="user-label">${username || 'Participant'}</span>
          <span class="status-icon"><i class="fa-solid fa-microphone"></i></span>
        </div>
      `;
      this.videoGrid.appendChild(tile);
    }
    const video = document.getElementById(`remoteVideo_${socketId}`);
    video.srcObject = stream;
    this.updateGridCount();
  }

  removePeer(socketId) {
    if (this.peerConnections[socketId]) {
      this.peerConnections[socketId].close();
      delete this.peerConnections[socketId];
    }
    delete this.remoteStreams[socketId];

    const tile = document.getElementById(`videoTile_${socketId}`);
    if (tile) tile.remove();

    this.updateGridCount();
  }

  updateGridCount() {
    const count = this.videoGrid.children.length;
    this.videoGrid.setAttribute('data-count', count);
    if (this.onParticipantChange) this.onParticipantChange(count);
  }

  toggleAudio() {
    if (!this.localStream) return;
    this.isAudioMuted = !this.isAudioMuted;
    this.localStream.getAudioTracks().forEach(track => {
      track.enabled = !this.isAudioMuted;
    });
    return this.isAudioMuted;
  }

  toggleVideo() {
    if (!this.localStream) return;
    this.isVideoOff = !this.isVideoOff;
    this.localStream.getVideoTracks().forEach(track => {
      track.enabled = !this.isVideoOff;
    });
    return this.isVideoOff;
  }

  async toggleScreenShare() {
    if (!this.isScreenSharing) {
      try {
        this.screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        const screenTrack = this.screenStream.getVideoTracks()[0];

        // Replace video track for all peers
        Object.values(this.peerConnections).forEach(pc => {
          const sender = pc.getSenders().find(s => s.track && s.track.kind === 'video');
          if (sender) sender.replaceTrack(screenTrack);
        });

        // Update local video element
        document.getElementById('localVideo').srcObject = this.screenStream;

        screenTrack.onended = () => this.stopScreenShare();
        this.isScreenSharing = true;
        return true;
      } catch (err) {
        console.warn('Screen share cancelled or failed:', err);
        return false;
      }
    } else {
      this.stopScreenShare();
      return false;
    }
  }

  stopScreenShare() {
    if (!this.isScreenSharing) return;
    if (this.screenStream) {
      this.screenStream.getTracks().forEach(track => track.stop());
    }

    const originalVideoTrack = this.localStream.getVideoTracks()[0];
    Object.values(this.peerConnections).forEach(pc => {
      const sender = pc.getSenders().find(s => s.track && s.track.kind === 'video');
      if (sender && originalVideoTrack) sender.replaceTrack(originalVideoTrack);
    });

    document.getElementById('localVideo').srcObject = this.localStream;
    this.isScreenSharing = false;
  }
}

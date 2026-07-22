class Whiteboard {
  constructor(canvasId, socketGetter, roomGetter) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext('2d');
    this.getSocket = socketGetter;
    this.getRoomId = roomGetter;

    this.isDrawing = false;
    this.currentTool = 'pen'; // pen, line, rect, circle, eraser
    this.currentColor = '#6366f1';
    this.currentWidth = 3;
    this.startX = 0;
    this.startY = 0;
    this.snapshot = null;

    this.initCanvas();
    this.setupListeners();
  }

  initCanvas() {
    this.resizeCanvas();
    window.addEventListener('resize', () => this.resizeCanvas());

    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
  }

  resizeCanvas() {
    const parent = this.canvas.parentElement;
    if (!parent) return;

    // Preserve existing drawing on resize
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = this.canvas.width;
    tempCanvas.height = this.canvas.height;
    const tempCtx = tempCanvas.getContext('2d');
    tempCtx.drawImage(this.canvas, 0, 0);

    this.canvas.width = parent.clientWidth - 40;
    this.canvas.height = parent.clientHeight - 100;

    this.ctx.fillStyle = '#1e293b';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.drawImage(tempCanvas, 0, 0);
  }

  setupListeners() {
    // Mouse events
    this.canvas.addEventListener('mousedown', (e) => this.startDraw(e));
    this.canvas.addEventListener('mousemove', (e) => this.draw(e));
    this.canvas.addEventListener('mouseup', (e) => this.stopDraw(e));
    this.canvas.addEventListener('mouseleave', () => this.stopDraw());

    // Touch events for mobile/tablet
    this.canvas.addEventListener('touchstart', (e) => {
      const touch = e.touches[0];
      const mouseEvent = new MouseEvent('mousedown', {
        clientX: touch.clientX,
        clientY: touch.clientY
      });
      this.canvas.dispatchEvent(mouseEvent);
    });

    this.canvas.addEventListener('touchmove', (e) => {
      const touch = e.touches[0];
      const mouseEvent = new MouseEvent('mousemove', {
        clientX: touch.clientX,
        clientY: touch.clientY
      });
      this.canvas.dispatchEvent(mouseEvent);
    });

    this.canvas.addEventListener('touchend', () => {
      const mouseEvent = new MouseEvent('mouseup', {});
      this.canvas.dispatchEvent(mouseEvent);
    });
  }

  getPos(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
  }

  startDraw(e) {
    this.isDrawing = true;
    const pos = this.getPos(e);
    this.startX = pos.x;
    this.startY = pos.y;

    this.ctx.beginPath();
    this.ctx.moveTo(pos.x, pos.y);
    this.snapshot = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
  }

  draw(e, isRemote = false, remoteData = null) {
    if (!this.isDrawing && !isRemote) return;

    const pos = isRemote ? { x: remoteData.x, y: remoteData.y } : this.getPos(e);
    const tool = isRemote ? remoteData.tool : this.currentTool;
    const color = isRemote ? remoteData.color : this.currentColor;
    const width = isRemote ? remoteData.width : this.currentWidth;

    this.ctx.strokeStyle = tool === 'eraser' ? '#1e293b' : color;
    this.ctx.lineWidth = width;

    if (!isRemote && tool !== 'pen' && tool !== 'eraser') {
      this.ctx.putImageData(this.snapshot, 0, 0);
    }

    if (tool === 'pen' || tool === 'eraser') {
      if (isRemote) {
        this.ctx.beginPath();
        this.ctx.moveTo(remoteData.prevX, remoteData.prevY);
        this.ctx.lineTo(pos.x, pos.y);
        this.ctx.stroke();
      } else {
        this.ctx.lineTo(pos.x, pos.y);
        this.ctx.stroke();

        this.emitDraw({
          tool,
          color,
          width,
          prevX: this.startX,
          prevY: this.startY,
          x: pos.x,
          y: pos.y
        });
        this.startX = pos.x;
        this.startY = pos.y;
      }
    } else if (tool === 'line') {
      this.ctx.beginPath();
      this.ctx.moveTo(isRemote ? remoteData.startX : this.startX, isRemote ? remoteData.startY : this.startY);
      this.ctx.lineTo(pos.x, pos.y);
      this.ctx.stroke();
    } else if (tool === 'rect') {
      this.ctx.beginPath();
      const sX = isRemote ? remoteData.startX : this.startX;
      const sY = isRemote ? remoteData.startY : this.startY;
      this.ctx.strokeRect(sX, sY, pos.x - sX, pos.y - sY);
    } else if (tool === 'circle') {
      this.ctx.beginPath();
      const sX = isRemote ? remoteData.startX : this.startX;
      const sY = isRemote ? remoteData.startY : this.startY;
      const radius = Math.sqrt(Math.pow(pos.x - sX, 2) + Math.pow(pos.y - sY, 2));
      this.ctx.arc(sX, sY, radius, 0, 2 * Math.PI);
      this.ctx.stroke();
    }
  }

  stopDraw(e) {
    if (!this.isDrawing) return;
    this.isDrawing = false;

    if (this.currentTool !== 'pen' && this.currentTool !== 'eraser' && e) {
      const pos = this.getPos(e);
      this.emitDraw({
        tool: this.currentTool,
        color: this.currentColor,
        width: this.currentWidth,
        startX: this.startX,
        startY: this.startY,
        x: pos.x,
        y: pos.y
      });
    }
  }

  clearCanvas(emit = true) {
    this.ctx.fillStyle = '#1e293b';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    if (emit) {
      const socket = this.getSocket();
      const roomId = this.getRoomId();
      if (socket && roomId) {
        socket.emit('whiteboard_clear', { roomId });
      }
    }
  }

  emitDraw(drawData) {
    const socket = this.getSocket();
    const roomId = this.getRoomId();
    if (socket && roomId) {
      socket.emit('whiteboard_draw', { roomId, drawData });
    }
  }

  handleRemoteDraw(drawData) {
    this.draw(null, true, drawData);
  }
}

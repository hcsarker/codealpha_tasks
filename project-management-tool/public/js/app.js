const socket = io();

// State
let token = localStorage.getItem('taskflow_token');
let currentUser = JSON.parse(localStorage.getItem('taskflow_user'));
let projects = [];
let currentProjectId = null;
let currentTasks = [];
let currentColumns = [];
let activeDetailTaskId = null;

// DOM Elements
const authScreen = document.getElementById('authScreen');
const appScreen = document.getElementById('appScreen');
const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const showRegisterBtn = document.getElementById('showRegister');
const showLoginBtn = document.getElementById('showLogin');

const projectListEl = document.getElementById('projectList');
const kanbanBoardEl = document.getElementById('kanbanBoard');
const currentProjectTitleEl = document.getElementById('currentProjectTitle');
const userNameEl = document.getElementById('userName');
const userEmailEl = document.getElementById('userEmail');
const userAvatarEl = document.getElementById('userAvatar');

// Initialize App
init();

function init() {
  setupEventListeners();

  if (token && currentUser) {
    showAppScreen();
  } else {
    showAuthScreen();
  }
}

function setupEventListeners() {
  // Auth toggles
  showRegisterBtn.addEventListener('click', (e) => {
    e.preventDefault();
    loginForm.style.display = 'none';
    registerForm.style.display = 'block';
    document.getElementById('authSubtitle').innerText = 'Create your account to start managing projects.';
  });

  showLoginBtn.addEventListener('click', (e) => {
    e.preventDefault();
    registerForm.style.display = 'none';
    loginForm.style.display = 'block';
    document.getElementById('authSubtitle').innerText = 'Collaborate, manage tasks, and track projects in real-time.';
  });

  // Login Submit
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
      showAppScreen();
      showToast('Login successful!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Register Submit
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
      showAppScreen();
      showToast('Account created successfully!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Logout
  document.getElementById('logoutBtn').addEventListener('click', () => {
    localStorage.removeItem('taskflow_token');
    localStorage.removeItem('taskflow_user');
    token = null;
    currentUser = null;
    showAuthScreen();
  });

  // Modal Open Triggers
  document.getElementById('openNewProjectModal').addEventListener('click', () => openModal('projectModal'));
  document.getElementById('openAddTaskModal').addEventListener('click', () => {
    populateColumnDropdown();
    openModal('taskModal');
  });
  document.getElementById('openAddColumnModal').addEventListener('click', () => openModal('columnModal'));

  // Form Submissions
  document.getElementById('createProjectForm').addEventListener('submit', handleCreateProject);
  document.getElementById('createTaskForm').addEventListener('submit', handleCreateTask);
  document.getElementById('createColumnForm').addEventListener('submit', handleCreateColumn);
  document.getElementById('postCommentBtn').addEventListener('click', handlePostComment);

  // Notifications toggle
  const notifBtn = document.getElementById('notificationsBtn');
  const notifDropdown = document.getElementById('notificationsDropdown');
  notifBtn.addEventListener('click', () => {
    notifDropdown.classList.toggle('active');
    if (notifDropdown.classList.contains('active')) {
      fetchNotifications();
    }
  });

  document.getElementById('markNotifsRead').addEventListener('click', (e) => {
    e.preventDefault();
    fetch('/api/notifications/read', { method: 'PUT', headers: authHeader() })
      .then(() => {
        document.getElementById('notifBadge').style.display = 'none';
        fetchNotifications();
      });
  });

  // Socket Event Listeners
  socket.on('task_created', (task) => {
    if (task.project_id === currentProjectId) {
      currentTasks.push(task);
      renderKanbanBoard();
      showToast(`New task added: "${task.title}"`);
    }
  });

  socket.on('task_updated', (updatedTask) => {
    if (updatedTask.project_id === currentProjectId) {
      const idx = currentTasks.findIndex(t => t.id === updatedTask.id);
      if (idx !== -1) currentTasks[idx] = updatedTask;
      renderKanbanBoard();
    }
  });

  socket.on('task_deleted', ({ taskId, projectId }) => {
    if (projectId === currentProjectId) {
      currentTasks = currentTasks.filter(t => t.id !== taskId);
      renderKanbanBoard();
    }
  });

  socket.on('column_created', (column) => {
    if (column.project_id === currentProjectId) {
      currentColumns.push(column);
      renderKanbanBoard();
    }
  });

  socket.on('comment_added', (comment) => {
    if (activeDetailTaskId === comment.task_id) {
      appendCommentToFeed(comment);
    }
  });

  socket.on('notification_received', ({ userId }) => {
    if (currentUser && currentUser.id === userId) {
      document.getElementById('notifBadge').style.display = 'block';
      showToast('You have a new notification!');
    }
  });
}

function saveAuth(user, jwtToken) {
  currentUser = user;
  token = jwtToken;
  localStorage.setItem('taskflow_user', JSON.stringify(user));
  localStorage.setItem('taskflow_token', jwtToken);
}

function authHeader() {
  return {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  };
}

function showAuthScreen() {
  authScreen.style.display = 'flex';
  appScreen.style.display = 'none';
}

function showAppScreen() {
  authScreen.style.display = 'none';
  appScreen.style.display = 'block';

  userNameEl.innerText = currentUser.username;
  userEmailEl.innerText = currentUser.email;
  userAvatarEl.innerText = currentUser.username.charAt(0).toUpperCase();
  userAvatarEl.style.backgroundColor = currentUser.avatar_color || '#6366f1';

  loadProjects();
}

async function loadProjects() {
  try {
    const res = await fetch('/api/projects', { headers: authHeader() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    projects = data.projects;
    renderProjectList();

    if (projects.length > 0) {
      selectProject(projects[0].id);
    } else {
      currentProjectTitleEl.innerText = 'No Projects Found';
      kanbanBoardEl.innerHTML = '<div style="color: var(--text-secondary); padding: 2rem;">Click "+ New Project" in the sidebar to get started.</div>';
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderProjectList() {
  projectListEl.innerHTML = projects.map(p => `
    <li class="project-item ${p.id === currentProjectId ? 'active' : ''}" onclick="selectProject(${p.id})">
      <span class="project-color-dot" style="background-color: ${p.color};"></span>
      <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(p.title)}</span>
    </li>
  `).join('');
}

async function selectProject(projectId) {
  if (currentProjectId) {
    socket.emit('leave_project', currentProjectId);
  }

  currentProjectId = projectId;
  socket.emit('join_project', projectId);
  renderProjectList();

  try {
    const res = await fetch(`/api/projects/${projectId}`, { headers: authHeader() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    currentProjectTitleEl.innerText = data.project.title;
    currentColumns = data.columns;
    currentTasks = data.tasks;

    renderKanbanBoard();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderKanbanBoard() {
  if (!currentColumns || currentColumns.length === 0) {
    kanbanBoardEl.innerHTML = '<div style="color: var(--text-secondary); padding: 2rem;">No columns defined. Click "Add Column" above.</div>';
    return;
  }

  kanbanBoardEl.innerHTML = currentColumns.map(col => {
    const colTasks = currentTasks.filter(t => t.column_id === col.id);
    return `
      <div class="board-column" data-column-id="${col.id}" ondragover="handleDragOver(event)" ondrop="handleDrop(event, ${col.id})">
        <div class="column-header">
          <div class="column-title">
            <span>${escapeHtml(col.title)}</span>
            <span class="column-count">${colTasks.length}</span>
          </div>
        </div>
        <div class="task-list">
          ${colTasks.map(task => renderTaskCard(task)).join('')}
        </div>
      </div>
    `;
  }).join('');
}

function renderTaskCard(task) {
  const prioClass = `prio-${task.priority}`;
  return `
    <div class="task-card" draggable="true" ondragstart="handleDragStart(event, ${task.id})" onclick="openTaskDetailModal(${task.id})">
      <div class="task-card-header">
        <span class="prio-badge ${prioClass}">${task.priority}</span>
        ${task.due_date ? `<span style="font-size: 0.75rem; color: var(--text-secondary);"><i class="fa-regular fa-calendar"></i> ${task.due_date}</span>` : ''}
      </div>
      <div class="task-title">${escapeHtml(task.title)}</div>
      ${task.description ? `<div class="task-desc">${escapeHtml(task.description)}</div>` : ''}
      <div class="task-footer">
        <div class="task-meta">
          <span><i class="fa-regular fa-comment"></i> ${task.comment_count || 0}</span>
        </div>
        <div class="task-assignees">
          <div class="avatar" style="background-color: var(--primary-color);">${task.creator_name ? task.creator_name.charAt(0).toUpperCase() : 'U'}</div>
        </div>
      </div>
    </div>
  `;
}

// DRAG AND DROP HANDLERS
let draggedTaskId = null;

function handleDragStart(e, taskId) {
  draggedTaskId = taskId;
  e.dataTransfer.setData('text/plain', taskId);
  e.target.classList.add('dragging');
}

function handleDragOver(e) {
  e.preventDefault();
}

function handleDrop(e, columnId) {
  e.preventDefault();
  if (!draggedTaskId) return;

  const task = currentTasks.find(t => t.id === draggedTaskId);
  if (task && task.column_id !== columnId) {
    task.column_id = columnId;
    renderKanbanBoard();

    fetch(`/api/tasks/${draggedTaskId}`, {
      method: 'PUT',
      headers: authHeader(),
      body: JSON.stringify({ column_id: columnId })
    }).catch(err => showToast(err.message, 'error'));
  }
  draggedTaskId = null;
}

// FORM ACTIONS
async function handleCreateProject(e) {
  e.preventDefault();
  const title = document.getElementById('projectNameInput').value;
  const description = document.getElementById('projectDescInput').value;

  try {
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: authHeader(),
      body: JSON.stringify({ title, description })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    closeModal('projectModal');
    document.getElementById('createProjectForm').reset();
    showToast('Project created!');
    loadProjects();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleCreateTask(e) {
  e.preventDefault();
  const title = document.getElementById('taskTitleInput').value;
  const column_id = parseInt(document.getElementById('taskColumnSelect').value);
  const priority = document.getElementById('taskPrioritySelect').value;
  const due_date = document.getElementById('taskDueDateInput').value;
  const description = document.getElementById('taskDescInput').value;

  try {
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: authHeader(),
      body: JSON.stringify({ project_id: currentProjectId, column_id, title, priority, due_date, description })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    closeModal('taskModal');
    document.getElementById('createTaskForm').reset();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleCreateColumn(e) {
  e.preventDefault();
  const title = document.getElementById('columnTitleInput').value;

  try {
    const res = await fetch(`/api/projects/${currentProjectId}/columns`, {
      method: 'POST',
      headers: authHeader(),
      body: JSON.stringify({ title })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    closeModal('columnModal');
    document.getElementById('createColumnForm').reset();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// TASK DETAILS & COMMENTS
async function openTaskDetailModal(taskId) {
  activeDetailTaskId = taskId;
  const task = currentTasks.find(t => t.id === taskId);
  if (!task) return;

  document.getElementById('detailTaskTitle').innerText = task.title;
  document.getElementById('detailTaskDesc').innerText = task.description || 'No detailed description provided.';
  
  const badge = document.getElementById('detailPrioBadge');
  badge.innerText = task.priority.toUpperCase();
  badge.className = `prio-badge prio-${task.priority}`;

  openModal('taskDetailModal');
  loadComments(taskId);
}

async function loadComments(taskId) {
  const commentList = document.getElementById('commentList');
  commentList.innerHTML = '<div style="color: var(--text-secondary); font-size: 0.85rem;">Loading discussion...</div>';

  try {
    const res = await fetch(`/api/tasks/${taskId}/comments`, { headers: authHeader() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    if (data.comments.length === 0) {
      commentList.innerHTML = '<div style="color: var(--text-secondary); font-size: 0.85rem;">No comments yet. Start the conversation!</div>';
    } else {
      commentList.innerHTML = data.comments.map(c => renderCommentItem(c)).join('');
    }
  } catch (err) {
    commentList.innerHTML = '<div style="color: #ef4444; font-size: 0.85rem;">Failed to load comments.</div>';
  }
}

function renderCommentItem(c) {
  return `
    <div class="comment-item">
      <div class="avatar" style="background-color: ${c.avatar_color || '#6366f1'};">${c.username.charAt(0).toUpperCase()}</div>
      <div class="comment-content">
        <div class="author">${escapeHtml(c.username)}</div>
        <div class="text">${escapeHtml(c.content)}</div>
        <div class="time">${new Date(c.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
      </div>
    </div>
  `;
}

function appendCommentToFeed(comment) {
  const commentList = document.getElementById('commentList');
  if (commentList.innerText.includes('No comments yet')) {
    commentList.innerHTML = '';
  }
  commentList.insertAdjacentHTML('beforeend', renderCommentItem(comment));
}

async function handlePostComment() {
  const input = document.getElementById('commentInput');
  const content = input.value.trim();
  if (!content || !activeDetailTaskId) return;

  try {
    const res = await fetch(`/api/tasks/${activeDetailTaskId}/comments`, {
      method: 'POST',
      headers: authHeader(),
      body: JSON.stringify({ content })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    input.value = '';
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// NOTIFICATIONS
async function fetchNotifications() {
  try {
    const res = await fetch('/api/notifications', { headers: authHeader() });
    const data = await res.json();
    const listEl = document.getElementById('notificationsList');

    if (data.notifications.length === 0) {
      listEl.innerHTML = '<div style="padding: 1rem; color: var(--text-secondary); text-align: center;">No notifications</div>';
    } else {
      listEl.innerHTML = data.notifications.map(n => `
        <div class="notification-item ${n.read ? '' : 'unread'}">
          <div class="title">${escapeHtml(n.title)}</div>
          <div>${escapeHtml(n.message)}</div>
        </div>
      `).join('');
    }
  } catch (err) {
    console.error(err);
  }
}

// UTILITY FUNCTIONS
function populateColumnDropdown() {
  const select = document.getElementById('taskColumnSelect');
  select.innerHTML = currentColumns.map(c => `<option value="${c.id}">${escapeHtml(c.title)}</option>`).join('');
}

function openModal(id) {
  document.getElementById(id).classList.add('active');
}

function closeModal(id) {
  document.getElementById(id).classList.remove('active');
  if (id === 'taskDetailModal') activeDetailTaskId = null;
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

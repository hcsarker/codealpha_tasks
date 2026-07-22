const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const db = require('./database');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: { origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE'] }
});

const PORT = process.env.PORT || 3001;
const JWT_SECRET = 'codealpha_task3_jwt_secret_key_2026';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Authentication Middleware
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Access token required' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid or expired token' });
    req.user = user;
    next();
  });
}

// ----------------- AUTH ROUTES -----------------
app.post('/api/auth/register', async (req, res) => {
  const { username, email, password } = req.body;
  if (!username || !email || !password) {
    return res.status(400).json({ error: 'All fields are required' });
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const colors = ['#6366f1', '#ec4899', '#10b981', '#f59e0b', '#8b5cf6', '#3b82f6'];
    const avatar_color = colors[Math.floor(Math.random() * colors.length)];

    db.run(
      `INSERT INTO users (username, email, password, avatar_color) VALUES (?, ?, ?, ?)`,
      [username, email, hashedPassword, avatar_color],
      function (err) {
        if (err) {
          if (err.message.includes('UNIQUE')) {
            return res.status(400).json({ error: 'Username or Email already registered' });
          }
          return res.status(500).json({ error: 'Failed to create user' });
        }
        const user = { id: this.lastID, username, email, avatar_color };
        const token = jwt.sign(user, JWT_SECRET, { expiresIn: '7d' });
        res.status(201).json({ user, token });
      }
    );
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password required' });
  }

  db.get('SELECT * FROM users WHERE email = ?', [email], async (err, user) => {
    if (err || !user) {
      return res.status(400).json({ error: 'Invalid email or password' });
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(400).json({ error: 'Invalid email or password' });
    }

    const payload = {
      id: user.id,
      username: user.username,
      email: user.email,
      avatar_color: user.avatar_color
    };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
    res.json({ user: payload, token });
  });
});

app.get('/api/auth/me', authenticateToken, (req, res) => {
  db.get('SELECT id, username, email, avatar_color, created_at FROM users WHERE id = ?', [req.user.id], (err, user) => {
    if (err || !user) return res.status(404).json({ error: 'User not found' });
    res.json({ user });
  });
});

app.get('/api/users', authenticateToken, (req, res) => {
  db.all('SELECT id, username, email, avatar_color FROM users', (err, users) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.json({ users });
  });
});

// ----------------- PROJECT ROUTES -----------------
app.get('/api/projects', authenticateToken, (req, res) => {
  const query = `
    SELECT DISTINCT p.*, u.username as owner_name 
    FROM projects p
    JOIN users u ON p.owner_id = u.id
    LEFT JOIN project_members pm ON p.id = pm.project_id
    WHERE p.owner_id = ? OR pm.user_id = ?
    ORDER BY p.created_at DESC
  `;
  db.all(query, [req.user.id, req.user.id], (err, projects) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.json({ projects });
  });
});

app.post('/api/projects', authenticateToken, (req, res) => {
  const { title, description, color } = req.body;
  if (!title) return res.status(400).json({ error: 'Project title required' });

  const projectColor = color || '#6366f1';
  db.run(
    `INSERT INTO projects (title, description, color, owner_id) VALUES (?, ?, ?, ?)`,
    [title, description || '', projectColor, req.user.id],
    function (err) {
      if (err) return res.status(500).json({ error: 'Failed to create project' });
      const projectId = this.lastID;

      // Add owner as admin member
      db.run(`INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, 'admin')`, [projectId, req.user.id]);

      // Create default Kanban Columns
      const defaultCols = ['To Do', 'In Progress', 'In Review', 'Done'];
      defaultCols.forEach((colTitle, idx) => {
        db.run(`INSERT INTO columns (project_id, title, position) VALUES (?, ?, ?)`, [projectId, colTitle, idx]);
      });

      res.status(201).json({ id: projectId, title, description, color: projectColor, owner_id: req.user.id });
    }
  );
});

app.get('/api/projects/:id', authenticateToken, (req, res) => {
  const projectId = req.params.id;

  db.get('SELECT p.*, u.username as owner_name FROM projects p JOIN users u ON p.owner_id = u.id WHERE p.id = ?', [projectId], (err, project) => {
    if (err || !project) return res.status(404).json({ error: 'Project not found' });

    // Fetch members
    db.all(
      `SELECT u.id, u.username, u.email, u.avatar_color, pm.role 
       FROM project_members pm 
       JOIN users u ON pm.user_id = u.id 
       WHERE pm.project_id = ?`,
      [projectId],
      (err, members) => {
        // Fetch columns & tasks
        db.all('SELECT * FROM columns WHERE project_id = ? ORDER BY position ASC', [projectId], (err, columns) => {
          const tasksQuery = `
            SELECT t.*, u.username as creator_name,
                   (SELECT GROUP_CONCAT(user_id) FROM task_assignees WHERE task_id = t.id) as assignee_ids,
                   (SELECT COUNT(*) FROM comments WHERE task_id = t.id) as comment_count
            FROM tasks t
            JOIN users u ON t.created_by = u.id
            WHERE t.project_id = ?
            ORDER BY t.position ASC
          `;

          db.all(tasksQuery, [projectId], (err, tasks) => {
            res.json({
              project,
              members: members || [],
              columns: columns || [],
              tasks: tasks || []
            });
          });
        });
      }
    );
  });
});

app.delete('/api/projects/:id', authenticateToken, (req, res) => {
  const projectId = req.params.id;
  db.get('SELECT owner_id FROM projects WHERE id = ?', [projectId], (err, project) => {
    if (!project || project.owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Only project owner can delete project' });
    }

    db.run('DELETE FROM projects WHERE id = ?', [projectId], (err) => {
      if (err) return res.status(500).json({ error: 'Failed to delete' });
      io.to(`project_${projectId}`).emit('project_deleted', { projectId });
      res.json({ success: true });
    });
  });
});

app.post('/api/projects/:id/members', authenticateToken, (req, res) => {
  const projectId = req.params.id;
  const { userId } = req.body;
  if (!userId) return res.status(400).json({ error: 'User ID required' });

  db.run(`INSERT OR IGNORE INTO project_members (project_id, user_id, role) VALUES (?, ?, 'member')`, [projectId, userId], function (err) {
    if (err) return res.status(500).json({ error: 'Failed to add member' });
    
    // Create notification
    db.run(
      `INSERT INTO notifications (user_id, title, message) VALUES (?, ?, ?)`,
      [userId, 'Project Assignment', `You were added to a project!`]
    );

    io.emit('notification_received', { userId });
    io.to(`project_${projectId}`).emit('member_added', { projectId, userId });

    res.json({ success: true });
  });
});

// ----------------- COLUMN ROUTES -----------------
app.post('/api/projects/:id/columns', authenticateToken, (req, res) => {
  const projectId = req.params.id;
  const { title } = req.body;
  if (!title) return res.status(400).json({ error: 'Column title required' });

  db.get('SELECT COUNT(*) as count FROM columns WHERE project_id = ?', [projectId], (err, row) => {
    const position = row ? row.count : 0;
    db.run('INSERT INTO columns (project_id, title, position) VALUES (?, ?, ?)', [projectId, title, position], function (err) {
      if (err) return res.status(500).json({ error: 'Failed to add column' });
      const column = { id: this.lastID, project_id: projectId, title, position };
      io.to(`project_${projectId}`).emit('column_created', column);
      res.status(201).json(column);
    });
  });
});

// ----------------- TASK ROUTES -----------------
app.post('/api/tasks', authenticateToken, (req, res) => {
  const { project_id, column_id, title, description, priority, due_date, assignees } = req.body;
  if (!project_id || !column_id || !title) {
    return res.status(400).json({ error: 'Project, column, and title are required' });
  }

  db.get('SELECT COUNT(*) as count FROM tasks WHERE column_id = ?', [column_id], (err, row) => {
    const position = row ? row.count : 0;
    db.run(
      `INSERT INTO tasks (project_id, column_id, title, description, priority, due_date, position, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [project_id, column_id, title, description || '', priority || 'medium', due_date || null, position, req.user.id],
      function (err) {
        if (err) return res.status(500).json({ error: 'Failed to create task' });
        const taskId = this.lastID;

        // Assign users
        if (assignees && Array.isArray(assignees)) {
          assignees.forEach(uid => {
            db.run(`INSERT INTO task_assignees (task_id, user_id) VALUES (?, ?)`, [taskId, uid]);
            db.run(
              `INSERT INTO notifications (user_id, title, message) VALUES (?, ?, ?)`,
              [uid, 'New Task Assigned', `You were assigned to task: "${title}"`]
            );
            io.emit('notification_received', { userId: uid });
          });
        }

        const taskData = {
          id: taskId,
          project_id,
          column_id,
          title,
          description: description || '',
          priority: priority || 'medium',
          due_date: due_date || null,
          position,
          created_by: req.user.id,
          creator_name: req.user.username,
          assignee_ids: assignees ? assignees.join(',') : '',
          comment_count: 0
        };

        io.to(`project_${project_id}`).emit('task_created', taskData);
        res.status(201).json(taskData);
      }
    );
  });
});

app.put('/api/tasks/:id', authenticateToken, (req, res) => {
  const taskId = req.params.id;
  const { column_id, position, title, description, priority, due_date } = req.body;

  db.get('SELECT * FROM tasks WHERE id = ?', [taskId], (err, task) => {
    if (err || !task) return res.status(404).json({ error: 'Task not found' });

    const updatedCol = column_id !== undefined ? column_id : task.column_id;
    const updatedPos = position !== undefined ? position : task.position;
    const updatedTitle = title !== undefined ? title : task.title;
    const updatedDesc = description !== undefined ? description : task.description;
    const updatedPrio = priority !== undefined ? priority : task.priority;
    const updatedDue = due_date !== undefined ? due_date : task.due_date;

    db.run(
      `UPDATE tasks SET column_id = ?, position = ?, title = ?, description = ?, priority = ?, due_date = ? WHERE id = ?`,
      [updatedCol, updatedPos, updatedTitle, updatedDesc, updatedPrio, updatedDue, taskId],
      function (err) {
        if (err) return res.status(500).json({ error: 'Failed to update task' });

        const updatedTask = {
          ...task,
          column_id: updatedCol,
          position: updatedPos,
          title: updatedTitle,
          description: updatedDesc,
          priority: updatedPrio,
          due_date: updatedDue
        };

        io.to(`project_${task.project_id}`).emit('task_updated', updatedTask);
        res.json(updatedTask);
      }
    );
  });
});

app.delete('/api/tasks/:id', authenticateToken, (req, res) => {
  const taskId = req.params.id;
  db.get('SELECT project_id FROM tasks WHERE id = ?', [taskId], (err, task) => {
    if (!task) return res.status(404).json({ error: 'Task not found' });
    db.run('DELETE FROM tasks WHERE id = ?', [taskId], (err) => {
      if (err) return res.status(500).json({ error: 'Failed to delete task' });
      io.to(`project_${task.project_id}`).emit('task_deleted', { taskId, projectId: task.project_id });
      res.json({ success: true });
    });
  });
});

// ----------------- COMMENT ROUTES -----------------
app.get('/api/tasks/:id/comments', authenticateToken, (req, res) => {
  const taskId = req.params.id;
  const query = `
    SELECT c.*, u.username, u.avatar_color 
    FROM comments c
    JOIN users u ON c.user_id = u.id
    WHERE c.task_id = ?
    ORDER BY c.created_at ASC
  `;
  db.all(query, [taskId], (err, comments) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.json({ comments });
  });
});

app.post('/api/tasks/:id/comments', authenticateToken, (req, res) => {
  const taskId = req.params.id;
  const { content } = req.body;
  if (!content) return res.status(400).json({ error: 'Comment content required' });

  db.run(
    'INSERT INTO comments (task_id, user_id, content) VALUES (?, ?, ?)',
    [taskId, req.user.id, content],
    function (err) {
      if (err) return res.status(500).json({ error: 'Failed to add comment' });

      const comment = {
        id: this.lastID,
        task_id: parseInt(taskId),
        user_id: req.user.id,
        username: req.user.username,
        avatar_color: req.user.avatar_color,
        content,
        created_at: new Date().toISOString()
      };

      db.get('SELECT project_id, title FROM tasks WHERE id = ?', [taskId], (err, task) => {
        if (task) {
          io.to(`project_${task.project_id}`).emit('comment_added', comment);
        }
      });

      res.status(201).json(comment);
    }
  );
});

// ----------------- NOTIFICATIONS -----------------
app.get('/api/notifications', authenticateToken, (req, res) => {
  db.all(
    'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 20',
    [req.user.id],
    (err, notifications) => {
      if (err) return res.status(500).json({ error: 'Database error' });
      res.json({ notifications: notifications || [] });
    }
  );
});

app.put('/api/notifications/read', authenticateToken, (req, res) => {
  db.run('UPDATE notifications SET read = 1 WHERE user_id = ?', [req.user.id], (err) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.json({ success: true });
  });
});

// ----------------- SOCKET.IO -----------------
io.on('connection', (socket) => {
  socket.on('join_project', (projectId) => {
    socket.join(`project_${projectId}`);
  });

  socket.on('leave_project', (projectId) => {
    socket.leave(`project_${projectId}`);
  });

  socket.on('disconnect', () => {});
});

server.listen(PORT, () => {
  console.log(`Task 3 (Project Management Tool) running on http://localhost:${PORT}`);
});

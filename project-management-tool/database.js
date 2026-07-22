const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');

const DB_PATH = path.join(__dirname, 'project_management.db');
const db = new sqlite3.Database(DB_PATH);

db.serialize(async () => {
  // Enable foreign keys
  db.run('PRAGMA foreign_keys = ON');

  // Users Table
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      avatar_color TEXT DEFAULT '#4f46e5',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Projects Table
  db.run(`
    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      color TEXT DEFAULT '#6366f1',
      owner_id INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE
    )
  `);

  // Project Members Table
  db.run(`
    CREATE TABLE IF NOT EXISTS project_members (
      project_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      role TEXT DEFAULT 'member',
      PRIMARY KEY (project_id, user_id),
      FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    )
  `);

  // Columns Table (Board Columns: e.g. To Do, In Progress, Review, Done)
  db.run(`
    CREATE TABLE IF NOT EXISTS columns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      position INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
    )
  `);

  // Tasks Table
  db.run(`
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      column_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      priority TEXT DEFAULT 'medium',
      due_date TEXT,
      position INTEGER DEFAULT 0,
      created_by INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE,
      FOREIGN KEY (column_id) REFERENCES columns (id) ON DELETE CASCADE,
      FOREIGN KEY (created_by) REFERENCES users (id)
    )
  `);

  // Task Assignees Table
  db.run(`
    CREATE TABLE IF NOT EXISTS task_assignees (
      task_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      PRIMARY KEY (task_id, user_id),
      FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    )
  `);

  // Comments Table
  db.run(`
    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    )
  `);

  // Notifications Table
  db.run(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      read INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    )
  `);

  // Seed Data Setup
  db.get('SELECT COUNT(*) as count FROM users', async (err, row) => {
    if (err) return console.error('Error checking users:', err);
    if (row && row.count === 0) {
      console.log('Seeding initial demo data...');

      const defaultPassword = await bcrypt.hash('password123', 10);

      // Create users
      db.run(
        `INSERT INTO users (username, email, password, avatar_color) VALUES (?, ?, ?, ?)`,
        ['Hridoy Sarker', 'hridoy@example.com', defaultPassword, '#6366f1']
      );
      db.run(
        `INSERT INTO users (username, email, password, avatar_color) VALUES (?, ?, ?, ?)`,
        ['Sarah Jenkins', 'sarah@example.com', defaultPassword, '#ec4899']
      );
      db.run(
        `INSERT INTO users (username, email, password, avatar_color) VALUES (?, ?, ?, ?)`,
        ['Alex Rivera', 'alex@example.com', defaultPassword, '#10b981']
      );

      // Seed Project
      setTimeout(() => {
        db.run(
          `INSERT INTO projects (title, description, color, owner_id) VALUES (?, ?, ?, ?)`,
          [
            'CodeAlpha Platform Redesign',
            'Revamping core user portal, adding real-time task management and interactive analytics.',
            '#6366f1',
            1
          ],
          function (err) {
            if (err) return console.error('Error seeding project:', err);
            const projectId = this.lastID;

            // Project Members
            db.run(`INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)`, [projectId, 1, 'admin']);
            db.run(`INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)`, [projectId, 2, 'member']);
            db.run(`INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)`, [projectId, 3, 'member']);

            // Default Columns
            const defaultCols = ['To Do', 'In Progress', 'In Review', 'Completed'];
            defaultCols.forEach((title, pos) => {
              db.run(
                `INSERT INTO columns (project_id, title, position) VALUES (?, ?, ?)`,
                [projectId, title, pos],
                function (err) {
                  if (err) return;
                  const colId = this.lastID;

                  if (pos === 0) {
                    // To Do tasks
                    db.run(
                      `INSERT INTO tasks (project_id, column_id, title, description, priority, due_date, position, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                      [
                        projectId,
                        colId,
                        'Design Glassmorphism Dashboard UI',
                        'Create responsive wireframes and modern dark theme styles with CSS variables.',
                        'high',
                        '2026-08-01',
                        0,
                        1
                      ],
                      function () {
                        db.run(`INSERT INTO task_assignees (task_id, user_id) VALUES (?, ?)`, [this.lastID, 2]);
                      }
                    );
                    db.run(
                      `INSERT INTO tasks (project_id, column_id, title, description, priority, due_date, position, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                      [
                        projectId,
                        colId,
                        'Setup OAuth & Role Management',
                        'Implement JWT authorization headers and password hashing logic.',
                        'medium',
                        '2026-08-05',
                        1,
                        1
                      ]
                    );
                  } else if (pos === 1) {
                    // In Progress
                    db.run(
                      `INSERT INTO tasks (project_id, column_id, title, description, priority, due_date, position, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                      [
                        projectId,
                        colId,
                        'Integrate Socket.io Real-Time Engine',
                        'Broadcast task drag-and-drop operations and live notification alerts across connected clients.',
                        'urgent',
                        '2026-07-28',
                        0,
                        1
                      ],
                      function () {
                        const taskId = this.lastID;
                        db.run(`INSERT INTO task_assignees (task_id, user_id) VALUES (?, ?)`, [taskId, 1]);
                        db.run(`INSERT INTO task_assignees (task_id, user_id) VALUES (?, ?)`, [taskId, 3]);

                        // Comment
                        db.run(
                          `INSERT INTO comments (task_id, user_id, content) VALUES (?, ?, ?)`,
                          [taskId, 2, 'Socket room listeners have been wired up cleanly!']
                        );
                      }
                    );
                  } else if (pos === 3) {
                    // Completed
                    db.run(
                      `INSERT INTO tasks (project_id, column_id, title, description, priority, due_date, position, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                      [
                        projectId,
                        colId,
                        'Database Schema Design & Migration',
                        'Configured SQLite foreign keys and indexes for multi-tenant projects.',
                        'low',
                        '2026-07-20',
                        0,
                        1
                      ],
                      function () {
                        db.run(`INSERT INTO task_assignees (task_id, user_id) VALUES (?, ?)`, [this.lastID, 1]);
                      }
                    );
                  }
                }
              );
            });

            // Initial Notifications
            db.run(
              `INSERT INTO notifications (user_id, title, message) VALUES (?, ?, ?)`,
              [1, 'Welcome to TaskFlow!', 'You have been assigned as Project Admin for CodeAlpha Platform Redesign.']
            );
          }
        );
      }, 500);
    }
  });
});

module.exports = db;

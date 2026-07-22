const express = require('express');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { initDb, dbAsync } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = 'pulsesocial_secret_jwt_key_2026';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Optional Auth Middleware (attaches req.user if valid token provided)
const optionalAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      req.user = decoded;
    } catch (e) {
      // Invalid token, continue as guest
    }
  }
  next();
};

// Required Auth Middleware
const requireAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

// Initialize DB on server start
initDb().catch(console.error);

// ----------------------------------------------------
// AUTH ENDPOINTS
// ----------------------------------------------------

app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, display_name, email, password, bio, avatar_url } = req.body;
    if (!username || !email || !password) {
      return res.status(400).json({ error: 'Username, email, and password are required' });
    }

    const existing = await dbAsync.get(
      `SELECT id FROM users WHERE username = ? OR email = ?`,
      [username.toLowerCase(), email.toLowerCase()]
    );
    if (existing) {
      return res.status(400).json({ error: 'Username or email already exists' });
    }

    const password_hash = await bcrypt.hash(password, 10);
    const result = await dbAsync.run(
      `INSERT INTO users (username, display_name, email, password_hash, bio, avatar_url)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        username.toLowerCase(),
        display_name || username,
        email.toLowerCase(),
        password_hash,
        bio || '',
        avatar_url || `https://api.dicebear.com/7.x/identicon/svg?seed=${username}`
      ]
    );

    const user = {
      id: result.lastID,
      username: username.toLowerCase(),
      display_name: display_name || username,
      email: email.toLowerCase(),
      avatar_url: avatar_url || `https://api.dicebear.com/7.x/identicon/svg?seed=${username}`
    };

    const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    const user = await dbAsync.get(`SELECT * FROM users WHERE username = ? OR email = ?`, [
      username.toLowerCase(),
      username.toLowerCase()
    ]);

    if (!user) {
      return res.status(400).json({ error: 'Invalid username or password' });
    }

    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      return res.status(400).json({ error: 'Invalid username or password' });
    }

    const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
    delete user.password_hash;
    res.json({ token, user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/auth/me', requireAuth, async (req, res) => {
  try {
    const user = await dbAsync.get(
      `SELECT id, username, display_name, email, bio, avatar_url, banner_url, created_at FROM users WHERE id = ?`,
      [req.user.id]
    );
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ----------------------------------------------------
// POSTS ENDPOINTS
// ----------------------------------------------------

app.get('/api/posts', optionalAuth, async (req, res) => {
  try {
    const currentUserId = req.user ? req.user.id : 0;
    const posts = await dbAsync.all(`
      SELECT 
        p.id, p.content, p.image_url, p.created_at,
        u.id as author_id, u.username, u.display_name, u.avatar_url,
        (SELECT COUNT(*) FROM likes WHERE post_id = p.id) as like_count,
        (SELECT COUNT(*) FROM comments WHERE post_id = p.id) as comment_count,
        EXISTS(SELECT 1 FROM likes WHERE post_id = p.id AND user_id = ?) as is_liked
      FROM posts p
      JOIN users u ON p.user_id = u.id
      ORDER BY p.created_at DESC
    `, [currentUserId]);

    res.json(posts);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/posts', requireAuth, async (req, res) => {
  try {
    const { content, image_url } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Post content cannot be empty' });
    }

    const result = await dbAsync.run(
      `INSERT INTO posts (user_id, content, image_url) VALUES (?, ?, ?)`,
      [req.user.id, content.trim(), image_url ? image_url.trim() : '']
    );

    const post = await dbAsync.get(`
      SELECT 
        p.id, p.content, p.image_url, p.created_at,
        u.id as author_id, u.username, u.display_name, u.avatar_url,
        0 as like_count, 0 as comment_count, 0 as is_liked
      FROM posts p
      JOIN users u ON p.user_id = u.id
      WHERE p.id = ?
    `, [result.lastID]);

    res.json(post);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/posts/:id', requireAuth, async (req, res) => {
  try {
    const post = await dbAsync.get(`SELECT user_id FROM posts WHERE id = ?`, [req.params.id]);
    if (!post) return res.status(404).json({ error: 'Post not found' });
    if (post.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Unauthorized to delete this post' });
    }

    await dbAsync.run(`DELETE FROM posts WHERE id = ?`, [req.params.id]);
    res.json({ message: 'Post deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Like / Unlike Toggle
app.post('/api/posts/:id/like', requireAuth, async (req, res) => {
  try {
    const postId = req.params.id;
    const userId = req.user.id;

    const existingLike = await dbAsync.get(
      `SELECT id FROM likes WHERE post_id = ? AND user_id = ?`,
      [postId, userId]
    );

    let isLiked = false;
    if (existingLike) {
      await dbAsync.run(`DELETE FROM likes WHERE post_id = ? AND user_id = ?`, [postId, userId]);
      isLiked = false;
    } else {
      await dbAsync.run(`INSERT INTO likes (post_id, user_id) VALUES (?, ?)`, [postId, userId]);
      isLiked = true;
    }

    const likeCountRow = await dbAsync.get(`SELECT COUNT(*) as count FROM likes WHERE post_id = ?`, [postId]);
    res.json({ is_liked: isLiked, like_count: likeCountRow.count });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ----------------------------------------------------
// COMMENTS ENDPOINTS
// ----------------------------------------------------

app.get('/api/posts/:id/comments', async (req, res) => {
  try {
    const comments = await dbAsync.all(`
      SELECT 
        c.id, c.content, c.created_at,
        u.id as user_id, u.username, u.display_name, u.avatar_url
      FROM comments c
      JOIN users u ON c.user_id = u.id
      WHERE c.post_id = ?
      ORDER BY c.created_at ASC
    `, [req.params.id]);

    res.json(comments);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/posts/:id/comments', requireAuth, async (req, res) => {
  try {
    const { content } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Comment text cannot be empty' });
    }

    const result = await dbAsync.run(
      `INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)`,
      [req.params.id, req.user.id, content.trim()]
    );

    const comment = await dbAsync.get(`
      SELECT 
        c.id, c.content, c.created_at,
        u.id as user_id, u.username, u.display_name, u.avatar_url
      FROM comments c
      JOIN users u ON c.user_id = u.id
      WHERE c.id = ?
    `, [result.lastID]);

    res.json(comment);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ----------------------------------------------------
// USER PROFILE & FOLLOW SYSTEM ENDPOINTS
// ----------------------------------------------------

app.get('/api/users/:username', optionalAuth, async (req, res) => {
  try {
    const username = req.params.username.toLowerCase();
    const currentUserId = req.user ? req.user.id : 0;

    const user = await dbAsync.get(
      `SELECT id, username, display_name, email, bio, avatar_url, banner_url, created_at FROM users WHERE username = ?`,
      [username]
    );

    if (!user) return res.status(404).json({ error: 'User not found' });

    const stats = await dbAsync.get(`
      SELECT 
        (SELECT COUNT(*) FROM posts WHERE user_id = ?) as posts_count,
        (SELECT COUNT(*) FROM follows WHERE following_id = ?) as followers_count,
        (SELECT COUNT(*) FROM follows WHERE follower_id = ?) as following_count,
        EXISTS(SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?) as is_following
    `, [user.id, user.id, user.id, currentUserId, user.id]);

    const userPosts = await dbAsync.all(`
      SELECT 
        p.id, p.content, p.image_url, p.created_at,
        u.id as author_id, u.username, u.display_name, u.avatar_url,
        (SELECT COUNT(*) FROM likes WHERE post_id = p.id) as like_count,
        (SELECT COUNT(*) FROM comments WHERE post_id = p.id) as comment_count,
        EXISTS(SELECT 1 FROM likes WHERE post_id = p.id AND user_id = ?) as is_liked
      FROM posts p
      JOIN users u ON p.user_id = u.id
      WHERE p.user_id = ?
      ORDER BY p.created_at DESC
    `, [currentUserId, user.id]);

    res.json({
      profile: {
        ...user,
        ...stats
      },
      posts: userPosts
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Follow / Unfollow Toggle
app.post('/api/users/:username/follow', requireAuth, async (req, res) => {
  try {
    const targetUser = await dbAsync.get(`SELECT id FROM users WHERE username = ?`, [
      req.params.username.toLowerCase()
    ]);
    if (!targetUser) return res.status(404).json({ error: 'User not found' });

    if (targetUser.id === req.user.id) {
      return res.status(400).json({ error: 'You cannot follow yourself' });
    }

    const existingFollow = await dbAsync.get(
      `SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?`,
      [req.user.id, targetUser.id]
    );

    let isFollowing = false;
    if (existingFollow) {
      await dbAsync.run(`DELETE FROM follows WHERE follower_id = ? AND following_id = ?`, [
        req.user.id,
        targetUser.id
      ]);
      isFollowing = false;
    } else {
      await dbAsync.run(`INSERT INTO follows (follower_id, following_id) VALUES (?, ?)`, [
        req.user.id,
        targetUser.id
      ]);
      isFollowing = true;
    }

    const followersCountRow = await dbAsync.get(
      `SELECT COUNT(*) as count FROM follows WHERE following_id = ?`,
      [targetUser.id]
    );

    res.json({ is_following: isFollowing, followers_count: followersCountRow.count });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update Profile
app.put('/api/users/profile', requireAuth, async (req, res) => {
  try {
    const { display_name, bio, avatar_url, banner_url } = req.body;

    await dbAsync.run(
      `UPDATE users 
       SET display_name = COALESCE(?, display_name),
           bio = COALESCE(?, bio),
           avatar_url = COALESCE(?, avatar_url),
           banner_url = COALESCE(?, banner_url)
       WHERE id = ?`,
      [display_name, bio, avatar_url, banner_url, req.user.id]
    );

    const updatedUser = await dbAsync.get(
      `SELECT id, username, display_name, email, bio, avatar_url, banner_url, created_at FROM users WHERE id = ?`,
      [req.user.id]
    );

    res.json(updatedUser);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Search API (users & posts)
app.get('/api/search', optionalAuth, async (req, res) => {
  try {
    const q = req.query.q ? `%${req.query.q.trim()}%` : '%';
    const currentUserId = req.user ? req.user.id : 0;

    const users = await dbAsync.all(
      `SELECT id, username, display_name, bio, avatar_url FROM users 
       WHERE username LIKE ? OR display_name LIKE ? OR bio LIKE ? LIMIT 10`,
      [q, q, q]
    );

    const posts = await dbAsync.all(`
      SELECT 
        p.id, p.content, p.image_url, p.created_at,
        u.id as author_id, u.username, u.display_name, u.avatar_url,
        (SELECT COUNT(*) FROM likes WHERE post_id = p.id) as like_count,
        (SELECT COUNT(*) FROM comments WHERE post_id = p.id) as comment_count,
        EXISTS(SELECT 1 FROM likes WHERE post_id = p.id AND user_id = ?) as is_liked
      FROM posts p
      JOIN users u ON p.user_id = u.id
      WHERE p.content LIKE ?
      ORDER BY p.created_at DESC LIMIT 20
    `, [currentUserId, q]);

    res.json({ users, posts });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Fallback for Single Page App
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`PulseSocial Server running on http://localhost:${PORT}`);
});

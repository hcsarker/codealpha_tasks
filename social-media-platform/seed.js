const bcrypt = require('bcryptjs');
const { initDb, dbAsync } = require('./db');

async function seed() {
  console.log('Initializing Database for seeding...');
  await initDb();

  console.log('Clearing old data...');
  await dbAsync.exec(`
    DELETE FROM follows;
    DELETE FROM likes;
    DELETE FROM comments;
    DELETE FROM posts;
    DELETE FROM users;
  `);

  console.log('Creating demo users...');
  const passwordHash = await bcrypt.hash('password123', 10);

  const usersData = [
    {
      username: 'alex',
      display_name: 'Alex Rivera',
      email: 'alex@example.com',
      bio: 'Full-stack developer & UI designer crafting fluid web experiences ✨',
      avatar_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80',
      banner_url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80'
    },
    {
      username: 'sarah',
      display_name: 'Sarah Chen',
      email: 'sarah@example.com',
      bio: 'AI researcher & photography enthusiast 📷 Exploring neural landscapes.',
      avatar_url: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=300&q=80',
      banner_url: 'https://images.unsplash.com/photo-1579546929518-9e396f3cc809?auto=format&fit=crop&w=1200&q=80'
    },
    {
      username: 'dev_sam',
      display_name: 'Sam Taylor',
      email: 'sam@example.com',
      bio: 'Open source contributor & coffee addict ☕ Building the future of web apps.',
      avatar_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80',
      banner_url: 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=1200&q=80'
    },
    {
      username: 'elena',
      display_name: 'Elena Rostova',
      email: 'elena@example.com',
      bio: 'Digital artist, 3D enthusiast & traveler. Welcome to my creative corner! 🎨',
      avatar_url: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=300&q=80',
      banner_url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80'
    }
  ];

  const userIds = {};
  for (const u of usersData) {
    const res = await dbAsync.run(
      `INSERT INTO users (username, display_name, email, password_hash, bio, avatar_url, banner_url)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [u.username, u.display_name, u.email, passwordHash, u.bio, u.avatar_url, u.banner_url]
    );
    userIds[u.username] = res.lastID;
  }

  console.log('Creating demo posts...');
  const postsData = [
    {
      user_id: userIds['alex'],
      content: 'Just launched PulseSocial! Built using Express.js, SQLite, and Vanilla CSS with glassmorphic aesthetics. What do you all think? 🚀✨',
      image_url: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=800&q=80',
      created_at: new Date(Date.now() - 3600000 * 5).toISOString()
    },
    {
      user_id: userIds['sarah'],
      content: 'Golden hour at the tech summit! Excited to share our latest paper on generative AI architectures tomorrow. 🌅💡',
      image_url: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=800&q=80',
      created_at: new Date(Date.now() - 3600000 * 3).toISOString()
    },
    {
      user_id: userIds['dev_sam'],
      content: 'Clean code is like good art: clear, intentional, and satisfying to read. Spent the morning refactoring our backend pipelines. ☕💻',
      image_url: '',
      created_at: new Date(Date.now() - 3600000 * 2).toISOString()
    },
    {
      user_id: userIds['elena'],
      content: 'Experimenting with procedural 3D art shaders today. Color palettes hit different when lit by volumetric fog! 🎨🌌',
      image_url: 'https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?auto=format&fit=crop&w=800&q=80',
      created_at: new Date(Date.now() - 3600000 * 1).toISOString()
    }
  ];

  const postIds = [];
  for (const p of postsData) {
    const res = await dbAsync.run(
      `INSERT INTO posts (user_id, content, image_url, created_at) VALUES (?, ?, ?, ?)`,
      [p.user_id, p.content, p.image_url, p.created_at]
    );
    postIds.push(res.lastID);
  }

  console.log('Adding comments...');
  const commentsData = [
    { post_id: postIds[0], user_id: userIds['sarah'], content: 'This looks stunning Alex! The dark theme UI is super sleek 🔥' },
    { post_id: postIds[0], user_id: userIds['dev_sam'], content: 'Awesome stack choice! SQLite + Express makes local dev lightning fast.' },
    { post_id: postIds[1], user_id: userIds['alex'], content: 'Can not wait to read the paper Sarah!' },
    { post_id: postIds[3], user_id: userIds['sarah'], content: 'The ambient lighting in that render is surreal 🌌' }
  ];

  for (const c of commentsData) {
    await dbAsync.run(
      `INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)`,
      [c.post_id, c.user_id, c.content]
    );
  }

  console.log('Adding likes...');
  const likesData = [
    { post_id: postIds[0], user_id: userIds['sarah'] },
    { post_id: postIds[0], user_id: userIds['dev_sam'] },
    { post_id: postIds[0], user_id: userIds['elena'] },
    { post_id: postIds[1], user_id: userIds['alex'] },
    { post_id: postIds[1], user_id: userIds['elena'] },
    { post_id: postIds[2], user_id: userIds['alex'] },
    { post_id: postIds[3], user_id: userIds['sarah'] }
  ];

  for (const l of likesData) {
    await dbAsync.run(`INSERT INTO likes (post_id, user_id) VALUES (?, ?)`, [l.post_id, l.user_id]);
  }

  console.log('Adding follow connections...');
  const followsData = [
    { follower_id: userIds['alex'], following_id: userIds['sarah'] },
    { follower_id: userIds['alex'], following_id: userIds['dev_sam'] },
    { follower_id: userIds['sarah'], following_id: userIds['alex'] },
    { follower_id: userIds['dev_sam'], following_id: userIds['alex'] },
    { follower_id: userIds['elena'], following_id: userIds['alex'] }
  ];

  for (const f of followsData) {
    await dbAsync.run(
      `INSERT INTO follows (follower_id, following_id) VALUES (?, ?)`,
      [f.follower_id, f.following_id]
    );
  }

  console.log('Seeding completed successfully!');
}

seed().catch(err => {
  console.error('Seeding error:', err);
  process.exit(1);
});

# PulseSocial — Mini Social Media Platform

**PulseSocial** is a full-stack mini social media web application built with **Express.js**, **SQLite**, and **Vanilla HTML/CSS/JS**. It features a modern glassmorphic design, user profile management, rich media post creation, interactive comments, a like & follow system, and quick demo-user switching.

---

## 🌟 Key Features

- **User Profiles**: Custom bio, avatar & banner header, joined date, and live post/follower/following statistics.
- **Posts & Comments**: Real-time post publishing with text formatting, image preview attachments, and nested comment drawers.
- **Like & Follow System**: Interactive heart animation like buttons and instant follow/unfollow user toggles.
- **Quick Account Switcher**: 1-click login buttons for preset demo accounts (`@alex`, `@sarah`, `@dev_sam`).
- **Search & Explore**: Instant search for users by handle/name and posts by keywords.
- **Glassmorphic UI**: Vibrant gradient accents, dark mode palette, backdrop blur filters, and micro-animations.

---

## 🏗️ Architecture & Tech Stack

- **Frontend**: HTML5, Vanilla CSS3 (Custom Design System), Vanilla JavaScript ES6 (Modular Single-Page Architecture).
- **Backend**: Express.js (Node.js REST API).
- **Database**: SQLite3 (Embedded SQL Relational Database).
- **Authentication**: JSON Web Tokens (JWT) & bcryptjs password hashing.

---

## 🚀 Quick Start Guide

### Prerequisites
- Node.js (v18+)
- npm (v9+)

### Installation & Setup

1. **Navigate to the project directory:**
   ```bash
   cd social-media-platform
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Seed the database with sample data:**
   ```bash
   npm run seed
   ```

4. **Start the server:**
   ```bash
   npm start
   ```

5. **Open in browser:**
   Navigate to `http://localhost:3000`

---

## 📡 API Endpoints Summary

| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/auth/register` | Register a new user | ❌ |
| `POST` | `/api/auth/login` | Login user & return JWT | ❌ |
| `GET` | `/api/auth/me` | Fetch current active user profile | ✅ |
| `GET` | `/api/posts` | Fetch all posts feed | ❌ |
| `POST` | `/api/posts` | Create a new post | ✅ |
| `DELETE` | `/api/posts/:id` | Delete a post | ✅ |
| `POST` | `/api/posts/:id/like` | Toggle like/unlike on a post | ✅ |
| `GET` | `/api/posts/:id/comments` | Fetch comments for a post | ❌ |
| `POST` | `/api/posts/:id/comments` | Add a comment to a post | ✅ |
| `GET` | `/api/users/:username` | Fetch user profile and their posts | ❌ |
| `POST` | `/api/users/:username/follow` | Toggle follow/unfollow a user | ✅ |
| `PUT` | `/api/users/profile` | Update profile bio/avatar/banner | ✅ |
| `GET` | `/api/search` | Search users and posts by query | ❌ |

---

## 📜 License

This project is licensed under the [MIT License](./LICENSE).

---

## 🤝 Contributing & Authors

- **Hridoy Chandra Sarker** ([@hcsarker](https://github.com/hcsarker))
- See [CONTRIBUTING.md](./CONTRIBUTING.md) and [CONTRIBUTORS.md](./CONTRIBUTORS.md).

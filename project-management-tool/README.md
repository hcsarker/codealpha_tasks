# Task 3: Project Management Tool (TaskFlow)

A collaborative, real-time project management application (similar to Trello or Asana) built with **Node.js, Express, Socket.io, and SQLite**.

---

## 🌟 Key Features

- 🔐 **Authentication System**: Secure JWT-based user register & login with hashed passwords (`bcryptjs`).
- 📁 **Group Projects**: Create, edit, and organize multiple project spaces.
- 📋 **Kanban Boards**: Dynamic board columns (e.g., To Do, In Progress, In Review, Done).
- 🏷️ **Task Cards**: Add tasks with priority levels (Low, Medium, High, Urgent), due dates, and rich descriptions.
- 🖐️ **Drag and Drop**: Interactive HTML5 drag-and-drop task movement between columns.
- 💬 **Task Discussions**: Live comment feeds within individual task cards.
- ⚡ **Real-Time Synchronization**: Instant Socket.io events for card moves, task creations, and comment updates across all open browser windows.
- 🔔 **In-App Notifications**: Real-time notifications for task assignments and team activities.

---

## 🚀 Quick Start Instructions

1. **Navigate to project directory:**
   ```bash
   cd project-management-tool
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
   Open [http://localhost:3001](http://localhost:3001)

---

## 🔑 Demo Account Credentials

You can use the pre-seeded account or register a new one:
- **Email**: `hridoy@example.com`
- **Password**: `password123`

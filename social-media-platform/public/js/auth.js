/* ----------------------------------------------------
   PulseSocial Auth & Global Notifications Manager
   ---------------------------------------------------- */

function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;

  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

const Auth = {
  currentUser: null,

  async init() {
    try {
      this.currentUser = await API.getMe();
    } catch (e) {
      this.currentUser = null;
    }
    this.updateUserUI();
  },

  updateUserUI() {
    const userBadge = document.getElementById('userBadge');
    const guestBadge = document.getElementById('guestBadge');
    const userAvatar = document.getElementById('userBadgeAvatar');
    const userName = document.getElementById('userBadgeName');
    const userHandle = document.getElementById('userBadgeHandle');
    const inlineAvatar = document.getElementById('inlineUserAvatar');
    const inlineCreateCard = document.getElementById('inlineCreatePostCard');

    if (this.currentUser) {
      if (userBadge) userBadge.classList.remove('hidden');
      if (guestBadge) guestBadge.classList.add('hidden');
      if (inlineCreateCard) inlineCreateCard.classList.remove('hidden');

      if (userAvatar) userAvatar.src = this.currentUser.avatar_url || `https://api.dicebear.com/7.x/identicon/svg?seed=${this.currentUser.username}`;
      if (userName) userName.textContent = this.currentUser.display_name;
      if (userHandle) userHandle.textContent = `@${this.currentUser.username}`;
      if (inlineAvatar) inlineAvatar.src = this.currentUser.avatar_url || `https://api.dicebear.com/7.x/identicon/svg?seed=${this.currentUser.username}`;
    } else {
      if (userBadge) userBadge.classList.add('hidden');
      if (guestBadge) guestBadge.classList.remove('hidden');
      if (inlineCreateCard) inlineCreateCard.classList.add('hidden');
    }
  },

  async login(username, password) {
    try {
      const data = await API.login(username, password);
      this.currentUser = data.user;
      this.updateUserUI();
      showToast(`Welcome back, ${data.user.display_name}!`, 'success');
      return data;
    } catch (err) {
      showToast(err.message, 'error');
      throw err;
    }
  },

  async register(userData) {
    try {
      const data = await API.register(userData);
      this.currentUser = data.user;
      this.updateUserUI();
      showToast('Account created successfully!', 'success');
      return data;
    } catch (err) {
      showToast(err.message, 'error');
      throw err;
    }
  },

  logout() {
    API.setToken(null);
    this.currentUser = null;
    this.updateUserUI();
    showToast('Logged out successfully.', 'info');
    if (window.app && window.app.loadFeed) {
      window.app.loadFeed();
    }
  }
};

/* ----------------------------------------------------
   PulseSocial App Core Controller & Event Handlers
   ---------------------------------------------------- */

document.addEventListener('DOMContentLoaded', async () => {
  await Auth.init();
  App.init();
});

const App = {
  currentView: 'feed',

  async init() {
    this.bindNavigation();
    this.bindAuthEvents();
    this.bindPostCreation();
    this.bindFeedEvents();
    this.bindProfileEvents();
    this.bindSearchEvents();
    this.bindQuickSwitchers();

    // Check hash on load
    this.handleHashChange();
    window.addEventListener('hashchange', () => this.handleHashChange());

    // Load initial recommendations
    this.loadWhoToFollow();
  },

  // Navigation & Hash Routing
  handleHashChange() {
    const hash = window.location.hash || '#feed';
    if (hash.startsWith('#profile/')) {
      const username = hash.replace('#profile/', '');
      this.switchView('profile');
      this.loadProfile(username);
    } else if (hash === '#explore') {
      this.switchView('explore');
      this.loadExplore();
    } else {
      this.switchView('feed');
      this.loadFeed();
    }
  },

  switchView(viewName) {
    this.currentView = viewName;
    document.querySelectorAll('.view-section').forEach(el => el.classList.add('hidden'));
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));

    const pageTitle = document.getElementById('pageTitle');

    if (viewName === 'feed') {
      document.getElementById('viewFeed').classList.remove('hidden');
      document.getElementById('navHome').classList.add('active');
      if (pageTitle) pageTitle.textContent = 'Home Feed';
    } else if (viewName === 'explore') {
      document.getElementById('viewExplore').classList.remove('hidden');
      document.getElementById('navExplore').classList.add('active');
      if (pageTitle) pageTitle.textContent = 'Explore Community';
    } else if (viewName === 'profile') {
      document.getElementById('viewProfile').classList.remove('hidden');
      document.getElementById('navProfile').classList.add('active');
      if (pageTitle) pageTitle.textContent = 'User Profile';
    }
  },

  bindNavigation() {
    document.getElementById('btnRefreshFeed')?.addEventListener('click', () => {
      if (this.currentView === 'feed') this.loadFeed();
      else if (this.currentView === 'explore') this.loadExplore();
    });

    document.addEventListener('click', (e) => {
      const trigger = e.target.closest('.nav-profile-trigger');
      if (trigger) {
        e.preventDefault();
        const username = trigger.dataset.username;
        if (username) window.location.hash = `#profile/${username}`;
      }
    });
  },

  // Auth Modals & Events
  bindAuthEvents() {
    const authModal = document.getElementById('authModal');
    const btnSidebarLogin = document.getElementById('btnSidebarLogin');
    const btnCloseAuthModal = document.getElementById('btnCloseAuthModal');
    const tabAuthLogin = document.getElementById('tabAuthLogin');
    const tabAuthRegister = document.getElementById('tabAuthRegister');
    const formLogin = document.getElementById('formLogin');
    const formRegister = document.getElementById('formRegister');
    const btnLogout = document.getElementById('btnLogout');

    btnSidebarLogin?.addEventListener('click', () => authModal.classList.remove('hidden'));
    btnCloseAuthModal?.addEventListener('click', () => authModal.classList.add('hidden'));

    tabAuthLogin?.addEventListener('click', () => {
      tabAuthLogin.classList.add('active');
      tabAuthRegister.classList.remove('active');
      formLogin.classList.remove('hidden');
      formRegister.classList.add('hidden');
    });

    tabAuthRegister?.addEventListener('click', () => {
      tabAuthRegister.classList.add('active');
      tabAuthLogin.classList.remove('active');
      formRegister.classList.remove('hidden');
      formLogin.classList.add('hidden');
    });

    formLogin?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const u = document.getElementById('loginUsername').value;
      const p = document.getElementById('loginPassword').value;
      try {
        await Auth.login(u, p);
        authModal.classList.add('hidden');
        this.loadFeed();
      } catch (err) {}
    });

    formRegister?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const userData = {
        username: document.getElementById('regUsername').value,
        display_name: document.getElementById('regDisplayName').value,
        email: document.getElementById('regEmail').value,
        password: document.getElementById('regPassword').value,
        bio: document.getElementById('regBio').value
      };
      try {
        await Auth.register(userData);
        authModal.classList.add('hidden');
        this.loadFeed();
      } catch (err) {}
    });

    btnLogout?.addEventListener('click', () => Auth.logout());
  },

  // Quick Login Buttons
  bindQuickSwitchers() {
    document.querySelectorAll('.quick-user-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const u = btn.dataset.username;
        const p = btn.dataset.password;
        try {
          await Auth.login(u, p);
          this.loadFeed();
        } catch (err) {}
      });
    });
  },

  // Post Creation
  bindPostCreation() {
    const btnToggleImageUrl = document.getElementById('btnToggleImageUrl');
    const postImageUrlInput = document.getElementById('postImageUrlInput');
    const postContentInput = document.getElementById('postContentInput');
    const btnSubmitPost = document.getElementById('btnSubmitPost');
    const btnNewPostSidebar = document.getElementById('btnNewPostSidebar');
    const imagePreviewContainer = document.getElementById('imagePreviewContainer');
    const imagePreview = document.getElementById('imagePreview');
    const btnRemoveImagePreview = document.getElementById('btnRemoveImagePreview');

    btnToggleImageUrl?.addEventListener('click', () => {
      postImageUrlInput.classList.toggle('hidden');
      if (!postImageUrlInput.classList.contains('hidden')) postImageUrlInput.focus();
    });

    postImageUrlInput?.addEventListener('input', () => {
      const url = postImageUrlInput.value.trim();
      if (url) {
        imagePreview.src = url;
        imagePreviewContainer.classList.remove('hidden');
      } else {
        imagePreviewContainer.classList.add('hidden');
      }
    });

    btnRemoveImagePreview?.addEventListener('click', () => {
      postImageUrlInput.value = '';
      imagePreviewContainer.classList.add('hidden');
    });

    btnSubmitPost?.addEventListener('click', () => this.handleCreatePost());

    btnNewPostSidebar?.addEventListener('click', () => {
      if (!Auth.currentUser) {
        document.getElementById('authModal').classList.remove('hidden');
        return;
      }
      this.switchView('feed');
      postContentInput?.focus();
    });
  },

  async handleCreatePost() {
    if (!Auth.currentUser) {
      document.getElementById('authModal').classList.remove('hidden');
      return;
    }

    const contentInput = document.getElementById('postContentInput');
    const imageUrlInput = document.getElementById('postImageUrlInput');
    const content = contentInput.value.trim();
    const image_url = imageUrlInput ? imageUrlInput.value.trim() : '';

    if (!content) {
      showToast('Please enter post content!', 'error');
      return;
    }

    try {
      await API.createPost(content, image_url);
      contentInput.value = '';
      if (imageUrlInput) imageUrlInput.value = '';
      document.getElementById('imagePreviewContainer')?.classList.add('hidden');
      showToast('Post published!', 'success');
      this.loadFeed();
    } catch (err) {
      showToast(err.message, 'error');
    }
  },

  // Feed Loader & Interactive Events
  async loadFeed() {
    const container = document.getElementById('postsFeedContainer');
    if (!container) return;
    container.innerHTML = '<div class="loading-spinner"></div>';

    try {
      const posts = await API.getPosts();
      if (posts.length === 0) {
        container.innerHTML = '<div class="empty-state">No posts yet. Be the first to share something!</div>';
        return;
      }

      container.innerHTML = posts.map(p => Components.renderPostCard(p, Auth.currentUser)).join('');
    } catch (err) {
      container.innerHTML = `<div class="empty-state">Failed to load feed: ${err.message}</div>`;
    }
  },

  bindFeedEvents() {
    const container = document.getElementById('postsFeedContainer');
    const profileFeed = document.getElementById('profilePostsFeed');

    [container, profileFeed].forEach(c => {
      if (!c) return;

      c.addEventListener('click', async (e) => {
        // LIKE BUTTON TOGGLE
        const likeBtn = e.target.closest('.like-btn');
        if (likeBtn) {
          if (!Auth.currentUser) {
            document.getElementById('authModal').classList.remove('hidden');
            return;
          }
          const postId = likeBtn.dataset.postId;
          try {
            const res = await API.toggleLike(postId);
            likeBtn.classList.toggle('liked', res.is_liked);
            const countEl = likeBtn.querySelector('.like-count');
            if (countEl) countEl.textContent = res.like_count;
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        // DELETE POST BUTTON
        const deleteBtn = e.target.closest('.btn-delete-post');
        if (deleteBtn) {
          const postId = deleteBtn.dataset.postId;
          if (confirm('Are you sure you want to delete this post?')) {
            try {
              await API.deletePost(postId);
              showToast('Post deleted', 'info');
              const card = deleteBtn.closest('.post-card');
              card.remove();
            } catch (err) {
              showToast(err.message, 'error');
            }
          }
          return;
        }

        // COMMENT TOGGLE & DRAWER
        const commentBtn = e.target.closest('.comment-btn');
        if (commentBtn) {
          const postId = commentBtn.dataset.postId;
          const section = document.getElementById(`commentsSection-${postId}`);
          if (section) {
            section.classList.toggle('hidden');
            if (!section.classList.contains('hidden')) {
              this.loadComments(postId);
            }
          }
          return;
        }
      });

      // ADD COMMENT SUBMIT
      c.addEventListener('submit', async (e) => {
        const form = e.target.closest('.add-comment-box');
        if (form) {
          e.preventDefault();
          if (!Auth.currentUser) {
            document.getElementById('authModal').classList.remove('hidden');
            return;
          }
          const postId = form.dataset.postId;
          const input = form.querySelector('.add-comment-input');
          const content = input.value.trim();
          if (!content) return;

          try {
            const comment = await API.addComment(postId, content);
            input.value = '';
            const list = document.getElementById(`commentsList-${postId}`);
            if (list) {
              list.insertAdjacentHTML('beforeend', Components.renderCommentItem(comment));
            }
            // Update comment count on post card
            const card = form.closest('.post-card');
            const countEl = card?.querySelector('.comment-count');
            if (countEl) countEl.textContent = parseInt(countEl.textContent || '0') + 1;
          } catch (err) {
            showToast(err.message, 'error');
          }
        }
      });
    });
  },

  async loadComments(postId) {
    const list = document.getElementById(`commentsList-${postId}`);
    if (!list) return;

    try {
      const comments = await API.getComments(postId);
      if (comments.length === 0) {
        list.innerHTML = '<p class="guest-text" style="font-size: 0.8rem;">No comments yet. Start the conversation!</p>';
        return;
      }
      list.innerHTML = comments.map(c => Components.renderCommentItem(c)).join('');
    } catch (err) {
      list.innerHTML = `<p class="guest-text" style="color: var(--danger);">Failed to load comments.</p>`;
    }
  },

  // Profile Management & View
  async loadProfile(username) {
    const profileFeed = document.getElementById('profilePostsFeed');
    if (profileFeed) profileFeed.innerHTML = '<div class="loading-spinner"></div>';

    try {
      const data = await API.getUserProfile(username);
      const { profile, posts } = data;

      document.getElementById('profileDisplayName').textContent = profile.display_name;
      document.getElementById('profileHandle').textContent = `@${profile.username}`;
      document.getElementById('profileBio').textContent = profile.bio || 'No bio provided.';
      document.getElementById('profileAvatar').src = profile.avatar_url || `https://api.dicebear.com/7.x/identicon/svg?seed=${profile.username}`;

      const banner = document.getElementById('profileBanner');
      if (banner) {
        if (profile.banner_url) banner.style.backgroundImage = `url(${profile.banner_url})`;
        else banner.style.backgroundImage = 'none';
      }

      document.getElementById('profilePostsCount').textContent = profile.posts_count;
      document.getElementById('profileFollowersCount').textContent = profile.followers_count;
      document.getElementById('profileFollowingCount').textContent = profile.following_count;

      // Follow / Edit Profile buttons logic
      const btnEditProfile = document.getElementById('btnEditProfile');
      const btnFollowProfile = document.getElementById('btnFollowProfile');

      const isSelf = Auth.currentUser && Auth.currentUser.id === profile.id;
      if (isSelf) {
        btnEditProfile?.classList.remove('hidden');
        btnFollowProfile?.classList.add('hidden');
      } else {
        btnEditProfile?.classList.add('hidden');
        if (btnFollowProfile) {
          btnFollowProfile.classList.remove('hidden');
          btnFollowProfile.textContent = profile.is_following ? 'Following' : 'Follow';
          btnFollowProfile.className = `btn btn-sm ${profile.is_following ? 'btn-outline' : 'btn-primary'}`;
          btnFollowProfile.onclick = async () => {
            if (!Auth.currentUser) {
              document.getElementById('authModal').classList.remove('hidden');
              return;
            }
            try {
              const res = await API.toggleFollow(profile.username);
              document.getElementById('profileFollowersCount').textContent = res.followers_count;
              btnFollowProfile.textContent = res.is_following ? 'Following' : 'Follow';
              btnFollowProfile.className = `btn btn-sm ${res.is_following ? 'btn-outline' : 'btn-primary'}`;
              showToast(res.is_following ? `Following @${profile.username}` : `Unfollowed @${profile.username}`, 'info');
            } catch (err) {
              showToast(err.message, 'error');
            }
          };
        }
      }

      // Render profile posts
      if (profileFeed) {
        if (posts.length === 0) {
          profileFeed.innerHTML = '<div class="empty-state">No posts published by this user yet.</div>';
        } else {
          profileFeed.innerHTML = posts.map(p => Components.renderPostCard(p, Auth.currentUser)).join('');
        }
      }
    } catch (err) {
      if (profileFeed) profileFeed.innerHTML = `<div class="empty-state">User profile not found.</div>`;
    }
  },

  bindProfileEvents() {
    const editModal = document.getElementById('editProfileModal');
    const btnEditProfile = document.getElementById('btnEditProfile');
    const btnCloseEdit = document.getElementById('btnCloseEditProfileModal');
    const formEdit = document.getElementById('formEditProfile');

    btnEditProfile?.addEventListener('click', () => {
      if (!Auth.currentUser) return;
      document.getElementById('editDisplayName').value = Auth.currentUser.display_name || '';
      document.getElementById('editBio').value = Auth.currentUser.bio || '';
      document.getElementById('editAvatarUrl').value = Auth.currentUser.avatar_url || '';
      document.getElementById('editBannerUrl').value = Auth.currentUser.banner_url || '';
      editModal.classList.remove('hidden');
    });

    btnCloseEdit?.addEventListener('click', () => editModal.classList.add('hidden'));

    formEdit?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const updatedData = {
        display_name: document.getElementById('editDisplayName').value.trim(),
        bio: document.getElementById('editBio').value.trim(),
        avatar_url: document.getElementById('editAvatarUrl').value.trim(),
        banner_url: document.getElementById('editBannerUrl').value.trim()
      };

      try {
        const updatedUser = await API.updateProfile(updatedData);
        Auth.currentUser = updatedUser;
        Auth.updateUserUI();
        editModal.classList.add('hidden');
        showToast('Profile updated!', 'success');
        this.loadProfile(updatedUser.username);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  },

  // Search & Explore View
  bindSearchEvents() {
    const exploreSearchInput = document.getElementById('exploreSearchInput');
    const rightSidebarSearch = document.getElementById('rightSidebarSearch');

    const handleSearch = (query) => {
      if (!query) return;
      window.location.hash = '#explore';
      if (exploreSearchInput) exploreSearchInput.value = query;
      this.executeSearch(query);
    };

    exploreSearchInput?.addEventListener('input', (e) => {
      this.executeSearch(e.target.value.trim());
    });

    rightSidebarSearch?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleSearch(rightSidebarSearch.value.trim());
    });
  },

  async loadExplore() {
    const exploreSearchInput = document.getElementById('exploreSearchInput');
    const q = exploreSearchInput ? exploreSearchInput.value.trim() : '';
    this.executeSearch(q);
  },

  async executeSearch(query) {
    const resultsContainer = document.getElementById('exploreResults');
    if (!resultsContainer) return;
    resultsContainer.innerHTML = '<div class="loading-spinner"></div>';

    try {
      const data = await API.search(query);
      const { users, posts } = data;

      let html = '';

      if (users.length > 0) {
        html += `<h4 style="margin-top: 10px; color: var(--text-muted);">People (${users.length})</h4>`;
        html += users.map(u => Components.renderUserCard(u, Auth.currentUser)).join('');
      }

      if (posts.length > 0) {
        html += `<h4 style="margin-top: 16px; color: var(--text-muted);">Posts (${posts.length})</h4>`;
        html += posts.map(p => Components.renderPostCard(p, Auth.currentUser)).join('');
      }

      if (users.length === 0 && posts.length === 0) {
        html = `<div class="empty-state">No users or posts found matching "${query}".</div>`;
      }

      resultsContainer.innerHTML = html;
    } catch (err) {
      resultsContainer.innerHTML = `<div class="empty-state">Search error: ${err.message}</div>`;
    }
  },

  // Recommendations Widget
  async loadWhoToFollow() {
    const list = document.getElementById('whoToFollowList');
    if (!list) return;

    try {
      const data = await API.search('');
      const users = data.users.filter(u => !Auth.currentUser || u.id !== Auth.currentUser.id).slice(0, 3);

      if (users.length === 0) {
        list.innerHTML = '<p class="widget-subtitle">No suggestions right now.</p>';
        return;
      }

      list.innerHTML = users.map(u => Components.renderUserCard(u, Auth.currentUser)).join('');

      // Bind follow toggle inside widget
      list.querySelectorAll('.btn-follow-toggle').forEach(btn => {
        btn.addEventListener('click', async () => {
          if (!Auth.currentUser) {
            document.getElementById('authModal').classList.remove('hidden');
            return;
          }
          const username = btn.dataset.username;
          try {
            const res = await API.toggleFollow(username);
            btn.textContent = res.is_following ? 'Following' : 'Follow';
            btn.className = `btn btn-sm ${res.is_following ? 'btn-outline' : 'btn-primary'}`;
            showToast(res.is_following ? `Following @${username}` : `Unfollowed @${username}`, 'info');
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });
    } catch (err) {
      list.innerHTML = '';
    }
  }
};

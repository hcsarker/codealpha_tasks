/* ----------------------------------------------------
   PulseSocial API Client
   ---------------------------------------------------- */
const API = {
  getToken() {
    return localStorage.getItem('pulse_token');
  },

  setToken(token) {
    if (token) localStorage.setItem('pulse_token', token);
    else localStorage.removeItem('pulse_token');
  },

  async request(endpoint, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers
    };

    const token = this.getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const response = await fetch(endpoint, {
        ...options,
        headers
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Server request failed');
      }
      return data;
    } catch (err) {
      console.error(`API Error on [${endpoint}]:`, err);
      throw err;
    }
  },

  // Auth API
  async login(username, password) {
    const data = await this.request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });
    this.setToken(data.token);
    return data;
  },

  async register(userData) {
    const data = await this.request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(userData)
    });
    this.setToken(data.token);
    return data;
  },

  async getMe() {
    if (!this.getToken()) return null;
    try {
      return await this.request('/api/auth/me');
    } catch (e) {
      this.setToken(null);
      return null;
    }
  },

  // Posts API
  async getPosts() {
    return await this.request('/api/posts');
  },

  async createPost(content, image_url) {
    return await this.request('/api/posts', {
      method: 'POST',
      body: JSON.stringify({ content, image_url })
    });
  },

  async deletePost(id) {
    return await this.request(`/api/posts/${id}`, {
      method: 'DELETE'
    });
  },

  async toggleLike(postId) {
    return await this.request(`/api/posts/${postId}/like`, {
      method: 'POST'
    });
  },

  // Comments API
  async getComments(postId) {
    return await this.request(`/api/posts/${postId}/comments`);
  },

  async addComment(postId, content) {
    return await this.request(`/api/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content })
    });
  },

  // Profile & Follow API
  async getUserProfile(username) {
    return await this.request(`/api/users/${username}`);
  },

  async toggleFollow(username) {
    return await this.request(`/api/users/${username}/follow`, {
      method: 'POST'
    });
  },

  async updateProfile(profileData) {
    return await this.request('/api/users/profile', {
      method: 'PUT',
      body: JSON.stringify(profileData)
    });
  },

  // Search API
  async search(query) {
    return await this.request(`/api/search?q=${encodeURIComponent(query)}`);
  }
};

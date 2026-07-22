/* ----------------------------------------------------
   PulseSocial UI Component Builders
   ---------------------------------------------------- */

function timeAgo(dateString) {
  const date = new Date(dateString);
  const seconds = Math.floor((new Date() - date) / 1000);

  let interval = Math.floor(seconds / 31536000);
  if (interval >= 1) return interval + 'y ago';
  interval = Math.floor(seconds / 2592000);
  if (interval >= 1) return interval + 'mo ago';
  interval = Math.floor(seconds / 86400);
  if (interval >= 1) return interval + 'd ago';
  interval = Math.floor(seconds / 3600);
  if (interval >= 1) return interval + 'h ago';
  interval = Math.floor(seconds / 60);
  if (interval >= 1) return interval + 'm ago';
  return 'Just now';
}

function escapeHtml(text) {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatPostText(text) {
  const escaped = escapeHtml(text);
  // Highlight hashtags
  return escaped.replace(/#(\w+)/g, '<span class="hashtag">#$1</span>');
}

const Components = {
  renderPostCard(post, currentUser) {
    const isOwner = currentUser && currentUser.id === post.author_id;
    const isLiked = !!post.is_liked;

    return `
      <article class="post-card" data-post-id="${post.id}">
        <div class="post-header">
          <a href="#profile/${post.username}" class="post-author nav-profile-trigger" data-username="${post.username}">
            <img src="${post.avatar_url || 'https://api.dicebear.com/7.x/identicon/svg?seed=' + post.username}" class="avatar avatar-md" alt="${escapeHtml(post.display_name)}">
            <div class="author-names">
              <span class="author-name">${escapeHtml(post.display_name)}</span>
              <span class="author-handle">@${escapeHtml(post.username)}</span>
            </div>
          </a>
          <div class="post-meta-right">
            <span class="post-time">${timeAgo(post.created_at)}</span>
            ${isOwner ? `
              <button class="btn-icon btn-delete-post" data-post-id="${post.id}" title="Delete post">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
              </button>
            ` : ''}
          </div>
        </div>

        <div class="post-body">
          ${formatPostText(post.content)}
        </div>

        ${post.image_url ? `
          <div class="post-media">
            <img src="${post.image_url}" alt="Post media" loading="lazy" onerror="this.style.display='none'">
          </div>
        ` : ''}

        <div class="post-footer">
          <button class="action-btn like-btn ${isLiked ? 'liked' : ''}" data-post-id="${post.id}">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="${isLiked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>
            <span class="like-count">${post.like_count || 0}</span>
          </button>

          <button class="action-btn comment-btn" data-post-id="${post.id}">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z"/></svg>
            <span class="comment-count">${post.comment_count || 0}</span>
          </button>
        </div>

        <div class="comments-section hidden" id="commentsSection-${post.id}">
          <div class="comments-list" id="commentsList-${post.id}">
            <div class="loading-spinner"></div>
          </div>
          ${currentUser ? `
            <form class="add-comment-box" data-post-id="${post.id}">
              <input type="text" placeholder="Write a comment..." class="add-comment-input" required>
              <button type="submit" class="btn btn-primary btn-sm">Reply</button>
            </form>
          ` : `
            <p class="guest-text" style="text-align: center; margin-top: 8px;">Log in to reply to this post.</p>
          `}
        </div>
      </article>
    `;
  },

  renderCommentItem(comment) {
    return `
      <div class="comment-item">
        <a href="#profile/${comment.username}" class="nav-profile-trigger" data-username="${comment.username}">
          <img src="${comment.avatar_url || 'https://api.dicebear.com/7.x/identicon/svg?seed=' + comment.username}" class="avatar avatar-sm" alt="${escapeHtml(comment.display_name)}">
        </a>
        <div class="comment-content-box">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <a href="#profile/${comment.username}" class="comment-author-name nav-profile-trigger" data-username="${comment.username}" style="color: inherit; text-decoration: none;">${escapeHtml(comment.display_name)}</a>
            <span style="font-size: 0.75rem; color: var(--text-muted);">${timeAgo(comment.created_at)}</span>
          </div>
          <p class="comment-text">${escapeHtml(comment.content)}</p>
        </div>
      </div>
    `;
  },

  renderUserCard(user, currentUser) {
    const isSelf = currentUser && currentUser.id === user.id;

    return `
      <div class="user-follow-item">
        <a href="#profile/${user.username}" class="post-author nav-profile-trigger" data-username="${user.username}">
          <img src="${user.avatar_url || 'https://api.dicebear.com/7.x/identicon/svg?seed=' + user.username}" class="avatar avatar-md" alt="${escapeHtml(user.display_name)}">
          <div class="author-names">
            <span class="author-name">${escapeHtml(user.display_name)}</span>
            <span class="author-handle">@${escapeHtml(user.username)}</span>
          </div>
        </a>
        ${!isSelf ? `
          <button class="btn btn-sm ${user.is_following ? 'btn-outline' : 'btn-primary'} btn-follow-toggle" data-username="${user.username}">
            ${user.is_following ? 'Following' : 'Follow'}
          </button>
        ` : ''}
      </div>
    `;
  }
};

/**
 * 协作分享界面管理模块
 * 提供协作者管理、分享链接生成、权限控制等UI组件
 */

/**
 * 协作UI管理器类
 */
class CollaborationUI {
  constructor() {
    // 检查依赖
    this.collaborationManager = null;
    this.authManager = window.AuthManager ? new window.AuthManager() : null;
    
    // UI元素引用
    this.collaborationModal = null;
    this.shareModal = null;
    this.currentTaskListId = null;
    
    // 初始化
    this.initialize();
  }

  /**
   * 初始化协作UI
   */
  async initialize() {
    try {
      // 等待CollaborationManager加载
      if (window.CollaborationManager) {
        this.collaborationManager = new window.CollaborationManager();
      }

      // 创建UI组件
      this.createCollaborationModal();
      this.createShareModal();
      this.createNotificationContainer();
      
      // 绑定事件
      this.bindEvents();
      
      console.log('CollaborationUI initialized successfully');
    } catch (error) {
      console.error('Failed to initialize CollaborationUI:', error);
    }
  }

  /**
   * 创建协作管理模态框
   */
  createCollaborationModal() {
    const modal = document.createElement('div');
    modal.id = 'collaboration-modal';
    modal.className = 'modal';
    modal.innerHTML = `
      <div class="modal-content">
        <div class="modal-header">
          <h2>协作管理</h2>
          <button type="button" class="close-btn" data-close="collaboration-modal">&times;</button>
        </div>
        
        <div class="modal-body">
          <!-- 任务列表信息 -->
          <div class="task-list-info">
            <h3 id="collab-list-name">加载中...</h3>
            <p id="collab-list-description">-</p>
          </div>

          <!-- 标签页 -->
          <div class="collaboration-tabs">
            <button type="button" class="tab-btn active" data-tab="collaborators">
              协作者 <span id="collaborator-count" class="badge">0</span>
            </button>
            <button type="button" class="tab-btn" data-tab="share-links">
              分享链接 <span id="share-link-count" class="badge">0</span>
            </button>
            <button type="button" class="tab-btn" data-tab="permissions">
              权限设置
            </button>
          </div>

          <!-- 协作者标签页 -->
          <div id="collaborators-tab" class="tab-content active">
            <div class="action-bar">
              <input type="email" id="invite-email" placeholder="输入邮箱地址邀请协作者">
              <select id="invite-permission">
                <option value="read">只读</option>
                <option value="write">编辑</option>
                <option value="admin">管理员</option>
              </select>
              <button type="button" id="invite-collaborator-btn" class="primary-btn">
                邀请协作者
              </button>
            </div>
            
            <div id="collaborators-list" class="collaborators-list">
              <p class="loading">加载协作者中...</p>
            </div>
          </div>

          <!-- 分享链接标签页 -->
          <div id="share-links-tab" class="tab-content">
            <div class="action-bar">
              <select id="share-permission">
                <option value="read">只读权限</option>
                <option value="write">编辑权限</option>
              </select>
              <input type="number" id="share-expires-hours" placeholder="有效期(小时)" min="1" max="168">
              <input type="number" id="share-max-usage" placeholder="最大使用次数" min="1">
              <button type="button" id="create-share-link-btn" class="primary-btn">
                创建分享链接
              </button>
            </div>
            
            <div id="share-links-list" class="share-links-list">
              <p class="loading">加载分享链接中...</p>
            </div>
          </div>

          <!-- 权限设置标签页 -->
          <div id="permissions-tab" class="tab-content">
            <div class="permissions-settings">
              <h4>权限说明</h4>
              <div class="permission-descriptions">
                <div class="permission-item">
                  <strong>只读</strong>: 可以查看任务列表和任务内容
                </div>
                <div class="permission-item">
                  <strong>编辑</strong>: 可以添加、修改、删除任务
                </div>
                <div class="permission-item">
                  <strong>管理员</strong>: 可以管理协作者和分享设置
                </div>
                <div class="permission-item">
                  <strong>所有者</strong>: 拥有完全控制权限
                </div>
              </div>
              
              <div class="list-settings">
                <h4>列表设置</h4>
                <label class="checkbox-label">
                  <input type="checkbox" id="allow-public-sharing">
                  允许通过分享链接公开访问
                </label>
                <label class="checkbox-label">
                  <input type="checkbox" id="allow-task-assignment">
                  允许任务分配功能
                </label>
              </div>
            </div>
          </div>
        </div>

        <div class="modal-footer">
          <button type="button" class="secondary-btn" data-close="collaboration-modal">关闭</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    this.collaborationModal = modal;
  }

  /**
   * 创建分享模态框
   */
  createShareModal() {
    const modal = document.createElement('div');
    modal.id = 'share-modal';
    modal.className = 'modal';
    modal.innerHTML = `
      <div class="modal-content">
        <div class="modal-header">
          <h2>分享任务列表</h2>
          <button type="button" class="close-btn" data-close="share-modal">&times;</button>
        </div>
        
        <div class="modal-body">
          <div class="share-link-result">
            <label for="generated-share-link">分享链接:</label>
            <div class="input-group">
              <input type="text" id="generated-share-link" readonly>
              <button type="button" id="copy-share-link-btn" class="copy-btn">复制</button>
            </div>
          </div>
          
          <div class="share-details">
            <p><strong>权限:</strong> <span id="share-link-permission"></span></p>
            <p><strong>有效期:</strong> <span id="share-link-expires"></span></p>
            <p><strong>最大使用:</strong> <span id="share-link-max-usage"></span></p>
          </div>
          
          <div class="share-actions">
            <p class="tip">将此链接发送给需要协作的用户，他们可以通过链接加入任务列表协作。</p>
          </div>
        </div>

        <div class="modal-footer">
          <button type="button" class="secondary-btn" data-close="share-modal">关闭</button>
          <button type="button" id="revoke-share-link-btn" class="danger-btn">撤销链接</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    this.shareModal = modal;
  }

  /**
   * 创建通知容器
   */
  createNotificationContainer() {
    let container = document.getElementById('notification-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'notification-container';
      container.className = 'notification-container';
      document.body.appendChild(container);
    }
  }

  /**
   * 绑定事件监听器
   */
  bindEvents() {
    // 模态框关闭事件
    document.addEventListener('click', (e) => {
      if (e.target.hasAttribute('data-close')) {
        this.closeModal(e.target.getAttribute('data-close'));
      }
    });

    // 标签页切换事件
    document.addEventListener('click', (e) => {
      if (e.target.classList.contains('tab-btn')) {
        this.switchTab(e.target.getAttribute('data-tab'));
      }
    });

    // 协作功能按钮事件
    this.bindCollaborationEvents();
    
    // 监听协作管理器事件
    if (this.collaborationManager) {
      this.bindCollaborationManagerEvents();
    }
  }

  /**
   * 绑定协作功能事件
   */
  bindCollaborationEvents() {
    // 邀请协作者
    const inviteBtn = document.getElementById('invite-collaborator-btn');
    if (inviteBtn) {
      inviteBtn.addEventListener('click', () => this.handleInviteCollaborator());
    }

    // 创建分享链接
    const createShareBtn = document.getElementById('create-share-link-btn');
    if (createShareBtn) {
      createShareBtn.addEventListener('click', () => this.handleCreateShareLink());
    }

    // 复制分享链接
    const copyBtn = document.getElementById('copy-share-link-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => this.handleCopyShareLink());
    }

    // 撤销分享链接
    const revokeBtn = document.getElementById('revoke-share-link-btn');
    if (revokeBtn) {
      revokeBtn.addEventListener('click', () => this.handleRevokeShareLink());
    }
  }

  /**
   * 绑定协作管理器事件
   */
  bindCollaborationManagerEvents() {
    this.collaborationManager.addEventListener(window.COLLABORATION_EVENTS.COLLABORATOR_ADDED, (event) => {
      this.onCollaboratorAdded(event.detail);
    });

    this.collaborationManager.addEventListener(window.COLLABORATION_EVENTS.COLLABORATOR_REMOVED, (event) => {
      this.onCollaboratorRemoved(event.detail);
    });

    this.collaborationManager.addEventListener(window.COLLABORATION_EVENTS.SHARE_CREATED, (event) => {
      this.onShareCreated(event.detail);
    });

    this.collaborationManager.addEventListener(window.COLLABORATION_EVENTS.PERMISSION_CHANGED, (event) => {
      this.onPermissionChanged(event.detail);
    });
  }

  // ============================================
  // 模态框管理
  // ============================================

  /**
   * 打开协作管理模态框
   * @param {string} taskListId - 任务列表ID
   */
  async openCollaborationModal(taskListId) {
    if (!this.collaborationManager || !this.authManager?.isAuthenticated) {
      this.showNotification('请先登录以使用协作功能', 'warning');
      return;
    }

    this.currentTaskListId = taskListId;
    this.collaborationModal.style.display = 'block';
    
    // 加载数据
    await this.loadCollaborationData(taskListId);
  }

  /**
   * 关闭模态框
   * @param {string} modalId - 模态框ID
   */
  closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.style.display = 'none';
    }
  }

  /**
   * 切换标签页
   * @param {string} tabName - 标签页名称
   */
  switchTab(tabName) {
    // 更新标签按钮状态
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
    
    // 更新内容区域
    document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
    document.getElementById(`${tabName}-tab`).classList.add('active');
  }

  // ============================================
  // 数据加载
  // ============================================

  /**
   * 加载协作数据
   * @param {string} taskListId - 任务列表ID
   */
  async loadCollaborationData(taskListId) {
    try {
      // 加载任务列表信息
      await this.loadTaskListInfo(taskListId);
      
      // 加载协作者列表
      await this.loadCollaborators(taskListId);
      
      // 加载分享链接
      await this.loadShareLinks(taskListId);
      
    } catch (error) {
      console.error('Failed to load collaboration data:', error);
      this.showNotification('加载协作数据失败', 'error');
    }
  }

  /**
   * 加载任务列表信息
   */
  async loadTaskListInfo(taskListId) {
    try {
      const taskListInfo = await this.collaborationManager.getTaskListInfo(taskListId);
      
      const nameEl = document.getElementById('collab-list-name');
      const descEl = document.getElementById('collab-list-description');
      
      if (taskListInfo) {
        nameEl.textContent = taskListInfo.name || '未命名列表';
        descEl.textContent = taskListInfo.description || '暂无描述';
      } else {
        nameEl.textContent = '当前任务列表';
        descEl.textContent = '本地任务列表';
      }
    } catch (error) {
      console.error('Failed to load task list info:', error);
    }
  }

  /**
   * 加载协作者列表
   */
  async loadCollaborators(taskListId) {
    try {
      const collaborators = await this.collaborationManager.getCollaborators(taskListId);
      this.renderCollaborators(collaborators);
      
      // 更新计数
      document.getElementById('collaborator-count').textContent = collaborators.length;
    } catch (error) {
      console.error('Failed to load collaborators:', error);
      this.renderCollaborators([]);
    }
  }

  /**
   * 加载分享链接
   */
  async loadShareLinks(taskListId) {
    try {
      // 这里需要实现获取分享链接的方法
      const shareLinks = await this.getShareLinks(taskListId);
      this.renderShareLinks(shareLinks);
      
      // 更新计数
      document.getElementById('share-link-count').textContent = shareLinks.length;
    } catch (error) {
      console.error('Failed to load share links:', error);
      this.renderShareLinks([]);
    }
  }

  // ============================================
  // UI渲染
  // ============================================

  /**
   * 渲染协作者列表
   */
  renderCollaborators(collaborators) {
    const container = document.getElementById('collaborators-list');
    
    if (collaborators.length === 0) {
      container.innerHTML = '<p class="empty-state">暂无协作者</p>';
      return;
    }

    const html = collaborators.map(collaborator => `
      <div class="collaborator-item" data-user-id="${collaborator.user_id}">
        <div class="collaborator-info">
          <div class="collaborator-avatar">
            <img src="${this.getAvatarUrl(collaborator.user_id)}" alt="Avatar" 
                 onerror="this.src='data:image/svg+xml,<svg xmlns=\\"http://www.w3.org/2000/svg\\" width=\\"32\\" height=\\"32\\" viewBox=\\"0 0 32 32\\"><circle cx=\\"16\\" cy=\\"16\\" r=\\"16\\" fill=\\"#ddd\\"/><text x=\\"16\\" y=\\"20\\" text-anchor=\\"middle\\" fill=\\"white\\" font-size=\\"12\\">U</text></svg>'">
          </div>
          <div class="collaborator-details">
            <div class="collaborator-name">${this.getUserDisplayName(collaborator.user_id)}</div>
            <div class="collaborator-email">${collaborator.user_id}</div>
          </div>
        </div>
        
        <div class="collaborator-actions">
          <select class="permission-select" data-user-id="${collaborator.user_id}" ${!this.canManagePermissions() ? 'disabled' : ''}>
            <option value="read" ${collaborator.permission === 'read' ? 'selected' : ''}>只读</option>
            <option value="write" ${collaborator.permission === 'write' ? 'selected' : ''}>编辑</option>
            <option value="admin" ${collaborator.permission === 'admin' ? 'selected' : ''}>管理员</option>
          </select>
          
          ${this.canManagePermissions() ? `
            <button type="button" class="remove-collaborator-btn" data-user-id="${collaborator.user_id}" title="移除协作者">
              <span class="icon">×</span>
            </button>
          ` : ''}
        </div>
      </div>
    `).join('');

    container.innerHTML = html;
    
    // 绑定权限选择事件
    container.addEventListener('change', (e) => {
      if (e.target.classList.contains('permission-select')) {
        this.handlePermissionChange(e.target.getAttribute('data-user-id'), e.target.value);
      }
    });
    
    // 绑定移除协作者事件
    container.addEventListener('click', (e) => {
      if (e.target.closest('.remove-collaborator-btn')) {
        const userId = e.target.closest('.remove-collaborator-btn').getAttribute('data-user-id');
        this.handleRemoveCollaborator(userId);
      }
    });
  }

  /**
   * 渲染分享链接列表
   */
  renderShareLinks(shareLinks) {
    const container = document.getElementById('share-links-list');
    
    if (shareLinks.length === 0) {
      container.innerHTML = '<p class="empty-state">暂无分享链接</p>';
      return;
    }

    const html = shareLinks.map(link => `
      <div class="share-link-item" data-token-id="${link.id}">
        <div class="share-link-info">
          <div class="share-link-url">
            <input type="text" readonly value="${this.generateShareUrl(link.id)}">
            <button type="button" class="copy-btn" data-text="${this.generateShareUrl(link.id)}">复制</button>
          </div>
          <div class="share-link-details">
            <span class="permission-badge permission-${link.permission}">${this.getPermissionDisplayName(link.permission)}</span>
            <span class="created-date">创建于 ${this.formatDate(link.created_at)}</span>
            ${link.expires_at ? `<span class="expires-date">过期时间 ${this.formatDate(link.expires_at)}</span>` : ''}
            ${link.usage_count > 0 ? `<span class="usage-count">使用 ${link.usage_count} 次</span>` : ''}
          </div>
        </div>
        
        <div class="share-link-actions">
          <button type="button" class="revoke-link-btn" data-token-id="${link.id}">撤销</button>
        </div>
      </div>
    `).join('');

    container.innerHTML = html;
    
    // 绑定事件
    container.addEventListener('click', (e) => {
      if (e.target.classList.contains('copy-btn')) {
        this.copyToClipboard(e.target.getAttribute('data-text'));
      } else if (e.target.classList.contains('revoke-link-btn')) {
        this.handleRevokeLink(e.target.getAttribute('data-token-id'));
      }
    });
  }

  // ============================================
  // 事件处理
  // ============================================

  /**
   * 处理邀请协作者
   */
  async handleInviteCollaborator() {
    try {
      const emailInput = document.getElementById('invite-email');
      const permissionSelect = document.getElementById('invite-permission');
      
      const email = emailInput.value.trim();
      const permission = permissionSelect.value;
      
      if (!email) {
        this.showNotification('请输入邮箱地址', 'warning');
        return;
      }
      
      if (!this.isValidEmail(email)) {
        this.showNotification('请输入有效的邮箱地址', 'warning');
        return;
      }

      // 这里需要将邮箱转换为用户ID，或者通过邮箱邀请
      // 暂时使用邮箱作为用户ID的占位符
      await this.collaborationManager.addCollaborator(this.currentTaskListId, email, permission);
      
      // 清空输入
      emailInput.value = '';
      permissionSelect.value = 'read';
      
      this.showNotification('协作者邀请成功', 'success');
      
      // 重新加载协作者列表
      await this.loadCollaborators(this.currentTaskListId);
    } catch (error) {
      console.error('Failed to invite collaborator:', error);
      this.showNotification(error.message || '邀请协作者失败', 'error');
    }
  }

  /**
   * 处理创建分享链接
   */
  async handleCreateShareLink() {
    try {
      const permissionSelect = document.getElementById('share-permission');
      const expiresInput = document.getElementById('share-expires-hours');
      const maxUsageInput = document.getElementById('share-max-usage');
      
      const permission = permissionSelect.value;
      const expiresHours = parseInt(expiresInput.value) || null;
      const maxUsage = parseInt(maxUsageInput.value) || null;
      
      const options = {
        permission
      };
      
      if (expiresHours) {
        options.expiresAt = new Date(Date.now() + expiresHours * 60 * 60 * 1000).toISOString();
      }
      
      if (maxUsage) {
        options.maxUsage = maxUsage;
      }

      const token = await this.collaborationManager.createShareLink(this.currentTaskListId, options);
      
      // 显示分享链接
      this.showShareLinkModal(token);
      
      // 重新加载分享链接列表
      await this.loadShareLinks(this.currentTaskListId);
      
      // 清空输入
      expiresInput.value = '';
      maxUsageInput.value = '';
    } catch (error) {
      console.error('Failed to create share link:', error);
      this.showNotification(error.message || '创建分享链接失败', 'error');
    }
  }

  /**
   * 处理权限变更
   */
  async handlePermissionChange(userId, newPermission) {
    try {
      await this.collaborationManager.changeCollaboratorPermission(this.currentTaskListId, userId, newPermission);
      this.showNotification('权限修改成功', 'success');
    } catch (error) {
      console.error('Failed to change permission:', error);
      this.showNotification(error.message || '权限修改失败', 'error');
      
      // 重新加载以恢复原状态
      await this.loadCollaborators(this.currentTaskListId);
    }
  }

  /**
   * 处理移除协作者
   */
  async handleRemoveCollaborator(userId) {
    if (!confirm('确定要移除该协作者吗？')) {
      return;
    }

    try {
      await this.collaborationManager.removeCollaborator(this.currentTaskListId, userId);
      this.showNotification('协作者移除成功', 'success');
      
      // 重新加载协作者列表
      await this.loadCollaborators(this.currentTaskListId);
    } catch (error) {
      console.error('Failed to remove collaborator:', error);
      this.showNotification(error.message || '移除协作者失败', 'error');
    }
  }

  /**
   * 显示分享链接模态框
   */
  showShareLinkModal(token) {
    const shareUrl = this.generateShareUrl(token.id);
    
    document.getElementById('generated-share-link').value = shareUrl;
    document.getElementById('share-link-permission').textContent = this.getPermissionDisplayName(token.permission);
    document.getElementById('share-link-expires').textContent = 
      token.expiresAt ? this.formatDate(token.expiresAt) : '永久有效';
    document.getElementById('share-link-max-usage').textContent = 
      token.maxUsage ? `${token.maxUsage} 次` : '无限制';
    
    // 存储当前分享令牌ID用于撤销
    this.shareModal.setAttribute('data-token-id', token.id);
    
    this.shareModal.style.display = 'block';
  }

  /**
   * 处理复制分享链接
   */
  handleCopyShareLink() {
    const linkInput = document.getElementById('generated-share-link');
    this.copyToClipboard(linkInput.value);
  }

  /**
   * 处理撤销分享链接
   */
  async handleRevokeShareLink() {
    const tokenId = this.shareModal.getAttribute('data-token-id');
    await this.handleRevokeLink(tokenId);
    this.closeModal('share-modal');
  }

  /**
   * 处理撤销链接
   */
  async handleRevokeLink(tokenId) {
    if (!confirm('确定要撤销该分享链接吗？撤销后链接将无法使用。')) {
      return;
    }

    try {
      await this.collaborationManager.revokeShareLink(tokenId);
      this.showNotification('分享链接已撤销', 'success');
      
      // 重新加载分享链接列表
      await this.loadShareLinks(this.currentTaskListId);
    } catch (error) {
      console.error('Failed to revoke share link:', error);
      this.showNotification(error.message || '撤销分享链接失败', 'error');
    }
  }

  // ============================================
  // 协作管理器事件处理
  // ============================================

  /**
   * 协作者添加事件处理
   */
  onCollaboratorAdded(data) {
    this.showNotification(`成功添加协作者`, 'success');
    if (data.taskListId === this.currentTaskListId) {
      this.loadCollaborators(this.currentTaskListId);
    }
  }

  /**
   * 协作者移除事件处理
   */
  onCollaboratorRemoved(data) {
    this.showNotification(`协作者已被移除`, 'info');
    if (data.taskListId === this.currentTaskListId) {
      this.loadCollaborators(this.currentTaskListId);
    }
  }

  /**
   * 分享创建事件处理
   */
  onShareCreated(data) {
    if (data.taskListId === this.currentTaskListId) {
      this.loadShareLinks(this.currentTaskListId);
    }
  }

  /**
   * 权限变更事件处理
   */
  onPermissionChanged(data) {
    this.showNotification('权限已更新', 'info');
    if (data.taskListId === this.currentTaskListId) {
      this.loadCollaborators(this.currentTaskListId);
    }
  }

  // ============================================
  // 辅助方法
  // ============================================

  /**
   * 获取分享链接（模拟）
   */
  async getShareLinks(taskListId) {
    // 这里需要实现获取任务列表的分享链接
    // 暂时返回空数组
    return [];
  }

  /**
   * 生成分享URL
   */
  generateShareUrl(tokenId) {
    const baseUrl = window.location.origin + window.location.pathname;
    return `${baseUrl}?share=${tokenId}`;
  }

  /**
   * 获取权限显示名称
   */
  getPermissionDisplayName(permission) {
    const names = {
      'read': '只读',
      'write': '编辑',
      'admin': '管理员',
      'owner': '所有者'
    };
    return names[permission] || permission;
  }

  /**
   * 格式化日期
   */
  formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleString('zh-CN');
  }

  /**
   * 检查是否有管理权限
   */
  canManagePermissions() {
    // 这里需要实现权限检查逻辑
    return true; // 临时返回true
  }

  /**
   * 获取用户头像URL
   */
  getAvatarUrl(userId) {
    // 生成默认头像
    const firstChar = userId.charAt(0).toUpperCase();
    return `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#007bff"/><text x="16" y="20" text-anchor="middle" fill="white" font-size="12">${firstChar}</text></svg>`;
  }

  /**
   * 获取用户显示名称
   */
  getUserDisplayName(userId) {
    // 暂时使用邮箱前缀作为显示名称
    if (userId.includes('@')) {
      return userId.split('@')[0];
    }
    return userId;
  }

  /**
   * 验证邮箱格式
   */
  isValidEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  /**
   * 复制到剪贴板
   */
  async copyToClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
      this.showNotification('已复制到剪贴板', 'success');
    } catch (error) {
      console.error('Failed to copy to clipboard:', error);
      // 降级处理
      this.fallbackCopyToClipboard(text);
    }
  }

  /**
   * 降级复制方法
   */
  fallbackCopyToClipboard(text) {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    
    try {
      document.execCommand('copy');
      this.showNotification('已复制到剪贴板', 'success');
    } catch (error) {
      this.showNotification('复制失败，请手动复制', 'error');
    }
    
    document.body.removeChild(textArea);
  }

  /**
   * 显示通知消息
   */
  showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.textContent = message;
    
    const container = document.getElementById('notification-container');
    container.appendChild(notification);
    
    // 自动移除通知
    setTimeout(() => {
      if (notification.parentNode) {
        notification.parentNode.removeChild(notification);
      }
    }, 4000);
  }
}

// 导出到全局命名空间
if (typeof window !== 'undefined') {
  window.CollaborationUI = CollaborationUI;
}

// 模块导出
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CollaborationUI };
}
/**
 * 协作分享管理器模块
 * 实现任务列表分享、权限管理、协作功能
 * 基于Supabase数据库和认证系统构建
 */

/**
 * 权限级别常量
 */
const COLLABORATION_PERMISSIONS = {
  OWNER: 'owner',    // 所有者 - 完全控制
  ADMIN: 'admin',    // 管理员 - 可管理协作者和权限
  WRITE: 'write',    // 编辑者 - 可增删改任务
  READ: 'read'       // 查看者 - 只读访问
};

/**
 * 协作事件类型
 */
const COLLABORATION_EVENTS = {
  SHARE_CREATED: 'share_created',
  SHARE_REVOKED: 'share_revoked', 
  PERMISSION_CHANGED: 'permission_changed',
  COLLABORATOR_ADDED: 'collaborator_added',
  COLLABORATOR_REMOVED: 'collaborator_removed',
  TASK_ASSIGNED: 'task_assigned',
  TASK_SHARED: 'task_shared'
};

/**
 * 分享令牌数据模型
 */
class ShareToken {
  constructor(data) {
    this.id = data.id || this.generateTokenId();
    this.taskListId = data.taskListId || data.task_list_id;
    this.createdBy = data.createdBy || data.created_by;
    this.permission = data.permission || COLLABORATION_PERMISSIONS.READ;
    this.expiresAt = data.expiresAt || data.expires_at;
    this.createdAt = data.createdAt || data.created_at || Date.now();
    this.isActive = data.isActive !== undefined ? data.isActive : data.is_active !== false;
    this.usageCount = data.usageCount || data.usage_count || 0;
    this.maxUsage = data.maxUsage || data.max_usage || null; // null = unlimited
  }

  generateTokenId() {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 15);
    return `share_${timestamp}_${random}`;
  }

  isExpired() {
    if (!this.expiresAt) return false;
    return new Date() > new Date(this.expiresAt);
  }

  canBeUsed() {
    if (!this.isActive) return false;
    if (this.isExpired()) return false;
    if (this.maxUsage && this.usageCount >= this.maxUsage) return false;
    return true;
  }

  toJSON() {
    return {
      id: this.id,
      task_list_id: this.taskListId,
      created_by: this.createdBy,
      permission: this.permission,
      expires_at: this.expiresAt,
      created_at: this.createdAt,
      is_active: this.isActive,
      usage_count: this.usageCount,
      max_usage: this.maxUsage
    };
  }
}

/**
 * 协作分享管理器类
 */
class CollaborationManager {
  constructor() {
    // 检查依赖
    this.authManager = window.AuthManager ? new window.AuthManager() : null;
    this.supabaseClient = window.SupabaseClient || null;
    this.storageService = window.TodoStorage?.storageManager || null;

    if (!this.authManager) {
      console.warn('CollaborationManager: AuthManager not available, collaboration features will be limited');
    }

    if (!this.supabaseClient) {
      console.warn('CollaborationManager: SupabaseClient not available, collaboration will work in offline mode only');
    }

    // 事件系统
    this.eventListeners = new Map();
    
    // 缓存
    this.collaboratorsCache = new Map(); // taskListId -> collaborators[]
    this.permissionsCache = new Map(); // userId -> permissions[]
    this.shareTokensCache = new Map(); // taskListId -> tokens[]

    // 初始化
    this.initialize();
  }

  /**
   * 初始化协作管理器
   */
  async initialize() {
    try {
      // 监听认证状态变化
      if (this.authManager) {
        this.authManager.addEventListener('authStateChanged', (event) => {
          this.handleAuthStateChange(event.detail);
        });
      }

      // 清理过期的分享令牌
      await this.cleanupExpiredTokens();

      console.log('CollaborationManager initialized successfully');
    } catch (error) {
      console.error('Failed to initialize CollaborationManager:', error);
    }
  }

  /**
   * 处理认证状态变化
   */
  handleAuthStateChange(authState) {
    if (!authState.isAuthenticated) {
      // 用户登出，清理缓存
      this.clearCaches();
    } else {
      // 用户登录，刷新协作数据
      this.refreshCollaborationData();
    }
  }

  /**
   * 清理所有缓存
   */
  clearCaches() {
    this.collaboratorsCache.clear();
    this.permissionsCache.clear();
    this.shareTokensCache.clear();
  }

  /**
   * 刷新协作数据
   */
  async refreshCollaborationData() {
    try {
      if (!this.supabaseClient || !this.authManager?.isAuthenticated) return;

      const user = this.authManager.getCurrentUser();
      if (!user) return;

      // 刷新用户权限
      await this.loadUserPermissions(user.id);
      
      // 发送刷新事件
      this.emit('collaborationDataRefreshed', { userId: user.id });
    } catch (error) {
      console.error('Failed to refresh collaboration data:', error);
    }
  }

  // ============================================
  // 任务列表分享功能
  // ============================================

  /**
   * 创建任务列表分享链接
   * @param {string} taskListId - 任务列表ID
   * @param {Object} options - 分享选项
   * @returns {Promise<ShareToken>} 分享令牌
   */
  async createShareLink(taskListId, options = {}) {
    try {
      if (!this.authManager?.isAuthenticated) {
        throw new Error('需要登录才能创建分享链接');
      }

      const user = this.authManager.getCurrentUser();
      
      // 验证权限
      if (!await this.canManageSharing(taskListId, user.id)) {
        throw new Error('没有权限管理该任务列表的分享');
      }

      const token = new ShareToken({
        taskListId,
        createdBy: user.id,
        permission: options.permission || COLLABORATION_PERMISSIONS.READ,
        expiresAt: options.expiresAt,
        maxUsage: options.maxUsage
      });

      if (this.supabaseClient) {
        // 保存到数据库
        await this.saveShareToken(token);
      } else {
        // 离线模式：保存到本地存储
        await this.saveShareTokenLocally(token);
      }

      // 更新缓存
      this.updateShareTokensCache(taskListId, token);

      // 发送事件
      this.emit(COLLABORATION_EVENTS.SHARE_CREATED, {
        token,
        taskListId,
        createdBy: user.id
      });

      return token;
    } catch (error) {
      console.error('Failed to create share link:', error);
      throw error;
    }
  }

  /**
   * 使用分享链接加入协作
   * @param {string} tokenId - 分享令牌ID
   * @returns {Promise<Object>} 加入结果
   */
  async joinByShareLink(tokenId) {
    try {
      if (!this.authManager?.isAuthenticated) {
        throw new Error('需要登录才能加入协作');
      }

      const user = this.authManager.getCurrentUser();
      
      // 获取分享令牌
      const token = await this.getShareToken(tokenId);
      if (!token) {
        throw new Error('分享链接无效或已过期');
      }

      if (!token.canBeUsed()) {
        throw new Error('分享链接已过期或达到使用限制');
      }

      // 检查用户是否已经是协作者
      if (await this.isCollaborator(token.taskListId, user.id)) {
        return {
          success: true,
          message: '您已经是该任务列表的协作者',
          taskListId: token.taskListId
        };
      }

      // 添加为协作者
      await this.addCollaborator(token.taskListId, user.id, token.permission, token.createdBy);

      // 更新令牌使用次数
      token.usageCount++;
      await this.updateShareToken(token);

      // 获取任务列表信息
      const taskList = await this.getTaskListInfo(token.taskListId);

      return {
        success: true,
        message: `成功加入任务列表"${taskList?.name || '未知'}"`,
        taskListId: token.taskListId,
        permission: token.permission
      };
    } catch (error) {
      console.error('Failed to join by share link:', error);
      throw error;
    }
  }

  /**
   * 撤销分享链接
   * @param {string} tokenId - 分享令牌ID
   */
  async revokeShareLink(tokenId) {
    try {
      if (!this.authManager?.isAuthenticated) {
        throw new Error('需要登录才能撤销分享');
      }

      const user = this.authManager.getCurrentUser();
      const token = await this.getShareToken(tokenId);
      
      if (!token) {
        throw new Error('分享链接不存在');
      }

      // 验证权限
      if (!await this.canManageSharing(token.taskListId, user.id)) {
        throw new Error('没有权限撤销该分享链接');
      }

      // 标记为无效
      token.isActive = false;
      await this.updateShareToken(token);

      // 清理缓存
      this.removeFromShareTokensCache(token.taskListId, tokenId);

      // 发送事件
      this.emit(COLLABORATION_EVENTS.SHARE_REVOKED, {
        tokenId,
        taskListId: token.taskListId,
        revokedBy: user.id
      });

      return { success: true, message: '分享链接已撤销' };
    } catch (error) {
      console.error('Failed to revoke share link:', error);
      throw error;
    }
  }

  // ============================================
  // 协作者管理功能
  // ============================================

  /**
   * 添加协作者
   * @param {string} taskListId - 任务列表ID
   * @param {string} userId - 用户ID
   * @param {string} permission - 权限级别
   * @param {string} addedBy - 添加者ID
   */
  async addCollaborator(taskListId, userId, permission = COLLABORATION_PERMISSIONS.READ, addedBy = null) {
    try {
      if (!this.authManager?.isAuthenticated) {
        throw new Error('需要登录才能添加协作者');
      }

      const currentUser = this.authManager.getCurrentUser();
      const adderId = addedBy || currentUser.id;

      // 验证权限
      if (!await this.canManageCollaborators(taskListId, adderId)) {
        throw new Error('没有权限管理协作者');
      }

      // 检查是否已经是协作者
      if (await this.isCollaborator(taskListId, userId)) {
        throw new Error('用户已经是协作者');
      }

      if (this.supabaseClient) {
        // 保存到数据库
        const { error } = await this.supabaseClient
          .from('task_list_shares')
          .insert({
            task_list_id: taskListId,
            user_id: userId,
            permission: permission,
            created_by: adderId
          });

        if (error) throw error;
      } else {
        // 离线模式处理
        await this.addCollaboratorLocally(taskListId, userId, permission, adderId);
      }

      // 更新缓存
      this.updateCollaboratorsCache(taskListId, userId, permission);

      // 发送事件
      this.emit(COLLABORATION_EVENTS.COLLABORATOR_ADDED, {
        taskListId,
        userId,
        permission,
        addedBy: adderId
      });

      return { success: true, message: '协作者添加成功' };
    } catch (error) {
      console.error('Failed to add collaborator:', error);
      throw error;
    }
  }

  /**
   * 移除协作者
   * @param {string} taskListId - 任务列表ID
   * @param {string} userId - 用户ID
   */
  async removeCollaborator(taskListId, userId) {
    try {
      if (!this.authManager?.isAuthenticated) {
        throw new Error('需要登录才能移除协作者');
      }

      const currentUser = this.authManager.getCurrentUser();

      // 验证权限
      if (!await this.canManageCollaborators(taskListId, currentUser.id)) {
        throw new Error('没有权限管理协作者');
      }

      if (this.supabaseClient) {
        // 从数据库删除
        const { error } = await this.supabaseClient
          .from('task_list_shares')
          .delete()
          .eq('task_list_id', taskListId)
          .eq('user_id', userId);

        if (error) throw error;
      } else {
        // 离线模式处理
        await this.removeCollaboratorLocally(taskListId, userId);
      }

      // 更新缓存
      this.removeFromCollaboratorsCache(taskListId, userId);

      // 发送事件
      this.emit(COLLABORATION_EVENTS.COLLABORATOR_REMOVED, {
        taskListId,
        userId,
        removedBy: currentUser.id
      });

      return { success: true, message: '协作者移除成功' };
    } catch (error) {
      console.error('Failed to remove collaborator:', error);
      throw error;
    }
  }

  /**
   * 更改协作者权限
   * @param {string} taskListId - 任务列表ID
   * @param {string} userId - 用户ID
   * @param {string} newPermission - 新权限级别
   */
  async changeCollaboratorPermission(taskListId, userId, newPermission) {
    try {
      if (!Object.values(COLLABORATION_PERMISSIONS).includes(newPermission)) {
        throw new Error('无效的权限级别');
      }

      if (!this.authManager?.isAuthenticated) {
        throw new Error('需要登录才能修改权限');
      }

      const currentUser = this.authManager.getCurrentUser();

      // 验证权限
      if (!await this.canManageCollaborators(taskListId, currentUser.id)) {
        throw new Error('没有权限管理协作者');
      }

      if (this.supabaseClient) {
        // 更新数据库
        const { error } = await this.supabaseClient
          .from('task_list_shares')
          .update({ permission: newPermission })
          .eq('task_list_id', taskListId)
          .eq('user_id', userId);

        if (error) throw error;
      } else {
        // 离线模式处理
        await this.changeCollaboratorPermissionLocally(taskListId, userId, newPermission);
      }

      // 更新缓存
      this.updateCollaboratorsCache(taskListId, userId, newPermission);

      // 发送事件
      this.emit(COLLABORATION_EVENTS.PERMISSION_CHANGED, {
        taskListId,
        userId,
        newPermission,
        changedBy: currentUser.id
      });

      return { success: true, message: '权限修改成功' };
    } catch (error) {
      console.error('Failed to change collaborator permission:', error);
      throw error;
    }
  }

  /**
   * 获取任务列表的协作者列表
   * @param {string} taskListId - 任务列表ID
   * @returns {Promise<Array>} 协作者列表
   */
  async getCollaborators(taskListId) {
    try {
      // 先从缓存获取
      if (this.collaboratorsCache.has(taskListId)) {
        return this.collaboratorsCache.get(taskListId);
      }

      let collaborators = [];

      if (this.supabaseClient && this.authManager?.isAuthenticated) {
        // 从数据库获取
        const { data, error } = await this.supabaseClient
          .from('task_list_shares')
          .select(`
            user_id,
            permission,
            created_at,
            created_by
          `)
          .eq('task_list_id', taskListId);

        if (error) throw error;
        collaborators = data || [];
      } else {
        // 离线模式
        collaborators = await this.getCollaboratorsLocally(taskListId);
      }

      // 更新缓存
      this.collaboratorsCache.set(taskListId, collaborators);

      return collaborators;
    } catch (error) {
      console.error('Failed to get collaborators:', error);
      return [];
    }
  }

  // ============================================
  // 权限检查功能
  // ============================================

  /**
   * 检查用户是否有访问任务列表的权限
   * @param {string} taskListId - 任务列表ID
   * @param {string} userId - 用户ID
   * @returns {Promise<boolean>}
   */
  async hasAccessToTaskList(taskListId, userId) {
    try {
      // 检查是否是所有者
      if (await this.isTaskListOwner(taskListId, userId)) {
        return true;
      }

      // 检查是否是协作者
      return await this.isCollaborator(taskListId, userId);
    } catch (error) {
      console.error('Failed to check task list access:', error);
      return false;
    }
  }

  /**
   * 检查用户对任务列表的权限级别
   * @param {string} taskListId - 任务列表ID
   * @param {string} userId - 用户ID
   * @returns {Promise<string|null>} 权限级别
   */
  async getUserPermission(taskListId, userId) {
    try {
      // 检查是否是所有者
      if (await this.isTaskListOwner(taskListId, userId)) {
        return COLLABORATION_PERMISSIONS.OWNER;
      }

      // 获取协作权限
      const collaborators = await this.getCollaborators(taskListId);
      const collaborator = collaborators.find(c => c.user_id === userId);
      
      return collaborator?.permission || null;
    } catch (error) {
      console.error('Failed to get user permission:', error);
      return null;
    }
  }

  /**
   * 检查用户是否可以编辑任务
   * @param {string} taskListId - 任务列表ID
   * @param {string} userId - 用户ID
   * @returns {Promise<boolean>}
   */
  async canEditTasks(taskListId, userId) {
    const permission = await this.getUserPermission(taskListId, userId);
    return [
      COLLABORATION_PERMISSIONS.OWNER,
      COLLABORATION_PERMISSIONS.ADMIN,
      COLLABORATION_PERMISSIONS.WRITE
    ].includes(permission);
  }

  /**
   * 检查用户是否可以管理协作者
   * @param {string} taskListId - 任务列表ID
   * @param {string} userId - 用户ID
   * @returns {Promise<boolean>}
   */
  async canManageCollaborators(taskListId, userId) {
    const permission = await this.getUserPermission(taskListId, userId);
    return [
      COLLABORATION_PERMISSIONS.OWNER,
      COLLABORATION_PERMISSIONS.ADMIN
    ].includes(permission);
  }

  /**
   * 检查用户是否可以管理分享
   * @param {string} taskListId - 任务列表ID
   * @param {string} userId - 用户ID
   * @returns {Promise<boolean>}
   */
  async canManageSharing(taskListId, userId) {
    const permission = await this.getUserPermission(taskListId, userId);
    return [
      COLLABORATION_PERMISSIONS.OWNER,
      COLLABORATION_PERMISSIONS.ADMIN
    ].includes(permission);
  }

  // ============================================
  // 辅助方法
  // ============================================

  /**
   * 检查用户是否是任务列表所有者
   */
  async isTaskListOwner(taskListId, userId) {
    try {
      if (this.supabaseClient && this.authManager?.isAuthenticated) {
        const { data, error } = await this.supabaseClient
          .from('task_lists')
          .select('owner_id')
          .eq('id', taskListId)
          .single();

        if (error) throw error;
        return data?.owner_id === userId;
      } else {
        // 离线模式：假设当前用户是所有者
        return true;
      }
    } catch (error) {
      console.error('Failed to check task list owner:', error);
      return false;
    }
  }

  /**
   * 检查用户是否是协作者
   */
  async isCollaborator(taskListId, userId) {
    try {
      const collaborators = await this.getCollaborators(taskListId);
      return collaborators.some(c => c.user_id === userId);
    } catch (error) {
      console.error('Failed to check collaborator status:', error);
      return false;
    }
  }

  /**
   * 获取任务列表信息
   */
  async getTaskListInfo(taskListId) {
    try {
      if (this.supabaseClient && this.authManager?.isAuthenticated) {
        const { data, error } = await this.supabaseClient
          .from('task_lists')
          .select('name, description, owner_id')
          .eq('id', taskListId)
          .single();

        if (error) throw error;
        return data;
      }
      return null;
    } catch (error) {
      console.error('Failed to get task list info:', error);
      return null;
    }
  }

  // ============================================
  // 分享令牌数据库操作
  // ============================================

  /**
   * 保存分享令牌到数据库
   */
  async saveShareToken(token) {
    const { error } = await this.supabaseClient
      .from('share_tokens')
      .insert(token.toJSON());

    if (error) throw error;
  }

  /**
   * 获取分享令牌
   */
  async getShareToken(tokenId) {
    try {
      if (this.supabaseClient && this.authManager?.isAuthenticated) {
        const { data, error } = await this.supabaseClient
          .from('share_tokens')
          .select('*')
          .eq('id', tokenId)
          .eq('is_active', true)
          .single();

        if (error) throw error;
        return data ? new ShareToken(data) : null;
      } else {
        // 离线模式
        return await this.getShareTokenLocally(tokenId);
      }
    } catch (error) {
      console.error('Failed to get share token:', error);
      return null;
    }
  }

  /**
   * 更新分享令牌
   */
  async updateShareToken(token) {
    if (this.supabaseClient && this.authManager?.isAuthenticated) {
      const { error } = await this.supabaseClient
        .from('share_tokens')
        .update(token.toJSON())
        .eq('id', token.id);

      if (error) throw error;
    } else {
      // 离线模式
      await this.updateShareTokenLocally(token);
    }
  }

  /**
   * 清理过期令牌
   */
  async cleanupExpiredTokens() {
    try {
      if (this.supabaseClient && this.authManager?.isAuthenticated) {
        const { error } = await this.supabaseClient
          .from('share_tokens')
          .update({ is_active: false })
          .lt('expires_at', new Date().toISOString())
          .eq('is_active', true);

        if (error) console.warn('Failed to cleanup expired tokens:', error);
      }
    } catch (error) {
      console.error('Error during token cleanup:', error);
    }
  }

  // ============================================
  // 离线模式支持
  // ============================================

  /**
   * 离线模式保存分享令牌
   */
  async saveShareTokenLocally(token) {
    const key = `share_tokens_${token.taskListId}`;
    const existing = JSON.parse(this.storageService?.getItem(key) || '[]');
    existing.push(token.toJSON());
    this.storageService?.setItem(key, JSON.stringify(existing));
  }

  /**
   * 离线模式获取分享令牌
   */
  async getShareTokenLocally(tokenId) {
    // 搜索所有任务列表的分享令牌
    const keys = Object.keys(localStorage).filter(k => k.startsWith('share_tokens_'));
    
    for (const key of keys) {
      const tokens = JSON.parse(localStorage.getItem(key) || '[]');
      const token = tokens.find(t => t.id === tokenId && t.is_active);
      if (token) return new ShareToken(token);
    }
    
    return null;
  }

  /**
   * 离线模式更新分享令牌
   */
  async updateShareTokenLocally(token) {
    const key = `share_tokens_${token.taskListId}`;
    const tokens = JSON.parse(this.storageService?.getItem(key) || '[]');
    const index = tokens.findIndex(t => t.id === token.id);
    
    if (index >= 0) {
      tokens[index] = token.toJSON();
      this.storageService?.setItem(key, JSON.stringify(tokens));
    }
  }

  /**
   * 离线模式添加协作者
   */
  async addCollaboratorLocally(taskListId, userId, permission, addedBy) {
    const key = `collaborators_${taskListId}`;
    const existing = JSON.parse(this.storageService?.getItem(key) || '[]');
    
    existing.push({
      user_id: userId,
      permission: permission,
      created_by: addedBy,
      created_at: new Date().toISOString()
    });
    
    this.storageService?.setItem(key, JSON.stringify(existing));
  }

  /**
   * 离线模式获取协作者
   */
  async getCollaboratorsLocally(taskListId) {
    const key = `collaborators_${taskListId}`;
    return JSON.parse(this.storageService?.getItem(key) || '[]');
  }

  /**
   * 离线模式移除协作者
   */
  async removeCollaboratorLocally(taskListId, userId) {
    const key = `collaborators_${taskListId}`;
    const collaborators = JSON.parse(this.storageService?.getItem(key) || '[]');
    const filtered = collaborators.filter(c => c.user_id !== userId);
    this.storageService?.setItem(key, JSON.stringify(filtered));
  }

  /**
   * 离线模式修改协作者权限
   */
  async changeCollaboratorPermissionLocally(taskListId, userId, newPermission) {
    const key = `collaborators_${taskListId}`;
    const collaborators = JSON.parse(this.storageService?.getItem(key) || '[]');
    const collaborator = collaborators.find(c => c.user_id === userId);
    
    if (collaborator) {
      collaborator.permission = newPermission;
      this.storageService?.setItem(key, JSON.stringify(collaborators));
    }
  }

  // ============================================
  // 缓存管理
  // ============================================

  updateCollaboratorsCache(taskListId, userId, permission) {
    if (!this.collaboratorsCache.has(taskListId)) {
      this.collaboratorsCache.set(taskListId, []);
    }
    
    const collaborators = this.collaboratorsCache.get(taskListId);
    const existing = collaborators.find(c => c.user_id === userId);
    
    if (existing) {
      existing.permission = permission;
    } else {
      collaborators.push({
        user_id: userId,
        permission: permission,
        created_at: new Date().toISOString()
      });
    }
  }

  removeFromCollaboratorsCache(taskListId, userId) {
    if (!this.collaboratorsCache.has(taskListId)) return;
    
    const collaborators = this.collaboratorsCache.get(taskListId);
    const filtered = collaborators.filter(c => c.user_id !== userId);
    this.collaboratorsCache.set(taskListId, filtered);
  }

  updateShareTokensCache(taskListId, token) {
    if (!this.shareTokensCache.has(taskListId)) {
      this.shareTokensCache.set(taskListId, []);
    }
    
    const tokens = this.shareTokensCache.get(taskListId);
    tokens.push(token);
  }

  removeFromShareTokensCache(taskListId, tokenId) {
    if (!this.shareTokensCache.has(taskListId)) return;
    
    const tokens = this.shareTokensCache.get(taskListId);
    const filtered = tokens.filter(t => t.id !== tokenId);
    this.shareTokensCache.set(taskListId, filtered);
  }

  // ============================================
  // 事件系统
  // ============================================

  /**
   * 添加事件监听器
   */
  addEventListener(eventType, callback) {
    if (!this.eventListeners.has(eventType)) {
      this.eventListeners.set(eventType, []);
    }
    this.eventListeners.get(eventType).push(callback);
  }

  /**
   * 移除事件监听器
   */
  removeEventListener(eventType, callback) {
    if (!this.eventListeners.has(eventType)) return;
    
    const callbacks = this.eventListeners.get(eventType);
    const index = callbacks.indexOf(callback);
    if (index > -1) {
      callbacks.splice(index, 1);
    }
  }

  /**
   * 发送事件
   */
  emit(eventType, data) {
    if (!this.eventListeners.has(eventType)) return;
    
    const callbacks = this.eventListeners.get(eventType);
    callbacks.forEach(callback => {
      try {
        callback({ type: eventType, detail: data });
      } catch (error) {
        console.error(`Error in event callback for ${eventType}:`, error);
      }
    });
  }

  // ============================================
  // 用户数据加载
  // ============================================

  /**
   * 加载用户权限数据
   */
  async loadUserPermissions(userId) {
    try {
      if (!this.supabaseClient) return [];

      const { data, error } = await this.supabaseClient
        .from('task_list_shares')
        .select(`
          task_list_id,
          permission,
          created_at,
          task_lists (
            name,
            description,
            owner_id
          )
        `)
        .eq('user_id', userId);

      if (error) throw error;

      // 更新缓存
      this.permissionsCache.set(userId, data || []);
      
      return data || [];
    } catch (error) {
      console.error('Failed to load user permissions:', error);
      return [];
    }
  }
}

// 导出到全局命名空间
if (typeof window !== 'undefined') {
  window.CollaborationManager = CollaborationManager;
  window.COLLABORATION_PERMISSIONS = COLLABORATION_PERMISSIONS;
  window.COLLABORATION_EVENTS = COLLABORATION_EVENTS;
  window.ShareToken = ShareToken;
}

// 模块导出
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CollaborationManager,
    COLLABORATION_PERMISSIONS,
    COLLABORATION_EVENTS,
    ShareToken
  };
}
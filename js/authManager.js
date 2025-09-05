/**
 * 认证管理器模块
 * 实现渐进式认证架构，支持匿名模式和Supabase Auth集成
 * 保持零依赖核心原则，认证功能为可选增强
 */

/**
 * 简单JWT处理类（仅用于客户端token解析，不做签名验证）
 */
class SimpleJWT {
  static decode(token) {
    try {
      const payload = token.split('.')[1];
      if (!payload) return null;
      
      const decoded = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
      return JSON.parse(decoded);
    } catch (error) {
      console.warn('JWT decode failed:', error);
      return null;
    }
  }
  
  static isExpired(token) {
    const payload = this.decode(token);
    if (!payload || !payload.exp) return true;
    
    return Date.now() >= (payload.exp * 1000);
  }
}

/**
 * 用户数据模型
 */
class User {
  constructor(data) {
    this.id = data.id || null;
    this.email = data.email || '';
    this.displayName = data.displayName || data.user_metadata?.display_name || '';
    this.avatarUrl = data.avatarUrl || data.user_metadata?.avatar_url || '';
    this.createdAt = data.createdAt || data.created_at || Date.now();
    this.isAnonymous = data.isAnonymous || false;
    this.lastLoginAt = data.lastLoginAt || Date.now();
    
    // 扩展属性
    this.preferences = data.preferences || {};
    this.metadata = data.metadata || {};
  }
  
  /**
   * 获取显示名称，优先级：displayName > email > 匿名用户
   */
  getDisplayName() {
    if (this.displayName) return this.displayName;
    if (this.email) return this.email.split('@')[0];
    return this.isAnonymous ? '匿名用户' : '未知用户';
  }
  
  /**
   * 转换为可序列化的对象
   */
  toJSON() {
    return {
      id: this.id,
      email: this.email,
      displayName: this.displayName,
      avatarUrl: this.avatarUrl,
      createdAt: this.createdAt,
      isAnonymous: this.isAnonymous,
      lastLoginAt: this.lastLoginAt,
      preferences: this.preferences,
      metadata: this.metadata
    };
  }
}

/**
 * 认证管理器类
 */
class AuthManager {
  constructor() {
    // 检查依赖
    if (typeof window.TodoStorage === 'undefined') {
      console.warn('TodoStorage not available, AuthManager will use fallback storage');
    }
    
    // 初始化存储
    this.storage = window.TodoStorage?.storageManager || {
      getItem: (key) => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
      removeItem: (key) => localStorage.removeItem(key)
    };
    
    // 认证状态
    this.currentUser = null;
    this.authToken = null;
    this.refreshToken = null;
    this.isAuthenticated = false;
    this.authMode = 'anonymous'; // 'anonymous' | 'supabase'
    
    // Supabase客户端（如果可用）
    this.supabaseClient = null;
    this.supabaseAvailable = false;
    
    // 事件监听器
    this.eventListeners = {
      authStateChanged: [],
      userSignedIn: [],
      userSignedOut: [],
      authError: [],
      tokenRefreshed: []
    };
    
    // 配置
    this.config = {
      autoRefresh: true,
      refreshThreshold: 5 * 60 * 1000, // 5分钟
      sessionTimeout: 24 * 60 * 60 * 1000, // 24小时
      storageKeys: {
        user: 'auth_user',
        token: 'auth_token',
        refreshToken: 'auth_refresh_token',
        authMode: 'auth_mode',
        anonymousData: 'anonymous_data'
      }
    };
    
    this.initialize();
  }
  
  /**
   * 初始化认证管理器
   */
  async initialize() {
    try {
      // 检查Supabase是否可用
      this.checkSupabaseAvailability();
      
      // 恢复认证状态
      await this.restoreAuthState();
      
      // 如果有有效token，尝试自动刷新
      if (this.authToken && this.config.autoRefresh) {
        this.startTokenRefreshTimer();
      }
      
      console.log('AuthManager initialized successfully');
    } catch (error) {
      console.error('AuthManager initialization failed:', error);
      // 降级到匿名模式
      await this.setAnonymousMode();
    }
  }
  
  /**
   * 检查Supabase是否可用
   */
  checkSupabaseAvailability() {
    this.supabaseAvailable = typeof window.supabase !== 'undefined' && 
                            typeof window.supabaseClient !== 'undefined';
    
    if (this.supabaseAvailable) {
      this.supabaseClient = window.supabaseClient;
      console.log('Supabase Auth available');
    } else {
      console.log('Supabase not available, using anonymous mode');
    }
  }
  
  /**
   * 恢复认证状态
   */
  async restoreAuthState() {
    try {
      const savedAuthMode = this.storage.getItem(this.config.storageKeys.authMode);
      const savedUser = this.storage.getItem(this.config.storageKeys.user);
      const savedToken = this.storage.getItem(this.config.storageKeys.token);
      
      if (savedAuthMode === 'supabase' && this.supabaseAvailable && savedToken && savedUser) {
        // 尝试恢复Supabase会话
        const userData = JSON.parse(savedUser);
        
        // 检查token是否过期
        if (SimpleJWT.isExpired(savedToken)) {
          console.log('Saved token expired, attempting refresh');
          await this.refreshAuthToken();
        } else {
          this.currentUser = new User(userData);
          this.authToken = savedToken;
          this.isAuthenticated = true;
          this.authMode = 'supabase';
          
          this.emitEvent('authStateChanged', { user: this.currentUser, isAuthenticated: true });
        }
      } else {
        // 设置匿名模式
        await this.setAnonymousMode();
      }
    } catch (error) {
      console.error('Failed to restore auth state:', error);
      await this.setAnonymousMode();
    }
  }
  
  /**
   * 设置匿名模式
   */
  async setAnonymousMode() {
    this.currentUser = new User({
      id: this.generateAnonymousId(),
      isAnonymous: true,
      displayName: '匿名用户'
    });
    this.authToken = null;
    this.refreshToken = null;
    this.isAuthenticated = false;
    this.authMode = 'anonymous';
    
    // 保存匿名用户状态
    this.storage.setItem(this.config.storageKeys.authMode, 'anonymous');
    this.storage.setItem(this.config.storageKeys.user, JSON.stringify(this.currentUser.toJSON()));
    
    this.emitEvent('authStateChanged', { user: this.currentUser, isAuthenticated: false });
  }
  
  /**
   * 用户注册
   */
  async signUp(email, password, options = {}) {
    if (!this.supabaseAvailable) {
      throw new Error('认证服务不可用，请在匿名模式下使用应用');
    }
    
    try {
      const { data, error } = await this.supabaseClient.auth.signUp({
        email,
        password,
        options: {
          data: {
            display_name: options.displayName || '',
            avatar_url: options.avatarUrl || ''
          }
        }
      });
      
      if (error) throw error;
      
      if (data.user) {
        // 注册成功，但可能需要邮箱验证
        return {
          user: new User(data.user),
          needsVerification: !data.user.email_confirmed_at,
          message: data.user.email_confirmed_at ? '注册成功' : '注册成功，请查收验证邮件'
        };
      }
      
      throw new Error('注册失败');
    } catch (error) {
      console.error('Sign up failed:', error);
      this.emitEvent('authError', { type: 'signUp', error });
      throw error;
    }
  }
  
  /**
   * 用户登录
   */
  async signIn(email, password) {
    if (!this.supabaseAvailable) {
      throw new Error('认证服务不可用，请在匿名模式下使用应用');
    }
    
    try {
      const { data, error } = await this.supabaseClient.auth.signInWithPassword({
        email,
        password
      });
      
      if (error) throw error;
      
      if (data.user && data.session) {
        // 保存当前匿名数据以便后续迁移
        await this.backupAnonymousData();
        
        // 更新认证状态
        this.currentUser = new User(data.user);
        this.authToken = data.session.access_token;
        this.refreshToken = data.session.refresh_token;
        this.isAuthenticated = true;
        this.authMode = 'supabase';
        
        // 保存认证状态
        await this.saveAuthState();
        
        // 启动token刷新
        if (this.config.autoRefresh) {
          this.startTokenRefreshTimer();
        }
        
        this.emitEvent('userSignedIn', { user: this.currentUser });
        this.emitEvent('authStateChanged', { user: this.currentUser, isAuthenticated: true });
        
        return { user: this.currentUser, message: '登录成功' };
      }
      
      throw new Error('登录失败');
    } catch (error) {
      console.error('Sign in failed:', error);
      this.emitEvent('authError', { type: 'signIn', error });
      throw error;
    }
  }
  
  /**
   * 用户登出
   */
  async signOut() {
    try {
      if (this.supabaseAvailable && this.authMode === 'supabase') {
        const { error } = await this.supabaseClient.auth.signOut();
        if (error) {
          console.warn('Supabase sign out error:', error);
        }
      }
      
      // 清除认证状态
      await this.clearAuthState();
      
      // 回到匿名模式
      await this.setAnonymousMode();
      
      this.emitEvent('userSignedOut', {});
      
      return { message: '已登出' };
    } catch (error) {
      console.error('Sign out failed:', error);
      throw error;
    }
  }
  
  /**
   * 密码重置
   */
  async resetPassword(email) {
    if (!this.supabaseAvailable) {
      throw new Error('认证服务不可用');
    }
    
    try {
      const { error } = await this.supabaseClient.auth.resetPasswordForEmail(email);
      if (error) throw error;
      
      return { message: '密码重置邮件已发送' };
    } catch (error) {
      console.error('Password reset failed:', error);
      this.emitEvent('authError', { type: 'resetPassword', error });
      throw error;
    }
  }
  
  /**
   * 刷新认证令牌
   */
  async refreshAuthToken() {
    if (!this.supabaseAvailable || !this.refreshToken) {
      throw new Error('无法刷新令牌');
    }
    
    try {
      const { data, error } = await this.supabaseClient.auth.refreshSession({
        refresh_token: this.refreshToken
      });
      
      if (error) throw error;
      
      if (data.session) {
        this.authToken = data.session.access_token;
        this.refreshToken = data.session.refresh_token;
        
        if (data.user) {
          this.currentUser = new User(data.user);
        }
        
        await this.saveAuthState();
        this.emitEvent('tokenRefreshed', { token: this.authToken });
        
        return true;
      }
      
      throw new Error('令牌刷新失败');
    } catch (error) {
      console.error('Token refresh failed:', error);
      // 刷新失败，清除认证状态
      await this.signOut();
      throw error;
    }
  }
  
  /**
   * 启动令牌自动刷新定时器
   */
  startTokenRefreshTimer() {
    this.clearTokenRefreshTimer();
    
    if (!this.authToken) return;
    
    const payload = SimpleJWT.decode(this.authToken);
    if (!payload || !payload.exp) return;
    
    const expiresAt = payload.exp * 1000;
    const refreshAt = expiresAt - this.config.refreshThreshold;
    const delay = Math.max(refreshAt - Date.now(), 60000); // 至少1分钟后刷新
    
    this.tokenRefreshTimer = setTimeout(async () => {
      try {
        await this.refreshAuthToken();
        this.startTokenRefreshTimer(); // 递归设置下一次刷新
      } catch (error) {
        console.error('Auto token refresh failed:', error);
      }
    }, delay);
  }
  
  /**
   * 清除令牌刷新定时器
   */
  clearTokenRefreshTimer() {
    if (this.tokenRefreshTimer) {
      clearTimeout(this.tokenRefreshTimer);
      this.tokenRefreshTimer = null;
    }
  }
  
  /**
   * 保存认证状态
   */
  async saveAuthState() {
    try {
      this.storage.setItem(this.config.storageKeys.authMode, this.authMode);
      
      if (this.currentUser) {
        this.storage.setItem(this.config.storageKeys.user, JSON.stringify(this.currentUser.toJSON()));
      }
      
      if (this.authToken) {
        this.storage.setItem(this.config.storageKeys.token, this.authToken);
      }
      
      if (this.refreshToken) {
        this.storage.setItem(this.config.storageKeys.refreshToken, this.refreshToken);
      }
    } catch (error) {
      console.error('Failed to save auth state:', error);
    }
  }
  
  /**
   * 清除认证状态
   */
  async clearAuthState() {
    this.clearTokenRefreshTimer();
    
    this.storage.removeItem(this.config.storageKeys.user);
    this.storage.removeItem(this.config.storageKeys.token);
    this.storage.removeItem(this.config.storageKeys.refreshToken);
    this.storage.removeItem(this.config.storageKeys.authMode);
    
    this.currentUser = null;
    this.authToken = null;
    this.refreshToken = null;
    this.isAuthenticated = false;
  }
  
  /**
   * 备份匿名数据
   */
  async backupAnonymousData() {
    if (!window.TodoTaskManager) return;
    
    try {
      const taskManager = window.TodoTaskManager.TaskManager;
      if (!taskManager) return;
      
      const tasks = taskManager.getAllTasks();
      const appState = taskManager.getAppState();
      
      const anonymousBackup = {
        tasks,
        appState,
        timestamp: Date.now(),
        userId: this.currentUser?.id || 'anonymous'
      };
      
      this.storage.setItem(this.config.storageKeys.anonymousData, JSON.stringify(anonymousBackup));
      console.log('Anonymous data backed up successfully');
    } catch (error) {
      console.error('Failed to backup anonymous data:', error);
    }
  }
  
  /**
   * 获取匿名数据备份
   */
  getAnonymousDataBackup() {
    try {
      const backup = this.storage.getItem(this.config.storageKeys.anonymousData);
      return backup ? JSON.parse(backup) : null;
    } catch (error) {
      console.error('Failed to get anonymous data backup:', error);
      return null;
    }
  }
  
  /**
   * 清除匿名数据备份
   */
  clearAnonymousDataBackup() {
    this.storage.removeItem(this.config.storageKeys.anonymousData);
  }
  
  /**
   * 生成匿名用户ID
   */
  generateAnonymousId() {
    return 'anon_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }
  
  /**
   * 获取当前用户
   */
  getCurrentUser() {
    return this.currentUser;
  }
  
  /**
   * 获取认证令牌
   */
  getAuthToken() {
    return this.authToken;
  }
  
  /**
   * 检查是否已认证
   */
  isUserAuthenticated() {
    return this.isAuthenticated && this.currentUser && !this.currentUser.isAnonymous;
  }
  
  /**
   * 检查是否为匿名模式
   */
  isAnonymousMode() {
    return this.authMode === 'anonymous' || !this.isAuthenticated;
  }
  
  /**
   * 获取认证模式
   */
  getAuthMode() {
    return this.authMode;
  }
  
  /**
   * 添加事件监听器
   */
  addEventListener(event, callback) {
    if (this.eventListeners[event]) {
      this.eventListeners[event].push(callback);
    }
  }
  
  /**
   * 移除事件监听器
   */
  removeEventListener(event, callback) {
    if (this.eventListeners[event]) {
      const index = this.eventListeners[event].indexOf(callback);
      if (index > -1) {
        this.eventListeners[event].splice(index, 1);
      }
    }
  }
  
  /**
   * 触发事件
   */
  emitEvent(event, data) {
    if (this.eventListeners[event]) {
      this.eventListeners[event].forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error(`Error in ${event} event listener:`, error);
        }
      });
    }
  }
  
  /**
   * 销毁认证管理器
   */
  destroy() {
    this.clearTokenRefreshTimer();
    this.eventListeners = {
      authStateChanged: [],
      userSignedIn: [],
      userSignedOut: [],
      authError: [],
      tokenRefreshed: []
    };
  }
}

// 创建全局实例
const authManager = new AuthManager();

// 导出到全局命名空间
window.TodoAuth = {
  AuthManager,
  User,
  SimpleJWT,
  authManager
};

console.log('AuthManager module loaded successfully');
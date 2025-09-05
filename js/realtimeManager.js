/**
 * 实时同步管理器模块
 * 基于Supabase Realtime实现多用户实时协作功能
 * 提供任务变更的实时广播、接收和冲突处理
 */

/**
 * 实时事件类型常量
 */
const REALTIME_EVENTS = {
  TASK_CREATED: 'task_created',
  TASK_UPDATED: 'task_updated', 
  TASK_DELETED: 'task_deleted',
  TASK_COMPLETED: 'task_completed',
  USER_PRESENCE: 'user_presence',
  COLLABORATION_STARTED: 'collaboration_started',
  COLLABORATION_ENDED: 'collaboration_ended'
};

/**
 * 连接状态常量
 */
const CONNECTION_STATUS = {
  DISCONNECTED: 'disconnected',
  CONNECTING: 'connecting',
  CONNECTED: 'connected',
  ERROR: 'error',
  CLOSED: 'closed'
};

/**
 * 实时同步管理器类
 */
class RealtimeManager {
  constructor() {
    // 依赖检查
    this.validateDependencies();
    
    // 初始化属性
    this.supabase = null;
    this.channel = null;
    this.isInitialized = false;
    this.connectionStatus = CONNECTION_STATUS.DISCONNECTED;
    this.connectionRetryCount = 0;
    this.maxRetryAttempts = 5;
    this.retryDelay = 1000; // 初始重连延迟（毫秒）
    this.maxRetryDelay = 30000; // 最大重连延迟（毫秒）
    
    // 实时功能配置
    this.currentTaskListId = null;
    this.currentUserId = null;
    this.presenceHeartbeatInterval = 30000; // 30秒
    this.presenceTimer = null;
    
    // 事件监听器
    this.eventListeners = {
      connectionStatusChanged: [],
      taskCreated: [],
      taskUpdated: [],
      taskDeleted: [],
      userPresenceChanged: [],
      collaborationActivity: [],
      syncConflict: [],
      error: []
    };
    
    // 冲突处理队列
    this.conflictQueue = [];
    this.conflictProcessingActive = false;
    
    // 性能和去重
    this.recentLocalEvents = new Map(); // 防止回环
    this.eventDebounceDelay = 300;
    this.eventDebounceTimers = new Map();
    
    console.log('RealtimeManager initialized');
  }
  
  /**
   * 验证必要依赖
   */
  validateDependencies() {
    const requiredDeps = [
      'SupabaseClient',
      'TodoAuth', 
      'TodoTaskManager',
      'TodoCollaboration'
    ];
    
    for (const dep of requiredDeps) {
      if (!window[dep]) {
        throw new Error(`RealtimeManager requires ${dep} to be loaded first`);
      }
    }
  }
  
  /**
   * 初始化实时同步功能
   */
  async initialize() {
    try {
      // 获取Supabase客户端
      if (!window.SupabaseClient.supabaseClientManager.isAvailable()) {
        throw new Error('Supabase client not available');
      }
      
      this.supabase = window.SupabaseClient.supabaseClientManager.getClient();
      
      // 监听认证状态变化
      this.setupAuthListener();
      
      // 检查当前用户状态
      const { data: { user } } = await this.supabase.auth.getUser();
      if (user) {
        await this.handleUserAuthenticated(user);
      }
      
      this.isInitialized = true;
      console.log('RealtimeManager initialized successfully');
      
    } catch (error) {
      console.error('Failed to initialize RealtimeManager:', error);
      this.emitEvent('error', { type: 'initialization', error });
      throw error;
    }
  }
  
  /**
   * 设置认证状态监听器
   */
  setupAuthListener() {
    this.supabase.auth.onAuthStateChange(async (event, session) => {
      try {
        if (event === 'SIGNED_IN' && session?.user) {
          await this.handleUserAuthenticated(session.user);
        } else if (event === 'SIGNED_OUT') {
          await this.handleUserSignedOut();
        }
      } catch (error) {
        console.error('Error handling auth state change:', error);
        this.emitEvent('error', { type: 'auth_state_change', error });
      }
    });
  }
  
  /**
   * 处理用户认证成功
   */
  async handleUserAuthenticated(user) {
    this.currentUserId = user.id;
    
    // 获取当前任务列表ID（从协作管理器或任务管理器）
    const taskListId = await this.getCurrentTaskListId();
    if (taskListId) {
      await this.joinTaskListChannel(taskListId);
    }
    
    console.log('User authenticated, realtime sync ready:', user.id);
  }
  
  /**
   * 处理用户登出
   */
  async handleUserSignedOut() {
    this.currentUserId = null;
    await this.leaveCurrentChannel();
    console.log('User signed out, realtime sync stopped');
  }
  
  /**
   * 获取当前任务列表ID
   */
  async getCurrentTaskListId() {
    try {
      // 首先尝试从协作管理器获取
      if (window.TodoCollaboration?.collaborationManager?.getCurrentTaskListId) {
        const taskListId = await window.TodoCollaboration.collaborationManager.getCurrentTaskListId();
        if (taskListId) return taskListId;
      }
      
      // 如果没有协作任务列表，使用用户默认任务列表
      return this.currentUserId ? `user_${this.currentUserId}` : null;
      
    } catch (error) {
      console.error('Error getting current task list ID:', error);
      return null;
    }
  }
  
  /**
   * 加入任务列表频道
   */
  async joinTaskListChannel(taskListId) {
    try {
      // 离开当前频道
      await this.leaveCurrentChannel();
      
      this.currentTaskListId = taskListId;
      this.connectionStatus = CONNECTION_STATUS.CONNECTING;
      this.emitEvent('connectionStatusChanged', { status: this.connectionStatus });
      
      // 创建频道
      this.channel = this.supabase.channel(`tasklist_${taskListId}`, {
        config: {
          presence: { key: this.currentUserId }
        }
      });
      
      // 监听数据库变更
      this.setupDatabaseListeners();
      
      // 监听用户在线状态
      this.setupPresenceListeners();
      
      // 订阅频道
      const channelSubscription = await this.channel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          this.connectionStatus = CONNECTION_STATUS.CONNECTED;
          this.connectionRetryCount = 0;
          
          // 发送在线状态
          await this.updatePresence();
          
          console.log(`Joined realtime channel: tasklist_${taskListId}`);
          this.emitEvent('connectionStatusChanged', { status: this.connectionStatus, taskListId });
          
        } else if (status === 'CHANNEL_ERROR') {
          this.connectionStatus = CONNECTION_STATUS.ERROR;
          console.error('Channel subscription error');
          this.emitEvent('connectionStatusChanged', { status: this.connectionStatus });
          
          // 尝试重连
          this.scheduleReconnect();
        }
      });
      
      return true;
      
    } catch (error) {
      console.error('Failed to join task list channel:', error);
      this.connectionStatus = CONNECTION_STATUS.ERROR;
      this.emitEvent('connectionStatusChanged', { status: this.connectionStatus });
      this.emitEvent('error', { type: 'channel_join', error });
      return false;
    }
  }
  
  /**
   * 设置数据库变更监听器
   */
  setupDatabaseListeners() {
    if (!this.channel) return;
    
    // 监听任务表变更
    this.channel
      .on('postgres_changes', 
        { 
          event: 'INSERT', 
          schema: 'public', 
          table: 'tasks',
          filter: `task_list_id=eq.${this.currentTaskListId}`
        }, 
        (payload) => this.handleTaskCreated(payload)
      )
      .on('postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'tasks',
          filter: `task_list_id=eq.${this.currentTaskListId}`
        },
        (payload) => this.handleTaskUpdated(payload)
      )
      .on('postgres_changes',
        {
          event: 'DELETE',
          schema: 'public', 
          table: 'tasks',
          filter: `task_list_id=eq.${this.currentTaskListId}`
        },
        (payload) => this.handleTaskDeleted(payload)
      );
  }
  
  /**
   * 设置在线状态监听器
   */
  setupPresenceListeners() {
    if (!this.channel) return;
    
    this.channel
      .on('presence', { event: 'sync' }, () => {
        const presenceState = this.channel.presenceState();
        this.handlePresenceSync(presenceState);
      })
      .on('presence', { event: 'join' }, ({ key, newPresences }) => {
        this.handlePresenceJoin(key, newPresences);
      })
      .on('presence', { event: 'leave' }, ({ key, leftPresences }) => {
        this.handlePresenceLeave(key, leftPresences);
      });
  }
  
  /**
   * 处理任务创建事件
   */
  handleTaskCreated(payload) {
    const taskData = payload.new;
    
    // 防止处理自己刚刚创建的任务（防回环）
    if (this.isRecentLocalEvent('task_created', taskData.id)) {
      return;
    }
    
    this.debounceEvent(`task_created_${taskData.id}`, () => {
      console.log('Remote task created:', taskData);
      this.emitEvent('taskCreated', { task: taskData, isRemote: true });
    });
  }
  
  /**
   * 处理任务更新事件
   */
  handleTaskUpdated(payload) {
    const taskData = payload.new;
    const oldData = payload.old;
    
    // 防止处理自己刚刚更新的任务
    if (this.isRecentLocalEvent('task_updated', taskData.id)) {
      return;
    }
    
    this.debounceEvent(`task_updated_${taskData.id}`, () => {
      console.log('Remote task updated:', taskData);
      
      // 检测冲突
      if (this.detectConflict(oldData, taskData)) {
        this.handleConflict(oldData, taskData);
      } else {
        this.emitEvent('taskUpdated', { 
          task: taskData, 
          oldTask: oldData, 
          isRemote: true 
        });
      }
    });
  }
  
  /**
   * 处理任务删除事件
   */
  handleTaskDeleted(payload) {
    const taskData = payload.old;
    
    // 防止处理自己刚刚删除的任务
    if (this.isRecentLocalEvent('task_deleted', taskData.id)) {
      return;
    }
    
    this.debounceEvent(`task_deleted_${taskData.id}`, () => {
      console.log('Remote task deleted:', taskData);
      this.emitEvent('taskDeleted', { task: taskData, isRemote: true });
    });
  }
  
  /**
   * 处理在线状态同步
   */
  handlePresenceSync(presenceState) {
    const onlineUsers = Object.keys(presenceState).map(userId => ({
      userId,
      presence: presenceState[userId][0]
    }));
    
    console.log('Presence sync:', onlineUsers.length, 'users online');
    this.emitEvent('userPresenceChanged', { onlineUsers, type: 'sync' });
  }
  
  /**
   * 处理用户上线
   */
  handlePresenceJoin(userId, presences) {
    console.log('User joined:', userId);
    this.emitEvent('userPresenceChanged', { 
      userId, 
      presences, 
      type: 'join' 
    });
  }
  
  /**
   * 处理用户下线
   */
  handlePresenceLeave(userId, presences) {
    console.log('User left:', userId);
    this.emitEvent('userPresenceChanged', { 
      userId, 
      presences, 
      type: 'leave' 
    });
  }
  
  /**
   * 更新在线状态
   */
  async updatePresence() {
    if (!this.channel || !this.currentUserId) return;
    
    try {
      const userInfo = await this.getCurrentUserInfo();
      
      await this.channel.track({
        user_id: this.currentUserId,
        username: userInfo.username || userInfo.email || 'Anonymous',
        last_seen: Date.now(),
        status: 'online',
        editing_task: null // 将在任务编辑时更新
      });
      
    } catch (error) {
      console.error('Failed to update presence:', error);
    }
  }
  
  /**
   * 获取当前用户信息
   */
  async getCurrentUserInfo() {
    try {
      const { data: { user } } = await this.supabase.auth.getUser();
      return user || {};
    } catch (error) {
      console.error('Failed to get user info:', error);
      return {};
    }
  }
  
  /**
   * 广播任务变更
   */
  async broadcastTaskChange(eventType, taskData) {
    if (!this.channel || !this.isConnected()) return;
    
    try {
      // 记录为本地事件，防止回环
      this.recordLocalEvent(eventType, taskData.id);
      
      // 广播自定义事件
      await this.channel.send({
        type: 'broadcast',
        event: eventType,
        payload: {
          task: taskData,
          user_id: this.currentUserId,
          timestamp: Date.now()
        }
      });
      
      console.log(`Broadcasted ${eventType}:`, taskData.id);
      
    } catch (error) {
      console.error(`Failed to broadcast ${eventType}:`, error);
      this.emitEvent('error', { type: 'broadcast', eventType, error });
    }
  }
  
  /**
   * 记录本地事件（防回环）
   */
  recordLocalEvent(eventType, taskId) {
    const key = `${eventType}_${taskId}`;
    this.recentLocalEvents.set(key, Date.now());
    
    // 5秒后清除记录
    setTimeout(() => {
      this.recentLocalEvents.delete(key);
    }, 5000);
  }
  
  /**
   * 检查是否是近期本地事件
   */
  isRecentLocalEvent(eventType, taskId) {
    const key = `${eventType}_${taskId}`;
    const recordedTime = this.recentLocalEvents.get(key);
    
    if (recordedTime) {
      const timeDiff = Date.now() - recordedTime;
      return timeDiff < 5000; // 5秒内认为是本地事件
    }
    
    return false;
  }
  
  /**
   * 事件防抖处理
   */
  debounceEvent(key, callback) {
    // 清除之前的定时器
    if (this.eventDebounceTimers.has(key)) {
      clearTimeout(this.eventDebounceTimers.get(key));
    }
    
    // 设置新的定时器
    const timer = setTimeout(() => {
      callback();
      this.eventDebounceTimers.delete(key);
    }, this.eventDebounceDelay);
    
    this.eventDebounceTimers.set(key, timer);
  }
  
  /**
   * 检测冲突
   */
  detectConflict(oldTask, newTask) {
    // 简单冲突检测：检查是否同时修改了同一字段
    // 实际实现中可能需要更复杂的逻辑
    const criticalFields = ['text', 'completed', 'priority'];
    
    for (const field of criticalFields) {
      if (oldTask[field] !== newTask[field]) {
        // 这里可以添加更复杂的冲突检测逻辑
        // 比如检查时间戳、版本号等
        console.log(`Potential conflict detected in field: ${field}`);
        return false; // 暂时返回false，后续可以实现更复杂的冲突检测
      }
    }
    
    return false;
  }
  
  /**
   * 处理冲突
   */
  handleConflict(oldTask, newTask) {
    this.conflictQueue.push({ oldTask, newTask, timestamp: Date.now() });
    
    if (!this.conflictProcessingActive) {
      this.processConflictQueue();
    }
  }
  
  /**
   * 处理冲突队列
   */
  async processConflictQueue() {
    this.conflictProcessingActive = true;
    
    while (this.conflictQueue.length > 0) {
      const conflict = this.conflictQueue.shift();
      
      try {
        // 触发冲突解决事件，让UI层处理
        this.emitEvent('syncConflict', {
          type: 'task_conflict',
          conflict,
          resolve: (resolution) => this.resolveConflict(conflict, resolution)
        });
        
        // 等待一段时间再处理下一个冲突
        await new Promise(resolve => setTimeout(resolve, 1000));
        
      } catch (error) {
        console.error('Error processing conflict:', error);
      }
    }
    
    this.conflictProcessingActive = false;
  }
  
  /**
   * 解决冲突
   */
  async resolveConflict(conflict, resolution) {
    try {
      // 根据解决方案更新任务
      // resolution 可能是 'local', 'remote', 'merge', 'manual'
      
      switch (resolution.type) {
        case 'accept_remote':
          this.emitEvent('taskUpdated', { 
            task: conflict.newTask, 
            isConflictResolution: true 
          });
          break;
          
        case 'keep_local':
          // 不做任何操作，保持本地版本
          break;
          
        case 'merge':
          const mergedTask = this.mergeConflictedTasks(conflict.oldTask, conflict.newTask, resolution.mergeStrategy);
          this.emitEvent('taskUpdated', { 
            task: mergedTask, 
            isConflictResolution: true 
          });
          break;
      }
      
      console.log('Conflict resolved:', resolution.type);
      
    } catch (error) {
      console.error('Failed to resolve conflict:', error);
      this.emitEvent('error', { type: 'conflict_resolution', error });
    }
  }
  
  /**
   * 合并冲突任务
   */
  mergeConflictedTasks(oldTask, newTask, strategy) {
    // 实现任务合并逻辑
    // 这里可以根据不同的合并策略来实现
    const merged = { ...oldTask };
    
    switch (strategy) {
      case 'prefer_newer':
        return { ...newTask };
      case 'prefer_older': 
        return { ...oldTask };
      case 'field_by_field':
        // 可以实现字段级别的合并
        return { ...oldTask, ...newTask };
      default:
        return newTask;
    }
  }
  
  /**
   * 离开当前频道
   */
  async leaveCurrentChannel() {
    if (this.channel) {
      try {
        await this.channel.unsubscribe();
        this.channel = null;
        this.currentTaskListId = null;
        this.connectionStatus = CONNECTION_STATUS.DISCONNECTED;
        
        console.log('Left realtime channel');
        this.emitEvent('connectionStatusChanged', { status: this.connectionStatus });
        
      } catch (error) {
        console.error('Error leaving channel:', error);
      }
    }
    
    // 清理在线状态定时器
    if (this.presenceTimer) {
      clearInterval(this.presenceTimer);
      this.presenceTimer = null;
    }
  }
  
  /**
   * 调度重连
   */
  scheduleReconnect() {
    if (this.connectionRetryCount >= this.maxRetryAttempts) {
      console.error('Max reconnection attempts reached');
      this.connectionStatus = CONNECTION_STATUS.ERROR;
      this.emitEvent('connectionStatusChanged', { 
        status: this.connectionStatus,
        error: 'Max retry attempts exceeded'
      });
      return;
    }
    
    this.connectionRetryCount++;
    const delay = Math.min(this.retryDelay * Math.pow(2, this.connectionRetryCount - 1), this.maxRetryDelay);
    
    console.log(`Scheduling reconnection attempt ${this.connectionRetryCount} in ${delay}ms`);
    
    setTimeout(async () => {
      if (this.currentTaskListId) {
        try {
          await this.joinTaskListChannel(this.currentTaskListId);
        } catch (error) {
          console.error('Reconnection attempt failed:', error);
          this.scheduleReconnect();
        }
      }
    }, delay);
  }
  
  /**
   * 检查连接状态
   */
  isConnected() {
    return this.connectionStatus === CONNECTION_STATUS.CONNECTED && this.channel;
  }
  
  /**
   * 获取连接状态
   */
  getConnectionStatus() {
    return {
      status: this.connectionStatus,
      taskListId: this.currentTaskListId,
      userId: this.currentUserId,
      retryCount: this.connectionRetryCount,
      isConnected: this.isConnected()
    };
  }
  
  /**
   * 添加事件监听器
   */
  addEventListener(event, listener) {
    if (this.eventListeners[event]) {
      this.eventListeners[event].push(listener);
    } else {
      console.warn(`Unknown event type: ${event}`);
    }
  }
  
  /**
   * 移除事件监听器
   */
  removeEventListener(event, listener) {
    if (this.eventListeners[event]) {
      const index = this.eventListeners[event].indexOf(listener);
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
      this.eventListeners[event].forEach(listener => {
        try {
          listener(data);
        } catch (error) {
          console.error(`Error in realtime event listener for ${event}:`, error);
        }
      });
    }
  }
  
  /**
   * 销毁管理器
   */
  async destroy() {
    // 离开频道
    await this.leaveCurrentChannel();
    
    // 清理定时器
    this.eventDebounceTimers.forEach(timer => clearTimeout(timer));
    this.eventDebounceTimers.clear();
    
    // 清理事件监听器
    Object.keys(this.eventListeners).forEach(event => {
      this.eventListeners[event] = [];
    });
    
    // 重置状态
    this.isInitialized = false;
    this.supabase = null;
    this.currentUserId = null;
    this.currentTaskListId = null;
    
    console.log('RealtimeManager destroyed');
  }
}

// 创建全局实例
const realtimeManager = new RealtimeManager();

// 自动初始化（在DOM加载完成后）
(async () => {
  try {
    if (document.readyState === 'loading') {
      await new Promise(resolve => {
        document.addEventListener('DOMContentLoaded', resolve);
      });
    }
    
    // 短暂延迟确保其他模块加载完成
    setTimeout(async () => {
      try {
        await realtimeManager.initialize();
        console.log('RealtimeManager auto-initialized successfully');
      } catch (error) {
        console.warn('RealtimeManager auto-initialization failed:', error.message);
        // 不抛出错误，让应用继续运行
      }
    }, 1000);
    
  } catch (error) {
    console.error('Error during RealtimeManager auto-initialization:', error);
  }
})();

// 导出到全局命名空间
window.TodoRealtime = {
  RealtimeManager,
  realtimeManager,
  REALTIME_EVENTS,
  CONNECTION_STATUS
};

console.log('RealtimeManager module loaded');
/**
 * 实时协作UI管理器模块
 * 负责显示在线用户状态、协作指示器、网络状态等
 * 提供实时协作的可视化反馈
 */

/**
 * 实时UI状态常量
 */
const REALTIME_UI_STATUS = {
  OFFLINE: 'offline',
  CONNECTING: 'connecting', 
  ONLINE: 'online',
  ERROR: 'error'
};

/**
 * 实时协作UI管理器类
 */
class RealtimeUI {
  constructor() {
    // 依赖检查
    this.validateDependencies();
    
    // UI元素引用
    this.elements = {
      statusIndicator: null,
      onlineUsers: null,
      editingIndicators: null,
      conflictModal: null,
      networkStatus: null
    };
    
    // 状态跟踪
    this.currentStatus = REALTIME_UI_STATUS.OFFLINE;
    this.onlineUsers = new Map();
    this.editingTasks = new Map(); // taskId -> userId
    this.recentActivity = [];
    this.maxActivityHistory = 10;
    
    // UI配置
    this.animationDuration = 300;
    this.presenceUpdateThrottle = 1000; // 1秒
    this.lastPresenceUpdate = 0;
    
    // 初始化UI
    this.initializeUI();
    this.setupEventListeners();
    
    console.log('RealtimeUI initialized');
  }
  
  /**
   * 验证必要依赖
   */
  validateDependencies() {
    const requiredDeps = ['TodoTaskManager', 'TodoRealtime'];
    
    for (const dep of requiredDeps) {
      if (!window[dep]) {
        console.warn(`RealtimeUI: ${dep} not available, some features may not work`);
      }
    }
  }
  
  /**
   * 初始化UI结构
   */
  initializeUI() {
    this.createStatusIndicator();
    this.createOnlineUsersPanel();
    this.createNetworkStatusIndicator();
    this.createConflictResolutionModal();
    this.createEditingIndicators();
    
    // 应用初始样式
    this.applyRealtimeStyles();
  }
  
  /**
   * 创建连接状态指示器
   */
  createStatusIndicator() {
    const existingIndicator = document.getElementById('realtime-status-indicator');
    if (existingIndicator) {
      existingIndicator.remove();
    }
    
    const indicator = document.createElement('div');
    indicator.id = 'realtime-status-indicator';
    indicator.className = 'realtime-status offline';
    indicator.innerHTML = `
      <div class="status-icon">
        <span class="status-dot"></span>
      </div>
      <div class="status-text">
        <span class="status-label">离线</span>
        <span class="status-detail">实时同步未连接</span>
      </div>
    `;
    
    // 添加到头部区域
    const header = document.querySelector('.header') || document.querySelector('header') || document.body;
    header.appendChild(indicator);
    
    this.elements.statusIndicator = indicator;
  }
  
  /**
   * 创建在线用户面板
   */
  createOnlineUsersPanel() {
    const existingPanel = document.getElementById('online-users-panel');
    if (existingPanel) {
      existingPanel.remove();
    }
    
    const panel = document.createElement('div');
    panel.id = 'online-users-panel';
    panel.className = 'online-users-panel hidden';
    panel.innerHTML = `
      <div class="panel-header">
        <h3>在线协作者</h3>
        <button class="panel-close" aria-label="关闭">×</button>
      </div>
      <div class="users-list">
        <div class="no-users-message">
          暂无其他用户在线
        </div>
      </div>
      <div class="panel-footer">
        <small>实时协作活跃</small>
      </div>
    `;
    
    // 添加到主容器
    const container = document.querySelector('.container') || document.body;
    container.appendChild(panel);
    
    this.elements.onlineUsers = panel;
    
    // 绑定面板事件
    this.setupOnlineUsersEvents(panel);
  }
  
  /**
   * 创建网络状态指示器
   */
  createNetworkStatusIndicator() {
    const existingIndicator = document.getElementById('network-status');
    if (existingIndicator) {
      existingIndicator.remove();
    }
    
    const indicator = document.createElement('div');
    indicator.id = 'network-status';
    indicator.className = 'network-status hidden';
    indicator.innerHTML = `
      <div class="network-icon">⚠️</div>
      <div class="network-message">
        <span class="network-text">网络连接异常</span>
        <button class="retry-connection">重试连接</button>
      </div>
    `;
    
    // 添加到页面顶部
    document.body.insertBefore(indicator, document.body.firstChild);
    
    this.elements.networkStatus = indicator;
    
    // 绑定重试按钮
    indicator.querySelector('.retry-connection').addEventListener('click', () => {
      this.handleRetryConnection();
    });
  }
  
  /**
   * 创建冲突解决模态框
   */
  createConflictResolutionModal() {
    const existingModal = document.getElementById('conflict-resolution-modal');
    if (existingModal) {
      existingModal.remove();
    }
    
    const modal = document.createElement('div');
    modal.id = 'conflict-resolution-modal';
    modal.className = 'conflict-modal hidden';
    modal.innerHTML = `
      <div class="modal-backdrop"></div>
      <div class="modal-content">
        <div class="modal-header">
          <h3>同步冲突</h3>
          <span class="conflict-icon">⚡</span>
        </div>
        <div class="modal-body">
          <div class="conflict-description">
            检测到任务的并发修改冲突，请选择解决方案：
          </div>
          <div class="conflict-details">
            <div class="conflict-local">
              <h4>本地版本</h4>
              <div class="conflict-content local-content"></div>
            </div>
            <div class="conflict-remote">
              <h4>远程版本</h4>
              <div class="conflict-content remote-content"></div>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary keep-local">保持本地</button>
          <button class="btn btn-primary accept-remote">接受远程</button>
          <button class="btn btn-outline merge-changes">手动合并</button>
        </div>
      </div>
    `;
    
    document.body.appendChild(modal);
    this.elements.conflictModal = modal;
    
    // 绑定冲突解决事件
    this.setupConflictResolutionEvents(modal);
  }
  
  /**
   * 创建编辑指示器
   */
  createEditingIndicators() {
    // 编辑指示器会动态添加到任务项上
    this.elements.editingIndicators = new Map();
  }
  
  /**
   * 应用实时协作样式
   */
  applyRealtimeStyles() {
    const styleId = 'realtime-ui-styles';
    
    if (document.getElementById(styleId)) {
      return; // 样式已存在
    }
    
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
      /* 实时状态指示器 */
      .realtime-status {
        position: fixed;
        top: 10px;
        right: 10px;
        display: flex;
        align-items: center;
        background: white;
        border-radius: 8px;
        box-shadow: 0 2px 8px rgba(0,0,0,0.1);
        padding: 8px 12px;
        font-size: 12px;
        z-index: 1000;
        transition: all 0.3s ease;
      }
      
      .realtime-status.offline .status-dot {
        background: #6c757d;
      }
      
      .realtime-status.connecting .status-dot {
        background: #ffc107;
        animation: pulse 2s infinite;
      }
      
      .realtime-status.online .status-dot {
        background: #28a745;
      }
      
      .realtime-status.error .status-dot {
        background: #dc3545;
      }
      
      .status-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        margin-right: 8px;
        transition: background 0.3s ease;
      }
      
      @keyframes pulse {
        0% { opacity: 1; }
        50% { opacity: 0.5; }
        100% { opacity: 1; }
      }
      
      .status-text {
        display: flex;
        flex-direction: column;
        line-height: 1.2;
      }
      
      .status-label {
        font-weight: 500;
        color: #333;
      }
      
      .status-detail {
        color: #666;
        font-size: 10px;
      }
      
      /* 在线用户面板 */
      .online-users-panel {
        position: fixed;
        top: 60px;
        right: 10px;
        width: 280px;
        background: white;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        z-index: 999;
        transition: all 0.3s ease;
      }
      
      .online-users-panel.hidden {
        opacity: 0;
        pointer-events: none;
        transform: translateY(-10px);
      }
      
      .panel-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 12px 16px;
        border-bottom: 1px solid #e0e0e0;
      }
      
      .panel-header h3 {
        margin: 0;
        font-size: 14px;
        font-weight: 600;
        color: #333;
      }
      
      .panel-close {
        background: none;
        border: none;
        font-size: 16px;
        cursor: pointer;
        padding: 4px;
        color: #666;
      }
      
      .users-list {
        max-height: 200px;
        overflow-y: auto;
        padding: 8px 0;
      }
      
      .user-item {
        display: flex;
        align-items: center;
        padding: 8px 16px;
        transition: background 0.2s ease;
      }
      
      .user-item:hover {
        background: #f8f9fa;
      }
      
      .user-avatar {
        width: 24px;
        height: 24px;
        border-radius: 50%;
        background: #007bff;
        display: flex;
        align-items: center;
        justify-content: center;
        color: white;
        font-size: 10px;
        font-weight: 600;
        margin-right: 8px;
      }
      
      .user-info {
        flex: 1;
        display: flex;
        flex-direction: column;
      }
      
      .user-name {
        font-size: 12px;
        font-weight: 500;
        color: #333;
      }
      
      .user-activity {
        font-size: 10px;
        color: #666;
      }
      
      .user-status {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: #28a745;
      }
      
      .no-users-message {
        padding: 20px 16px;
        text-align: center;
        color: #666;
        font-size: 12px;
      }
      
      .panel-footer {
        padding: 8px 16px;
        border-top: 1px solid #e0e0e0;
        text-align: center;
      }
      
      .panel-footer small {
        color: #666;
      }
      
      /* 网络状态指示器 */
      .network-status {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        background: #ffc107;
        color: #333;
        padding: 8px;
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1001;
        transform: translateY(-100%);
        transition: transform 0.3s ease;
      }
      
      .network-status:not(.hidden) {
        transform: translateY(0);
      }
      
      .network-icon {
        margin-right: 8px;
      }
      
      .network-message {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      
      .retry-connection {
        background: #333;
        color: white;
        border: none;
        padding: 4px 8px;
        border-radius: 4px;
        font-size: 11px;
        cursor: pointer;
      }
      
      /* 冲突解决模态框 */
      .conflict-modal {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: 2000;
        display: flex;
        align-items: center;
        justify-content: center;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.3s ease;
      }
      
      .conflict-modal:not(.hidden) {
        opacity: 1;
        pointer-events: auto;
      }
      
      .modal-backdrop {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0,0,0,0.5);
      }
      
      .modal-content {
        background: white;
        border-radius: 8px;
        box-shadow: 0 8px 24px rgba(0,0,0,0.2);
        max-width: 500px;
        width: 90%;
        max-height: 80vh;
        overflow-y: auto;
        position: relative;
        z-index: 1;
      }
      
      .modal-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 16px 20px;
        border-bottom: 1px solid #e0e0e0;
      }
      
      .modal-header h3 {
        margin: 0;
        font-size: 16px;
        color: #333;
      }
      
      .conflict-icon {
        font-size: 18px;
        color: #ffc107;
      }
      
      .modal-body {
        padding: 20px;
      }
      
      .conflict-description {
        margin-bottom: 16px;
        color: #666;
        font-size: 14px;
      }
      
      .conflict-details {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 16px;
        margin-bottom: 20px;
      }
      
      .conflict-details h4 {
        margin: 0 0 8px 0;
        font-size: 12px;
        font-weight: 600;
        color: #333;
        text-transform: uppercase;
      }
      
      .conflict-content {
        padding: 12px;
        background: #f8f9fa;
        border-radius: 4px;
        font-size: 13px;
        border-left: 3px solid #ddd;
      }
      
      .conflict-local .conflict-content {
        border-left-color: #007bff;
      }
      
      .conflict-remote .conflict-content {
        border-left-color: #28a745;
      }
      
      .modal-footer {
        padding: 16px 20px;
        border-top: 1px solid #e0e0e0;
        display: flex;
        gap: 8px;
        justify-content: flex-end;
      }
      
      .modal-footer .btn {
        padding: 8px 16px;
        border-radius: 4px;
        border: 1px solid #ddd;
        background: white;
        cursor: pointer;
        font-size: 12px;
        transition: all 0.2s ease;
      }
      
      .modal-footer .btn:hover {
        background: #f8f9fa;
      }
      
      .modal-footer .btn-primary {
        background: #007bff;
        border-color: #007bff;
        color: white;
      }
      
      .modal-footer .btn-primary:hover {
        background: #0056b3;
      }
      
      .modal-footer .btn-secondary {
        background: #6c757d;
        border-color: #6c757d;
        color: white;
      }
      
      .modal-footer .btn-secondary:hover {
        background: #545b62;
      }
      
      /* 编辑指示器 */
      .task-editing-indicator {
        position: absolute;
        right: -8px;
        top: 50%;
        transform: translateY(-50%);
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: #007bff;
        animation: editing-pulse 2s infinite;
        z-index: 10;
      }
      
      @keyframes editing-pulse {
        0%, 100% { 
          opacity: 1;
          transform: translateY(-50%) scale(1);
        }
        50% { 
          opacity: 0.6;
          transform: translateY(-50%) scale(1.2);
        }
      }
      
      /* 任务项实时更新动画 */
      .task-item.realtime-updated {
        animation: task-updated 0.6s ease;
      }
      
      @keyframes task-updated {
        0% {
          background: #e3f2fd;
          transform: scale(1);
        }
        50% {
          background: #bbdefb;
          transform: scale(1.02);
        }
        100% {
          background: transparent;
          transform: scale(1);
        }
      }
      
      /* 响应式设计 */
      @media (max-width: 768px) {
        .realtime-status {
          right: 5px;
          top: 5px;
          font-size: 11px;
        }
        
        .online-users-panel {
          right: 5px;
          top: 50px;
          width: 260px;
        }
        
        .conflict-details {
          grid-template-columns: 1fr;
        }
        
        .modal-footer {
          flex-direction: column;
        }
        
        .modal-footer .btn {
          width: 100%;
        }
      }
    `;
    
    document.head.appendChild(style);
  }
  
  /**
   * 设置事件监听器
   */
  setupEventListeners() {
    // 监听TaskManager的实时事件
    if (window.TodoTaskManager) {
      const taskManager = window.TodoTaskManager;
      
      // 监听实时连接状态变化
      taskManager.addEventListener('realtimeConnected', (data) => {
        this.handleConnectionStatusChange('connected', data);
      });
      
      taskManager.addEventListener('realtimeDisconnected', (data) => {
        this.handleConnectionStatusChange('disconnected', data);
      });
      
      // 监听实时任务更新
      taskManager.addEventListener('realtimeTaskReceived', (data) => {
        this.handleRealtimeTaskUpdate(data);
      });
      
      // 监听冲突事件
      taskManager.addEventListener('conflictDetected', (data) => {
        if (data.type === 'realtime_conflict') {
          this.showConflictResolution(data);
        }
      });
    }
    
    // 监听RealtimeManager事件
    if (window.TodoRealtime) {
      const realtimeManager = window.TodoRealtime.realtimeManager;
      
      // 监听用户在线状态变化
      realtimeManager.addEventListener('userPresenceChanged', (data) => {
        this.handlePresenceChange(data);
      });
      
      // 监听连接错误
      realtimeManager.addEventListener('error', (data) => {
        this.handleRealtimeError(data);
      });
    }
    
    // 监听状态指示器点击
    if (this.elements.statusIndicator) {
      this.elements.statusIndicator.addEventListener('click', () => {
        this.toggleOnlineUsersPanel();
      });
    }
  }
  
  /**
   * 设置在线用户面板事件
   */
  setupOnlineUsersEvents(panel) {
    const closeButton = panel.querySelector('.panel-close');
    
    closeButton.addEventListener('click', () => {
      this.hideOnlineUsersPanel();
    });
    
    // 点击外部关闭
    document.addEventListener('click', (event) => {
      if (!panel.contains(event.target) && 
          !this.elements.statusIndicator.contains(event.target)) {
        this.hideOnlineUsersPanel();
      }
    });
  }
  
  /**
   * 设置冲突解决事件
   */
  setupConflictResolutionEvents(modal) {
    const keepLocalBtn = modal.querySelector('.keep-local');
    const acceptRemoteBtn = modal.querySelector('.accept-remote');
    const mergeBtn = modal.querySelector('.merge-changes');
    const backdrop = modal.querySelector('.modal-backdrop');
    
    let currentResolveCallback = null;
    
    // 保持本地版本
    keepLocalBtn.addEventListener('click', () => {
      if (currentResolveCallback) {
        currentResolveCallback({ type: 'keep_local' });
        this.hideConflictModal();
      }
    });
    
    // 接受远程版本
    acceptRemoteBtn.addEventListener('click', () => {
      if (currentResolveCallback) {
        currentResolveCallback({ type: 'accept_remote' });
        this.hideConflictModal();
      }
    });
    
    // 手动合并（暂时使用远程版本）
    mergeBtn.addEventListener('click', () => {
      if (currentResolveCallback) {
        currentResolveCallback({ 
          type: 'merge', 
          mergeStrategy: 'prefer_newer' 
        });
        this.hideConflictModal();
      }
    });
    
    // 点击背景关闭
    backdrop.addEventListener('click', () => {
      this.hideConflictModal();
    });
    
    // 存储解决回调
    modal._resolveCallback = (callback) => {
      currentResolveCallback = callback;
    };
  }
  
  /**
   * 处理连接状态变化
   */
  handleConnectionStatusChange(status, data) {
    let uiStatus, label, detail;
    
    switch (status) {
      case 'connected':
        uiStatus = REALTIME_UI_STATUS.ONLINE;
        label = '在线';
        detail = '实时同步已连接';
        this.hideNetworkError();
        break;
      case 'connecting':
        uiStatus = REALTIME_UI_STATUS.CONNECTING;
        label = '连接中';
        detail = '正在连接实时同步...';
        break;
      case 'disconnected':
      case 'error':
        uiStatus = REALTIME_UI_STATUS.ERROR;
        label = '离线';
        detail = data?.error || '实时同步连接中断';
        this.showNetworkError();
        break;
      default:
        uiStatus = REALTIME_UI_STATUS.OFFLINE;
        label = '离线';
        detail = '实时同步未连接';
    }
    
    this.updateStatusIndicator(uiStatus, label, detail);
    this.currentStatus = uiStatus;
  }
  
  /**
   * 更新状态指示器
   */
  updateStatusIndicator(status, label, detail) {
    if (!this.elements.statusIndicator) return;
    
    const indicator = this.elements.statusIndicator;
    const statusLabel = indicator.querySelector('.status-label');
    const statusDetail = indicator.querySelector('.status-detail');
    
    // 更新样式类
    indicator.className = `realtime-status ${status}`;
    
    // 更新文本
    if (statusLabel) statusLabel.textContent = label;
    if (statusDetail) statusDetail.textContent = detail;
    
    // 添加状态变化动画
    indicator.style.transform = 'scale(1.05)';
    setTimeout(() => {
      indicator.style.transform = 'scale(1)';
    }, 200);
  }
  
  /**
   * 处理用户在线状态变化
   */
  handlePresenceChange(data) {
    const now = Date.now();
    if (now - this.lastPresenceUpdate < this.presenceUpdateThrottle) {
      return; // 节流处理
    }
    this.lastPresenceUpdate = now;
    
    switch (data.type) {
      case 'sync':
        this.updateOnlineUsers(data.onlineUsers);
        break;
      case 'join':
        this.addOnlineUser(data.userId, data.presences);
        break;
      case 'leave':
        this.removeOnlineUser(data.userId);
        break;
    }
  }
  
  /**
   * 更新在线用户列表
   */
  updateOnlineUsers(users) {
    this.onlineUsers.clear();
    
    users.forEach(user => {
      this.onlineUsers.set(user.userId, user.presence);
    });
    
    this.renderOnlineUsers();
  }
  
  /**
   * 添加在线用户
   */
  addOnlineUser(userId, presences) {
    if (presences.length > 0) {
      this.onlineUsers.set(userId, presences[0]);
      this.renderOnlineUsers();
      
      // 添加活动记录
      this.addActivity(`${this.getUserDisplayName(presences[0])} 加入协作`);
    }
  }
  
  /**
   * 移除在线用户
   */
  removeOnlineUser(userId) {
    const userPresence = this.onlineUsers.get(userId);
    if (userPresence) {
      this.onlineUsers.delete(userId);
      this.renderOnlineUsers();
      
      // 添加活动记录
      this.addActivity(`${this.getUserDisplayName(userPresence)} 离开协作`);
    }
  }
  
  /**
   * 渲染在线用户列表
   */
  renderOnlineUsers() {
    if (!this.elements.onlineUsers) return;
    
    const usersList = this.elements.onlineUsers.querySelector('.users-list');
    const noUsersMessage = usersList.querySelector('.no-users-message');
    
    // 清除现有内容（除了无用户消息）
    const userItems = usersList.querySelectorAll('.user-item');
    userItems.forEach(item => item.remove());
    
    if (this.onlineUsers.size === 0) {
      if (noUsersMessage) {
        noUsersMessage.style.display = 'block';
      }
      return;
    }
    
    // 隐藏无用户消息
    if (noUsersMessage) {
      noUsersMessage.style.display = 'none';
    }
    
    // 渲染用户项
    this.onlineUsers.forEach((presence, userId) => {
      const userItem = this.createUserItem(userId, presence);
      usersList.appendChild(userItem);
    });
    
    // 更新面板页脚
    this.updatePanelFooter();
  }
  
  /**
   * 创建用户项元素
   */
  createUserItem(userId, presence) {
    const userItem = document.createElement('div');
    userItem.className = 'user-item';
    userItem.dataset.userId = userId;
    
    const displayName = this.getUserDisplayName(presence);
    const activity = this.getUserActivity(userId, presence);
    const avatarText = this.getAvatarText(displayName);
    const avatarColor = this.getAvatarColor(userId);
    
    userItem.innerHTML = `
      <div class="user-avatar" style="background-color: ${avatarColor}">
        ${avatarText}
      </div>
      <div class="user-info">
        <div class="user-name">${displayName}</div>
        <div class="user-activity">${activity}</div>
      </div>
      <div class="user-status"></div>
    `;
    
    return userItem;
  }
  
  /**
   * 获取用户显示名称
   */
  getUserDisplayName(presence) {
    return presence.username || presence.user_id?.substring(0, 8) || '匿名用户';
  }
  
  /**
   * 获取用户活动状态
   */
  getUserActivity(userId, presence) {
    if (presence.editing_task) {
      return `正在编辑任务...`;
    }
    
    const lastSeen = presence.last_seen;
    if (lastSeen) {
      const timeDiff = Date.now() - lastSeen;
      if (timeDiff < 30000) { // 30秒内
        return '活跃';
      } else if (timeDiff < 300000) { // 5分钟内
        return '刚刚在线';
      }
    }
    
    return '在线';
  }
  
  /**
   * 获取头像文本
   */
  getAvatarText(displayName) {
    return displayName.substring(0, 2).toUpperCase();
  }
  
  /**
   * 获取头像颜色
   */
  getAvatarColor(userId) {
    const colors = [
      '#007bff', '#28a745', '#dc3545', '#ffc107', 
      '#6f42c1', '#20c997', '#fd7e14', '#e83e8c'
    ];
    
    // 基于userId生成一致的颜色
    let hash = 0;
    for (let i = 0; i < userId.length; i++) {
      hash = ((hash << 5) - hash) + userId.charCodeAt(i);
      hash = hash & hash; // 转换为32位整数
    }
    
    return colors[Math.abs(hash) % colors.length];
  }
  
  /**
   * 更新面板页脚
   */
  updatePanelFooter() {
    const footer = this.elements.onlineUsers.querySelector('.panel-footer small');
    if (footer) {
      const userCount = this.onlineUsers.size;
      footer.textContent = userCount > 0 
        ? `${userCount} 位协作者在线` 
        : '实时协作活跃';
    }
  }
  
  /**
   * 处理实时任务更新
   */
  handleRealtimeTaskUpdate(data) {
    const { type, task, isRemote } = data;
    
    if (!isRemote) return;
    
    // 添加活动记录
    this.addActivity(`任务 "${task.text}" ${this.getTaskUpdateText(type)}`);
    
    // 为任务项添加实时更新动画
    this.animateTaskUpdate(task.id);
  }
  
  /**
   * 获取任务更新文本
   */
  getTaskUpdateText(type) {
    switch (type) {
      case 'created': return '已创建';
      case 'updated': return '已更新';
      case 'deleted': return '已删除';
      case 'completed': return '已完成';
      default: return '已变更';
    }
  }
  
  /**
   * 为任务项添加更新动画
   */
  animateTaskUpdate(taskId) {
    const taskElement = document.querySelector(`[data-task-id="${taskId}"]`);
    if (taskElement) {
      taskElement.classList.add('realtime-updated');
      setTimeout(() => {
        taskElement.classList.remove('realtime-updated');
      }, 600);
    }
  }
  
  /**
   * 添加活动记录
   */
  addActivity(message) {
    const activity = {
      message,
      timestamp: Date.now(),
      id: Date.now() + Math.random()
    };
    
    this.recentActivity.unshift(activity);
    
    // 保持活动记录数量限制
    if (this.recentActivity.length > this.maxActivityHistory) {
      this.recentActivity = this.recentActivity.slice(0, this.maxActivityHistory);
    }
    
    // 可以在这里触发活动通知
    console.log('Activity:', message);
  }
  
  /**
   * 显示/隐藏在线用户面板
   */
  toggleOnlineUsersPanel() {
    if (!this.elements.onlineUsers) return;
    
    const panel = this.elements.onlineUsers;
    const isHidden = panel.classList.contains('hidden');
    
    if (isHidden) {
      this.showOnlineUsersPanel();
    } else {
      this.hideOnlineUsersPanel();
    }
  }
  
  /**
   * 显示在线用户面板
   */
  showOnlineUsersPanel() {
    if (!this.elements.onlineUsers) return;
    
    this.elements.onlineUsers.classList.remove('hidden');
  }
  
  /**
   * 隐藏在线用户面板
   */
  hideOnlineUsersPanel() {
    if (!this.elements.onlineUsers) return;
    
    this.elements.onlineUsers.classList.add('hidden');
  }
  
  /**
   * 显示网络错误
   */
  showNetworkError() {
    if (this.elements.networkStatus) {
      this.elements.networkStatus.classList.remove('hidden');
    }
  }
  
  /**
   * 隐藏网络错误
   */
  hideNetworkError() {
    if (this.elements.networkStatus) {
      this.elements.networkStatus.classList.add('hidden');
    }
  }
  
  /**
   * 处理重试连接
   */
  handleRetryConnection() {
    if (window.TodoRealtime) {
      const realtimeManager = window.TodoRealtime.realtimeManager;
      
      // 尝试重新初始化连接
      realtimeManager.initialize().catch(error => {
        console.error('Failed to retry connection:', error);
      });
    }
  }
  
  /**
   * 显示冲突解决模态框
   */
  showConflictResolution(conflictData) {
    if (!this.elements.conflictModal) return;
    
    const modal = this.elements.conflictModal;
    const { conflict, resolve } = conflictData;
    
    // 设置冲突数据
    this.populateConflictModal(conflict);
    
    // 设置解决回调
    modal._resolveCallback(resolve);
    
    // 显示模态框
    modal.classList.remove('hidden');
  }
  
  /**
   * 填充冲突模态框数据
   */
  populateConflictModal(conflict) {
    const modal = this.elements.conflictModal;
    const localContent = modal.querySelector('.local-content');
    const remoteContent = modal.querySelector('.remote-content');
    
    if (localContent && remoteContent) {
      localContent.innerHTML = this.formatTaskForConflict(conflict.oldTask);
      remoteContent.innerHTML = this.formatTaskForConflict(conflict.newTask);
    }
  }
  
  /**
   * 格式化任务用于冲突显示
   */
  formatTaskForConflict(task) {
    if (!task) return '<em>无数据</em>';
    
    return `
      <div><strong>内容:</strong> ${task.text || '无'}</div>
      <div><strong>状态:</strong> ${task.completed ? '已完成' : '未完成'}</div>
      <div><strong>优先级:</strong> ${task.priority || '普通'}</div>
      <div><strong>更新时间:</strong> ${task.updatedAt ? new Date(task.updatedAt).toLocaleString() : '无'}</div>
    `;
  }
  
  /**
   * 隐藏冲突解决模态框
   */
  hideConflictModal() {
    if (this.elements.conflictModal) {
      this.elements.conflictModal.classList.add('hidden');
    }
  }
  
  /**
   * 处理实时错误
   */
  handleRealtimeError(data) {
    console.error('Realtime error:', data);
    
    // 显示错误状态
    this.handleConnectionStatusChange('error', data);
    
    // 可以在这里添加更多错误处理逻辑
    this.addActivity(`连接错误: ${data.error?.message || '未知错误'}`);
  }
  
  /**
   * 获取当前状态
   */
  getStatus() {
    return {
      status: this.currentStatus,
      onlineUsersCount: this.onlineUsers.size,
      recentActivity: this.recentActivity.slice(0, 5)
    };
  }
  
  /**
   * 销毁UI管理器
   */
  destroy() {
    // 移除UI元素
    Object.values(this.elements).forEach(element => {
      if (element && element.parentNode) {
        element.parentNode.removeChild(element);
      }
    });
    
    // 移除样式
    const styles = document.getElementById('realtime-ui-styles');
    if (styles) {
      styles.remove();
    }
    
    // 清理数据
    this.onlineUsers.clear();
    this.editingTasks.clear();
    this.recentActivity = [];
    
    console.log('RealtimeUI destroyed');
  }
}

// 创建全局实例
const realtimeUI = new RealtimeUI();

// 导出到全局命名空间
window.TodoRealtimeUI = {
  RealtimeUI,
  realtimeUI,
  REALTIME_UI_STATUS
};

console.log('RealtimeUI module loaded');
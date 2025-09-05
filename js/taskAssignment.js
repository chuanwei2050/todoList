/**
 * 任务分配管理模块
 * 实现多用户任务分配、通知机制、协作状态跟踪
 */

/**
 * 任务分配管理器类
 */
class TaskAssignmentManager {
  constructor() {
    // 检查依赖
    this.authManager = window.AuthManager ? new window.AuthManager() : null;
    this.collaborationManager = null;
    this.taskManager = null;
    
    // 通知队列
    this.notificationQueue = [];
    this.notificationHandlers = new Map();
    
    // 分配状态缓存
    this.assignmentCache = new Map(); // taskId -> assignment info
    this.userTasksCache = new Map(); // userId -> task list
    
    // 初始化
    this.initialize();
  }

  /**
   * 初始化任务分配管理器
   */
  async initialize() {
    try {
      // 等待相关管理器加载
      if (window.CollaborationManager) {
        this.collaborationManager = new window.CollaborationManager();
      }
      
      // 设置通知处理器
      this.setupNotificationHandlers();
      
      // 绑定协作管理器事件
      this.bindCollaborationEvents();
      
      console.log('TaskAssignmentManager initialized successfully');
    } catch (error) {
      console.error('Failed to initialize TaskAssignmentManager:', error);
    }
  }

  /**
   * 设置通知处理器
   */
  setupNotificationHandlers() {
    // 浏览器通知处理器
    this.notificationHandlers.set('browser', this.createBrowserNotificationHandler());
    
    // 应用内通知处理器
    this.notificationHandlers.set('toast', this.createToastNotificationHandler());
    
    // 邮件通知处理器（占位符）
    this.notificationHandlers.set('email', this.createEmailNotificationHandler());
  }

  /**
   * 绑定协作管理器事件
   */
  bindCollaborationEvents() {
    if (!this.collaborationManager) return;

    // 监听任务分配事件
    this.collaborationManager.addEventListener(window.COLLABORATION_EVENTS.TASK_ASSIGNED, (event) => {
      this.handleTaskAssigned(event.detail);
    });

    // 监听协作者添加事件
    this.collaborationManager.addEventListener(window.COLLABORATION_EVENTS.COLLABORATOR_ADDED, (event) => {
      this.handleCollaboratorAdded(event.detail);
    });
  }

  // ============================================
  // 任务分配功能
  // ============================================

  /**
   * 分配任务给用户
   * @param {string} taskId - 任务ID
   * @param {string} assigneeId - 被分配用户ID
   * @param {string} taskListId - 任务列表ID
   * @param {Object} options - 分配选项
   */
  async assignTask(taskId, assigneeId, taskListId, options = {}) {
    try {
      if (!this.authManager?.isAuthenticated) {
        throw new Error('需要登录才能分配任务');
      }

      const currentUser = this.authManager.getCurrentUser();
      
      // 验证权限
      if (!await this.canAssignTasks(taskListId, currentUser.id)) {
        throw new Error('没有权限分配任务');
      }

      // 验证被分配用户是否是协作者
      if (!await this.isValidAssignee(assigneeId, taskListId)) {
        throw new Error('被分配用户不是该任务列表的协作者');
      }

      // 执行分配
      await this.updateTaskAssignment(taskId, assigneeId, {
        assignedBy: currentUser.id,
        assignedAt: new Date().toISOString(),
        dueDate: options.dueDate,
        priority: options.priority,
        notes: options.notes
      });

      // 发送通知
      await this.sendAssignmentNotification(taskId, assigneeId, currentUser.id, {
        type: 'task_assigned',
        taskListId,
        ...options
      });

      // 更新缓存
      this.updateAssignmentCache(taskId, {
        assigneeId,
        assignedBy: currentUser.id,
        assignedAt: new Date().toISOString(),
        status: 'assigned'
      });

      return {
        success: true,
        message: '任务分配成功'
      };
    } catch (error) {
      console.error('Failed to assign task:', error);
      throw error;
    }
  }

  /**
   * 取消任务分配
   * @param {string} taskId - 任务ID
   * @param {string} taskListId - 任务列表ID
   */
  async unassignTask(taskId, taskListId) {
    try {
      if (!this.authManager?.isAuthenticated) {
        throw new Error('需要登录才能取消分配');
      }

      const currentUser = this.authManager.getCurrentUser();
      
      // 验证权限
      if (!await this.canAssignTasks(taskListId, currentUser.id)) {
        throw new Error('没有权限取消分配');
      }

      // 获取当前分配信息
      const assignment = await this.getTaskAssignment(taskId);
      
      // 执行取消分配
      await this.updateTaskAssignment(taskId, null, {
        unassignedBy: currentUser.id,
        unassignedAt: new Date().toISOString()
      });

      // 发送通知
      if (assignment?.assigneeId) {
        await this.sendAssignmentNotification(taskId, assignment.assigneeId, currentUser.id, {
          type: 'task_unassigned',
          taskListId
        });
      }

      // 更新缓存
      this.removeFromAssignmentCache(taskId);

      return {
        success: true,
        message: '已取消任务分配'
      };
    } catch (error) {
      console.error('Failed to unassign task:', error);
      throw error;
    }
  }

  /**
   * 重新分配任务
   * @param {string} taskId - 任务ID
   * @param {string} newAssigneeId - 新的被分配用户ID
   * @param {string} taskListId - 任务列表ID
   * @param {Object} options - 分配选项
   */
  async reassignTask(taskId, newAssigneeId, taskListId, options = {}) {
    try {
      // 获取当前分配信息
      const currentAssignment = await this.getTaskAssignment(taskId);
      
      // 取消当前分配
      if (currentAssignment?.assigneeId) {
        await this.unassignTask(taskId, taskListId);
      }
      
      // 分配给新用户
      return await this.assignTask(taskId, newAssigneeId, taskListId, options);
    } catch (error) {
      console.error('Failed to reassign task:', error);
      throw error;
    }
  }

  /**
   * 获取任务分配信息
   * @param {string} taskId - 任务ID
   * @returns {Promise<Object|null>} 分配信息
   */
  async getTaskAssignment(taskId) {
    try {
      // 先从缓存获取
      if (this.assignmentCache.has(taskId)) {
        return this.assignmentCache.get(taskId);
      }

      // 从数据库获取
      let assignment = null;
      if (this.collaborationManager?.supabaseClient) {
        const { data, error } = await this.collaborationManager.supabaseClient
          .from('tasks')
          .select(`
            assignee,
            metadata
          `)
          .eq('id', taskId)
          .single();

        if (error) throw error;
        
        if (data?.assignee) {
          assignment = {
            assigneeId: data.assignee,
            ...data.metadata?.assignment
          };
        }
      }

      // 更新缓存
      if (assignment) {
        this.assignmentCache.set(taskId, assignment);
      }

      return assignment;
    } catch (error) {
      console.error('Failed to get task assignment:', error);
      return null;
    }
  }

  /**
   * 获取用户分配的任务列表
   * @param {string} userId - 用户ID
   * @returns {Promise<Array>} 任务列表
   */
  async getUserAssignedTasks(userId) {
    try {
      // 先从缓存获取
      if (this.userTasksCache.has(userId)) {
        return this.userTasksCache.get(userId);
      }

      let tasks = [];
      if (this.collaborationManager?.supabaseClient) {
        const { data, error } = await this.collaborationManager.supabaseClient
          .from('tasks')
          .select(`
            id,
            text,
            completed,
            priority,
            created_at,
            updated_at,
            task_list_id,
            task_lists (
              name,
              description
            )
          `)
          .eq('assignee', userId)
          .eq('deleted_at', null)
          .order('created_at', { ascending: false });

        if (error) throw error;
        tasks = data || [];
      }

      // 更新缓存
      this.userTasksCache.set(userId, tasks);

      return tasks;
    } catch (error) {
      console.error('Failed to get user assigned tasks:', error);
      return [];
    }
  }

  // ============================================
  // 通知机制
  // ============================================

  /**
   * 发送分配通知
   * @param {string} taskId - 任务ID
   * @param {string} recipientId - 接收者ID
   * @param {string} senderId - 发送者ID
   * @param {Object} context - 上下文信息
   */
  async sendAssignmentNotification(taskId, recipientId, senderId, context) {
    try {
      // 获取任务信息
      const taskInfo = await this.getTaskInfo(taskId);
      if (!taskInfo) {
        console.warn('Task not found for notification:', taskId);
        return;
      }

      // 获取发送者信息
      const senderInfo = await this.getUserInfo(senderId);
      const recipientInfo = await this.getUserInfo(recipientId);

      // 构建通知消息
      const notification = {
        id: this.generateNotificationId(),
        type: context.type,
        recipient: recipientId,
        sender: senderId,
        taskId: taskId,
        taskListId: context.taskListId,
        message: this.buildNotificationMessage(context.type, {
          task: taskInfo,
          sender: senderInfo,
          recipient: recipientInfo
        }),
        data: {
          taskInfo,
          senderInfo,
          context
        },
        createdAt: new Date().toISOString(),
        read: false
      };

      // 发送通知到各个渠道
      await this.deliverNotification(notification);

      return notification;
    } catch (error) {
      console.error('Failed to send assignment notification:', error);
    }
  }

  /**
   * 发送通知到各个渠道
   * @param {Object} notification - 通知对象
   */
  async deliverNotification(notification) {
    const deliveryPromises = [];

    // 应用内通知（总是发送）
    deliveryPromises.push(
      this.notificationHandlers.get('toast')(notification)
    );

    // 浏览器通知（如果用户允许）
    if (this.isBrowserNotificationEnabled()) {
      deliveryPromises.push(
        this.notificationHandlers.get('browser')(notification)
      );
    }

    // 邮件通知（如果配置了）
    if (this.isEmailNotificationEnabled(notification.recipient)) {
      deliveryPromises.push(
        this.notificationHandlers.get('email')(notification)
      );
    }

    // 等待所有通知发送完成（不阻塞主流程）
    Promise.allSettled(deliveryPromises).then(results => {
      const failures = results.filter(r => r.status === 'rejected');
      if (failures.length > 0) {
        console.warn('Some notifications failed to deliver:', failures);
      }
    });

    // 保存通知记录
    await this.saveNotificationRecord(notification);
  }

  /**
   * 构建通知消息
   * @param {string} type - 通知类型
   * @param {Object} data - 数据对象
   * @returns {string} 通知消息
   */
  buildNotificationMessage(type, data) {
    const { task, sender } = data;
    const senderName = sender?.displayName || sender?.email || '未知用户';
    const taskText = task?.text || '未知任务';

    const messages = {
      'task_assigned': `${senderName} 给您分配了任务: ${taskText}`,
      'task_unassigned': `${senderName} 取消了您的任务分配: ${taskText}`,
      'task_completed': `${senderName} 完成了分配给您的任务: ${taskText}`,
      'task_updated': `${senderName} 更新了分配给您的任务: ${taskText}`,
      'due_reminder': `提醒：您的任务即将到期: ${taskText}`,
      'overdue_reminder': `提醒：您的任务已过期: ${taskText}`
    };

    return messages[type] || `任务通知: ${taskText}`;
  }

  // ============================================
  // 通知处理器
  // ============================================

  /**
   * 创建浏览器通知处理器
   */
  createBrowserNotificationHandler() {
    return async (notification) => {
      try {
        if (!this.isBrowserNotificationSupported()) {
          return;
        }

        // 请求权限
        if (Notification.permission === 'default') {
          const permission = await Notification.requestPermission();
          if (permission !== 'granted') {
            return;
          }
        }

        if (Notification.permission === 'granted') {
          const browserNotification = new Notification(notification.message, {
            icon: '/favicon.ico',
            badge: '/assets/badge-icon.png',
            tag: `task-${notification.taskId}`,
            requireInteraction: true,
            data: notification.data
          });

          // 点击通知时的处理
          browserNotification.onclick = () => {
            window.focus();
            this.handleNotificationClick(notification);
            browserNotification.close();
          };

          // 自动关闭
          setTimeout(() => {
            browserNotification.close();
          }, 10000);
        }
      } catch (error) {
        console.error('Browser notification failed:', error);
      }
    };
  }

  /**
   * 创建Toast通知处理器
   */
  createToastNotificationHandler() {
    return async (notification) => {
      try {
        // 如果有协作UI，使用其通知系统
        if (window.CollaborationUI && window.todoApp?.collaborationUI) {
          window.todoApp.collaborationUI.showNotification(
            notification.message,
            'info'
          );
          return;
        }

        // 否则创建简单的toast通知
        this.showSimpleToast(notification.message, {
          duration: 5000,
          type: 'info',
          onClick: () => this.handleNotificationClick(notification)
        });
      } catch (error) {
        console.error('Toast notification failed:', error);
      }
    };
  }

  /**
   * 创建邮件通知处理器（占位符）
   */
  createEmailNotificationHandler() {
    return async (notification) => {
      try {
        // 这里需要实现邮件发送逻辑
        // 可以调用后端API或第三方邮件服务
        console.log('Email notification (placeholder):', notification);
        
        // 实际实现可能像这样：
        // await this.sendEmail({
        //   to: notification.data.recipientInfo.email,
        //   subject: `任务分配通知 - ${notification.data.taskInfo.text}`,
        //   body: this.buildEmailBody(notification)
        // });
      } catch (error) {
        console.error('Email notification failed:', error);
      }
    };
  }

  // ============================================
  // 辅助方法
  // ============================================

  /**
   * 检查用户是否可以分配任务
   */
  async canAssignTasks(taskListId, userId) {
    if (!this.collaborationManager) return false;
    return await this.collaborationManager.canEditTasks(taskListId, userId);
  }

  /**
   * 检查用户是否是有效的分配对象
   */
  async isValidAssignee(userId, taskListId) {
    if (!this.collaborationManager) return false;
    return await this.collaborationManager.hasAccessToTaskList(taskListId, userId);
  }

  /**
   * 更新任务分配
   */
  async updateTaskAssignment(taskId, assigneeId, metadata) {
    if (this.collaborationManager?.supabaseClient) {
      const { error } = await this.collaborationManager.supabaseClient
        .from('tasks')
        .update({
          assignee: assigneeId,
          metadata: { assignment: metadata },
          updated_at: new Date().toISOString()
        })
        .eq('id', taskId);

      if (error) throw error;
    }
  }

  /**
   * 获取任务信息
   */
  async getTaskInfo(taskId) {
    try {
      if (this.collaborationManager?.supabaseClient) {
        const { data, error } = await this.collaborationManager.supabaseClient
          .from('tasks')
          .select('id, text, completed, priority, created_at')
          .eq('id', taskId)
          .single();

        if (error) throw error;
        return data;
      }
      return null;
    } catch (error) {
      console.error('Failed to get task info:', error);
      return null;
    }
  }

  /**
   * 获取用户信息
   */
  async getUserInfo(userId) {
    // 这里需要实现用户信息获取逻辑
    // 可能需要从用户管理系统或缓存中获取
    return {
      id: userId,
      displayName: userId.split('@')[0], // 临时使用邮箱前缀
      email: userId
    };
  }

  /**
   * 检查是否支持浏览器通知
   */
  isBrowserNotificationSupported() {
    return 'Notification' in window;
  }

  /**
   * 检查是否启用浏览器通知
   */
  isBrowserNotificationEnabled() {
    return this.isBrowserNotificationSupported() && 
           Notification.permission === 'granted';
  }

  /**
   * 检查是否启用邮件通知
   */
  isEmailNotificationEnabled(userId) {
    // 这里可以从用户设置中获取邮件通知偏好
    return false; // 暂时禁用邮件通知
  }

  /**
   * 处理通知点击
   */
  handleNotificationClick(notification) {
    // 导航到相关任务或列表
    console.log('Notification clicked:', notification);
    
    // 可以在这里实现具体的导航逻辑
    // 例如：打开任务详情、聚焦到任务等
  }

  /**
   * 显示简单Toast通知
   */
  showSimpleToast(message, options = {}) {
    const toast = document.createElement('div');
    toast.className = `simple-toast toast-${options.type || 'info'}`;
    toast.textContent = message;
    toast.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: #333;
      color: white;
      padding: 12px 16px;
      border-radius: 6px;
      z-index: 10000;
      cursor: pointer;
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      max-width: 300px;
      word-wrap: break-word;
    `;

    if (options.onClick) {
      toast.addEventListener('click', options.onClick);
    }

    document.body.appendChild(toast);

    setTimeout(() => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, options.duration || 5000);
  }

  /**
   * 生成通知ID
   */
  generateNotificationId() {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 15);
    return `notif_${timestamp}_${random}`;
  }

  /**
   * 保存通知记录
   */
  async saveNotificationRecord(notification) {
    try {
      // 可以将通知记录保存到本地存储或数据库
      const key = `notifications_${notification.recipient}`;
      const existing = JSON.parse(localStorage.getItem(key) || '[]');
      existing.unshift(notification);
      
      // 只保留最近50条通知
      const limited = existing.slice(0, 50);
      localStorage.setItem(key, JSON.stringify(limited));
    } catch (error) {
      console.error('Failed to save notification record:', error);
    }
  }

  /**
   * 更新分配缓存
   */
  updateAssignmentCache(taskId, assignment) {
    this.assignmentCache.set(taskId, assignment);
  }

  /**
   * 从分配缓存中移除
   */
  removeFromAssignmentCache(taskId) {
    this.assignmentCache.delete(taskId);
  }

  // ============================================
  // 事件处理
  // ============================================

  /**
   * 处理任务分配事件
   */
  handleTaskAssigned(data) {
    console.log('Task assigned:', data);
    // 更新UI或其他相关处理
  }

  /**
   * 处理协作者添加事件
   */
  handleCollaboratorAdded(data) {
    console.log('Collaborator added:', data);
    // 可能需要更新可分配用户列表
  }
}

// 导出到全局命名空间
if (typeof window !== 'undefined') {
  window.TaskAssignmentManager = TaskAssignmentManager;
}

// 模块导出
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { TaskAssignmentManager };
}
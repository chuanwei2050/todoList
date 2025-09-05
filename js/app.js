/**
 * 待办事项应用主文件
 * 负责应用初始化和核心逻辑管理
 */

// 等待DOM加载完成
document.addEventListener('DOMContentLoaded', function() {
  'use strict';
  
  // 检查工具函数是否可用
  if (typeof TodoUtils === 'undefined') {
    console.error('TodoUtils is not available. Please ensure utils.js is loaded first.');
    return;
  }
  
  // 检查TouchHandler是否可用
  if (typeof TouchHandler === 'undefined') {
    console.error('TouchHandler is not available. Please ensure touchHandler.js is loaded first.');
    return;
  }
  
  // 引入工具函数
  const {
    STORAGE_KEYS,
    TASK_STATUS,
    FILTER_TYPES,
    generateTaskId,
    getCurrentTimestamp,
    formatDateTime,
    isValidTaskText,
    sanitizeTaskText,
    getFromStorage,
    saveToStorage,
    isStorageAvailable,
    $,
    $$,
    createElement,
    debounce,
    findById,
    removeById,
    updateById,
    safeExecute,
    showErrorMessage
  } = TodoUtils;

  // 导入数据模型和任务管理器
  const { Task, AppState } = window.TodoModels;
  const { TaskManager } = window.TodoTaskManager;
  
  // 导入触摸处理器
  const { SwipeGestureHandler, LongPressGestureHandler, TouchFeedbackHandler } = TouchHandler;
  
  // 导入认证和数据迁移管理器
  const authManager = window.TodoAuth?.authManager;
  const migrationManager = window.TodoDataMigration?.dataMigrationManager;

  /**
   * 应用程序主类 - 负责UI管理和用户交互
   */
  class TodoApp {
    constructor() {
      this.taskManager = new TaskManager();
      this.currentEditingTask = null;
      
      // 认证管理器引用
      this.authManager = authManager;
      this.migrationManager = migrationManager;
      
      // UI增强管理器引用
      this.themeManager = window.TodoThemeManager;
      this.accessibilityManager = window.TodoAccessibilityManager;
      
      // 获取DOM元素
      this.elements = {
        taskInput: $('#taskInput'),
        addTaskBtn: $('#addTaskBtn'),
        activeTaskList: $('#activeTaskList'),
        completedTaskList: $('#completedTaskList'),
        activeTasks: $('#activeTasks'),
        completedTasks: $('#completedTasks'),
        emptyState: $('#emptyState'),
        clearCompletedBtn: $('#clearCompletedBtn'),
        completedTasksDetails: $('#completedTasksDetails'),
        // 优先级选择器元素
        prioritySelector: $('#prioritySelector'),
        priorityDropdown: $('#priorityDropdown'),
        priorityOptions: $$('.priority-option')
      };
      
      // 优先级状态
      this.selectedPriority = 'medium'; // 默认优先级
      
      // 检查必要元素是否存在
      const missingElements = Object.entries(this.elements)
        .filter(([key, element]) => !element)
        .map(([key]) => key);
      
      if (missingElements.length > 0) {
        console.error('Missing DOM elements:', missingElements);
        return;
      }
      
      this.bindEvents();
      this.bindMobileEvents();
      this.setupTouchFeedback();
      this.setupPrioritySelector();
      this.setupSearchFilter();
      this.setupAuthIntegration();
      this.setupCollaboration();
      this.setupRealtimeIntegration();
      this.setupUIEnhancements();
      this.render();
      
      // 自动聚焦输入框
      this.elements.taskInput.focus();
      
      console.log('TodoApp initialized successfully');
    }
    
    /**
     * 设置触摸反馈
     */
    setupTouchFeedback() {
      // 为主要按钮添加触摸反馈
      new TouchFeedbackHandler(this.elements.addTaskBtn, {
        ripple: true,
        haptic: true,
        visual: true
      });
      
      new TouchFeedbackHandler(this.elements.clearCompletedBtn, {
        ripple: true,
        haptic: true,
        visual: true
      });
      
      // 为已完成任务折叠按钮添加触摸反馈
      const completedTitle = this.elements.completedTasksDetails.querySelector('summary');
      if (completedTitle) {
        new TouchFeedbackHandler(completedTitle, {
          haptic: true,
          visual: true,
          ripple: false
        });
      }
    }
    
    /**
     * 设置优先级选择器
     */
    setupPrioritySelector() {
      if (!this.elements.prioritySelector || !this.elements.priorityDropdown) {
        console.warn('Priority selector elements not found');
        return;
      }
      
      // 点击选择器显示/隐藏下拉菜单
      this.elements.prioritySelector.addEventListener('click', (e) => {
        e.stopPropagation();
        this.togglePriorityDropdown();
      });
      
      // 点击优先级选项
      this.elements.priorityOptions.forEach(option => {
        option.addEventListener('click', (e) => {
          e.stopPropagation();
          const priority = option.dataset.priority;
          this.selectPriority(priority);
        });
      });
      
      // 点击外部关闭下拉菜单
      document.addEventListener('click', () => {
        this.closePriorityDropdown();
      });
      
      // 键盘导航支持
      this.elements.prioritySelector.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.togglePriorityDropdown();
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          this.openPriorityDropdown();
          this.focusFirstPriorityOption();
        } else if (e.key === 'Escape') {
          this.closePriorityDropdown();
        }
      });
      
      // 下拉菜单内的键盘导航
      this.elements.priorityOptions.forEach((option, index) => {
        option.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            const priority = option.dataset.priority;
            this.selectPriority(priority);
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            const nextOption = this.elements.priorityOptions[index + 1];
            if (nextOption) {
              nextOption.focus();
            }
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            const prevOption = this.elements.priorityOptions[index - 1];
            if (prevOption) {
              prevOption.focus();
            } else {
              this.elements.prioritySelector.focus();
            }
          } else if (e.key === 'Escape') {
            this.closePriorityDropdown();
            this.elements.prioritySelector.focus();
          }
        });
      });
      
      // 为优先级选择器添加触摸反馈
      if (typeof TouchFeedbackHandler !== 'undefined') {
        new TouchFeedbackHandler(this.elements.prioritySelector, {
          ripple: true,
          haptic: true,
          visual: true
        });
        
        this.elements.priorityOptions.forEach(option => {
          new TouchFeedbackHandler(option, {
            ripple: true,
            haptic: true
          });
        });
      }
      
      console.log('Priority selector initialized');
    }
    
    /**
     * 切换优先级下拉菜单的显示状态
     */
    togglePriorityDropdown() {
      const isOpen = this.elements.priorityDropdown.style.display === 'block';
      if (isOpen) {
        this.closePriorityDropdown();
      } else {
        this.openPriorityDropdown();
      }
    }
    
    /**
     * 打开优先级下拉菜单
     */
    openPriorityDropdown() {
      this.elements.priorityDropdown.style.display = 'block';
      this.elements.prioritySelector.classList.add('open');
      this.elements.prioritySelector.setAttribute('aria-expanded', 'true');
    }
    
    /**
     * 关闭优先级下拉菜单
     */
    closePriorityDropdown() {
      this.elements.priorityDropdown.style.display = 'none';
      this.elements.prioritySelector.classList.remove('open');
      this.elements.prioritySelector.setAttribute('aria-expanded', 'false');
    }
    
    /**
     * 聚焦第一个优先级选项
     */
    focusFirstPriorityOption() {
      if (this.elements.priorityOptions.length > 0) {
        this.elements.priorityOptions[0].focus();
      }
    }
    
    /**
     * 选择优先级
     * @param {string} priority - 选择的优先级
     */
    selectPriority(priority) {
      this.selectedPriority = priority;
      this.updatePrioritySelector(priority);
      this.closePriorityDropdown();
      
      // 触觉反馈
      if ('vibrate' in navigator) {
        navigator.vibrate(20);
      }
      
      console.log('Priority selected:', priority);
    }
    
    /**
     * 更新优先级选择器显示
     * @param {string} priority - 当前优先级
     */
    updatePrioritySelector(priority) {
      const priorityData = this.getPriorityData(priority);
      const priorityIcon = this.elements.prioritySelector.querySelector('.priority-icon');
      const priorityText = this.elements.prioritySelector.querySelector('.priority-text');
      
      if (priorityIcon && priorityText) {
        priorityIcon.textContent = priorityData.icon;
        priorityIcon.setAttribute('data-priority', priority);
        priorityText.textContent = priorityData.label;
      }
      
      // 更新选择器的title属性
      this.elements.prioritySelector.title = `当前优先级: ${priorityData.label}`;
    }
    
    /**
     * 获取优先级数据
     * @param {string} priority - 优先级值
     * @returns {Object} 优先级数据
     */
    getPriorityData(priority) {
      const priorityMap = {
        urgent: { icon: '🚨', label: '紧急' },
        high: { icon: '🔴', label: '重要' },
        medium: { icon: '🟡', label: '普通' },
        low: { icon: '🟢', label: '较低' }
      };
      
      return priorityMap[priority] || priorityMap.medium;
    }
    
    /**
     * 设置搜索筛选功能
     */
    setupSearchFilter() {
      // 检查搜索筛选控制器是否可用
      if (typeof SearchFilterController === 'undefined') {
        console.warn('SearchFilterController not available, search functionality disabled');
        return;
      }
      
      // 初始化搜索筛选控制器
      this.searchFilterController = new SearchFilterController(this.taskManager);
      
      // 监听搜索结果事件
      document.addEventListener('todoSearchResult', (event) => {
        this.handleSearchResult(event.detail);
      });
      
      // 监听搜索事件
      document.addEventListener('todoSearch', (event) => {
        this.handleSearchEvent(event.detail);
      });
      
      // 监听搜索错误事件
      document.addEventListener('todoSearchError', (event) => {
        this.handleSearchError(event.detail);
      });
      
      console.log('Search filter functionality initialized');
    }
    
    /**
     * 处理搜索结果
     * @param {Object} searchResult - 搜索结果
     */
    handleSearchResult(searchResult) {
      const { tasks, stats, hasFilters, query } = searchResult;
      
      // 更新任务列表显示
      this.renderFilteredTasks(tasks, query);
      
      // 更新统计信息
      this.updateTaskCounts(tasks);
      
      // 记录搜索统计
      console.log(`Search completed: ${stats.matchedTasks}/${stats.totalTasks} tasks found`);
      
      // 如果有搜索或筛选，显示空状态的不同消息
      if (hasFilters || query) {
        this.updateEmptyState(tasks.length === 0, query, hasFilters);
      }
    }
    
    /**
     * 处理搜索事件
     * @param {Object} searchEvent - 搜索事件详情
     */
    handleSearchEvent(searchEvent) {
      const { type, filters } = searchEvent;
      
      // 根据搜索类型执行不同的处理
      switch (type) {
        case 'clear':
          // 搜索清除时，恢复默认显示
          this.render();
          break;
          
        case 'reset':
          // 筛选重置时，恢复默认显示
          this.render();
          break;
          
        default:
          // 其他搜索事件，记录日志即可
          console.log(`Search event: ${type}`, filters);
      }
    }
    
    /**
     * 处理搜索错误
     * @param {Object} errorDetail - 错误详情
     */
    handleSearchError(errorDetail) {
      const { error } = errorDetail;
      console.error('Search error:', error);
      
      // 显示错误提示
      this.showErrorMessage('搜索功能出现错误，请稍后重试');
    }
    
    /**
     * 渲染筛选后的任务
     * @param {Array} tasks - 任务数组
     * @param {string} query - 搜索查询
     */
    renderFilteredTasks(tasks, query) {
      // 分离活跃和已完成任务
      const activeTasks = tasks.filter(task => !task.completed);
      const completedTasks = tasks.filter(task => task.completed);
      
      // 对活跃任务按优先级排序
      const sortedActiveTasks = this.sortTasksByPriorityAndTime(activeTasks);
      
      // 对已完成任务按完成时间排序
      const sortedCompletedTasks = completedTasks.sort((a, b) => b.completedAt - a.completedAt);
      
      // 渲染排序后的任务
      this.renderTaskList(sortedActiveTasks, this.elements.activeTaskList, query);
      this.renderTaskList(sortedCompletedTasks, this.elements.completedTaskList, query);
      
      // 更新已完成任务折叠区域的可见性
      if (this.elements.completedTasksDetails) {
        const hasCompletedTasks = completedTasks.length > 0;
        this.elements.completedTasksDetails.style.display = hasCompletedTasks ? 'block' : 'none';
      }
    }
    
    /**
     * 更新任务计数
     * @param {Array} tasks - 任务数组
     */
    updateTaskCounts(tasks) {
      const activeTasks = tasks.filter(task => !task.completed);
      const completedTasks = tasks.filter(task => task.completed);
      
      if (this.elements.activeTasks) {
        this.elements.activeTasks.textContent = activeTasks.length;
      }
      
      if (this.elements.completedTasks) {
        this.elements.completedTasks.textContent = completedTasks.length;
      }
    }
    
    /**
     * 更新空状态显示
     * @param {boolean} isEmpty - 是否为空
     * @param {string} query - 搜索查询
     * @param {boolean} hasFilters - 是否有筛选条件
     */
    updateEmptyState(isEmpty, query, hasFilters) {
      if (!this.elements.emptyState) return;
      
      if (isEmpty && (query || hasFilters)) {
        // 搜索无结果状态
        this.elements.emptyState.innerHTML = `
          <div class="no-results-state">
            <div class="no-results-icon">🔍</div>
            <p class="no-results-text">没有找到匹配的任务</p>
            <p class="no-results-suggestion">
              ${query ? `尝试搜索其他关键词` : ''}
              ${hasFilters ? '或调整筛选条件' : ''}
            </p>
          </div>
        `;
        this.elements.emptyState.style.display = 'flex';
      } else if (isEmpty && !query && !hasFilters) {
        // 默认空状态
        this.elements.emptyState.innerHTML = `
          <p class="empty-message">暂无待办任务</p>
          <p class="empty-hint">在上方输入框添加第一个任务吧！</p>
        `;
        this.elements.emptyState.style.display = 'flex';
      } else {
        this.elements.emptyState.style.display = 'none';
      }
    }
    
    /**
     * 设置UI增强功能
     */
    setupUIEnhancements() {
      // 设置主题管理器监听器
      if (this.themeManager) {
        this.themeManager.addThemeChangeListener((theme, preference) => {
          // 通知无障碍管理器主题变更
          if (this.accessibilityManager) {
            this.accessibilityManager.onThemeChange(theme);
          }
          
          // 添加主题变更动画
          document.documentElement.classList.add('theme-transitioning');
          
          // 短暂延迟后移除动画类
          setTimeout(() => {
            document.documentElement.classList.remove('theme-transitioning');
          }, 300);
          
          console.log(`Theme changed to: ${theme} (preference: ${preference})`);
        });
      }

      // 为按钮添加涟漪效果
      this.setupRippleEffects();
    }

    /**
     * 设置按钮涟漪效果
     */
    setupRippleEffects() {
      const buttons = [
        this.elements.addTaskBtn,
        this.elements.clearCompletedBtn,
        this.elements.prioritySelector
      ].filter(Boolean);

      buttons.forEach(button => {
        button.classList.add('btn-ripple');
      });

      // 为动态生成的筛选按钮添加涟漪效果
      document.addEventListener('click', (e) => {
        if (e.target.matches('.filter-action-btn, .priority-option, .toggle-filters-btn')) {
          e.target.classList.add('btn-ripple');
        }
      });
    }

    /**
     * 设置认证系统集成
     */
    setupAuthIntegration() {
      if (!this.authManager) {
        console.log('AuthManager not available, skipping auth integration');
        return;
      }
      
      // 监听认证状态变化
      this.authManager.addEventListener('authStateChanged', (data) => {
        this.handleAuthStateChanged(data);
      });
      
      // 监听用户登录成功
      this.authManager.addEventListener('userSignedIn', (data) => {
        this.handleUserSignedIn(data);
      });
      
      // 监听用户登出
      this.authManager.addEventListener('userSignedOut', () => {
        this.handleUserSignedOut();
      });
      
      // 监听数据迁移事件
      if (this.migrationManager) {
        this.migrationManager.addEventListener('migrationCompleted', (data) => {
          this.handleDataMigrationCompleted(data);
        });
        
        this.migrationManager.addEventListener('migrationFailed', (data) => {
          this.handleDataMigrationFailed(data);
        });
      }
    }
    
    /**
     * 设置协作功能
     */
    setupCollaboration() {
      try {
        // 初始化协作UI管理器
        if (window.CollaborationUI) {
          this.collaborationUI = new window.CollaborationUI();
          console.log('Collaboration UI initialized');
        }
        
        // 绑定协作按钮事件
        const collaborationBtn = document.getElementById('collaborationBtn');
        if (collaborationBtn) {
          collaborationBtn.addEventListener('click', () => {
            this.openCollaborationModal();
          });
        }
        
        // 监听URL参数中的分享链接
        this.handleShareLinkFromUrl();
        
        // 更新协作按钮状态
        this.updateCollaborationButtonState();
      } catch (error) {
        console.error('Failed to setup collaboration:', error);
      }
    }
    
    /**
     * 设置实时同步功能
     */
    setupRealtimeIntegration() {
      try {
        // 检查实时同步模块是否可用
        if (!window.TodoRealtime || !window.TodoRealtimeUI) {
          console.log('Realtime modules not available, skipping realtime integration');
          return;
        }
        
        // 获取实时管理器实例
        this.realtimeManager = window.TodoRealtime.realtimeManager;
        this.realtimeUI = window.TodoRealtimeUI.realtimeUI;
        
        // 监听TaskManager的实时事件
        this.taskManager.addEventListener('realtimeTaskReceived', (data) => {
          this.handleRealtimeTaskUpdate(data);
        });
        
        this.taskManager.addEventListener('realtimeConnected', (data) => {
          console.log('Realtime connected:', data);
          this.showSuccessMessage('实时同步已连接');
        });
        
        this.taskManager.addEventListener('realtimeDisconnected', (data) => {
          console.log('Realtime disconnected:', data);
          if (data.error) {
            this.showErrorMessage('实时同步连接中断');
          }
        });
        
        this.taskManager.addEventListener('conflictDetected', (data) => {
          if (data.type === 'realtime_conflict') {
            console.log('Realtime conflict detected:', data);
            // 冲突已通过RealtimeUI处理，这里可以添加额外的UI反馈
          }
        });
        
        console.log('Realtime integration setup completed');
        
      } catch (error) {
        console.error('Failed to setup realtime integration:', error);
      }
    }
    
    /**
     * 处理远程任务更新
     */
    handleRealtimeTaskUpdate(data) {
      const { type, task, isRemote } = data;
      
      if (!isRemote) return; // 只处理远程更新
      
      try {
        // 根据更新类型刷新UI
        switch (type) {
          case 'created':
            console.log('Remote task created:', task.text);
            this.render(); // 重新渲染任务列表
            break;
            
          case 'updated':
            console.log('Remote task updated:', task.text);
            this.render(); // 重新渲染任务列表
            break;
            
          case 'deleted':
            console.log('Remote task deleted:', task.text);
            this.render(); // 重新渲染任务列表
            break;
            
          default:
            this.render(); // 默认重新渲染
        }
        
        // 显示实时更新提示（可选）
        this.showRealtimeUpdateNotification(type, task);
        
      } catch (error) {
        console.error('Failed to handle realtime task update:', error);
      }
    }
    
    /**
     * 显示实时更新通知
     */
    showRealtimeUpdateNotification(type, task) {
      // 简单的通知实现，可以根据需要优化
      const messages = {
        created: `任务"${task.text}"已创建`,
        updated: `任务"${task.text}"已更新`,
        deleted: `任务已删除`
      };
      
      const message = messages[type];
      if (message) {
        this.showInfoMessage(message);
      }
    }
    
    /**
     * 打开协作管理模态框
     */
    openCollaborationModal() {
      if (!this.authManager?.isAuthenticated) {
        this.showAuthPrompt('使用协作功能需要先登录');
        return;
      }
      
      if (!this.collaborationUI) {
        console.error('CollaborationUI not initialized');
        return;
      }
      
      // 使用默认任务列表ID（这里需要根据实际情况调整）
      const taskListId = 'default-list'; // 这应该来自实际的任务列表
      this.collaborationUI.openCollaborationModal(taskListId);
    }
    
    /**
     * 处理URL中的分享链接
     */
    handleShareLinkFromUrl() {
      const urlParams = new URLSearchParams(window.location.search);
      const shareToken = urlParams.get('share');
      
      if (shareToken) {
        // 清理URL参数以避免重复处理
        const newUrl = new URL(window.location);
        newUrl.searchParams.delete('share');
        window.history.replaceState({}, '', newUrl);
        
        // 处理分享链接
        this.joinByShareToken(shareToken);
      }
    }
    
    /**
     * 通过分享令牌加入协作
     */
    async joinByShareToken(shareToken) {
      try {
        if (!this.authManager?.isAuthenticated) {
          // 存储分享令牌，登录后再处理
          sessionStorage.setItem('pendingShareToken', shareToken);
          this.showAuthPrompt('加入协作需要先登录');
          return;
        }
        
        if (!this.collaborationUI?.collaborationManager) {
          console.error('CollaborationManager not available');
          return;
        }
        
        const result = await this.collaborationUI.collaborationManager.joinByShareLink(shareToken);
        
        if (result.success) {
          this.showSuccessMessage(result.message);
          // 刷新任务列表以显示协作内容
          this.render();
        }
      } catch (error) {
        console.error('Failed to join by share token:', error);
        this.showErrorMessage(error.message || '加入协作失败');
      }
    }
    
    /**
     * 更新协作按钮状态
     */
    updateCollaborationButtonState() {
      const collaborationBtn = document.getElementById('collaborationBtn');
      const collabIndicator = document.getElementById('collabIndicator');
      
      if (!collaborationBtn) return;
      
      // 只有认证用户才显示协作按钮
      if (this.authManager?.isAuthenticated) {
        collaborationBtn.style.display = 'block';
        
        // 这里可以添加逻辑来显示协作状态指示器
        // 例如：如果有协作者，显示数量徽章
        if (collabIndicator) {
          // 暂时隐藏，后续可以根据实际协作情况显示
          collabIndicator.style.display = 'none';
        }
      } else {
        collaborationBtn.style.display = 'none';
      }
    }
    
    /**
     * 显示认证提示
     */
    showAuthPrompt(message = '该功能需要登录') {
      // 这里可以调用现有的认证UI来显示登录提示
      if (window.TodoAuthUI?.showAuthModal) {
        window.TodoAuthUI.showAuthModal();
      } else {
        alert(message);
      }
    }
    
    /**
     * 显示成功消息
     */
    showSuccessMessage(message) {
      // 这里可以使用更好的通知系统
      if (this.collaborationUI) {
        this.collaborationUI.showNotification(message, 'success');
      } else {
        console.log('Success:', message);
      }
    }
    
    /**
     * 显示错误消息  
     */
    showErrorMessage(message) {
      // 这里可以使用更好的通知系统
      if (this.collaborationUI) {
        this.collaborationUI.showNotification(message, 'error');
      } else {
        console.error('Error:', message);
      }
    }
    
    /**
     * 处理认证状态变化
     */
    handleAuthStateChanged(data) {
      const { user, isAuthenticated } = data;
      
      // 根据认证状态调整任务创建行为
      if (isAuthenticated && user) {
        console.log('User authenticated:', user.getDisplayName());
        // 可以在这里添加认证用户的特殊功能
      } else {
        console.log('User in anonymous mode');
        // 匿名用户模式
      }
      
      // 更新协作按钮状态
      this.updateCollaborationButtonState();
      
      // 处理待处理的分享令牌
      if (isAuthenticated) {
        const pendingShareToken = sessionStorage.getItem('pendingShareToken');
        if (pendingShareToken) {
          sessionStorage.removeItem('pendingShareToken');
          this.joinByShareToken(pendingShareToken);
        }
      }
      
      // 重新渲染UI以反映认证状态
      this.render();
    }
    
    /**
     * 处理用户登录成功
     */
    handleUserSignedIn(data) {
      const { user } = data;
      console.log('User signed in successfully:', user.getDisplayName());
      
      // 可以添加欢迎消息或特殊处理
      // 例如：同步数据到服务器等
    }
    
    /**
     * 处理用户登出
     */
    handleUserSignedOut() {
      console.log('User signed out, returning to anonymous mode');
      
      // 清理认证用户相关的UI状态
      this.render();
    }
    
    /**
     * 处理数据迁移完成
     */
    handleDataMigrationCompleted(data) {
      console.log('Data migration completed:', data);
      
      // 重新渲染任务列表以显示迁移后的数据
      this.render();
    }
    
    /**
     * 处理数据迁移失败
     */
    handleDataMigrationFailed(data) {
      console.error('Data migration failed:', data);
      
      // 可以显示错误消息给用户
      // 或者提供重试选项
    }
    
    /**
     * 获取当前用户信息（用于任务创建）
     */
    getCurrentUserInfo() {
      if (this.authManager?.isUserAuthenticated()) {
        const user = this.authManager.getCurrentUser();
        return {
          id: user.id,
          name: user.getDisplayName(),
          email: user.email
        };
      }
      
      return {
        id: 'anonymous',
        name: '匿名用户',
        email: null
      };
    }
    
    /**
     * 绑定事件监听器
     */
    bindEvents() {
      // 任务输入相关事件
      this.elements.taskInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.handleAddTask();
        }
      });
      
      this.elements.addTaskBtn.addEventListener('click', () => {
        this.handleAddTask();
      });
      
      // 清除已完成任务
      this.elements.clearCompletedBtn.addEventListener('click', () => {
        this.handleClearCompleted();
      });
      
      // 键盘快捷键
      document.addEventListener('keydown', (e) => {
        // Ctrl/Cmd + / 聚焦输入框
        if ((e.ctrlKey || e.metaKey) && e.key === '/') {
          e.preventDefault();
          this.elements.taskInput.focus();
        }
      });
      
      // 防止页面刷新丢失正在编辑的内容
      window.addEventListener('beforeunload', (e) => {
        if (this.currentEditingTask) {
          e.preventDefault();
          e.returnValue = '您正在编辑任务，确定要离开吗？';
        }
        
        // 清理所有内存引用
        this.cleanup();
      });
      
      // 页面隐藏时清理内存
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          // 清理不活跃的元素
          this.cleanupInactiveElements();
        }
      });
    }
    
    /**
     * 绑定移动端特定事件
     */
    bindMobileEvents() {
      // 监听窗口大小变化，处理键盘弹出/收起
      let initialViewportHeight = window.innerHeight;
      let isKeyboardOpen = false;
      
      window.addEventListener('resize', debounce(() => {
        const currentHeight = window.innerHeight;
        const heightDifference = initialViewportHeight - currentHeight;
        
        // 如果高度减少超过150px，可能是键盘弹出
        if (heightDifference > 150 && !isKeyboardOpen) {
          isKeyboardOpen = true;
          document.body.classList.add('keyboard-open');
          this.handleKeyboardOpen();
        } 
        // 如果高度恢复，键盘收起
        else if (heightDifference < 50 && isKeyboardOpen) {
          isKeyboardOpen = false;
          document.body.classList.remove('keyboard-open');
          this.handleKeyboardClose();
        }
      }, 100));
      
      // 监听设备方向变化
      window.addEventListener('orientationchange', () => {
        // 延迟更新，等待方向变化完成
        setTimeout(() => {
          initialViewportHeight = window.innerHeight;
          this.handleOrientationChange();
        }, 300);
      });
      
      // 输入框聚焦时的处理
      this.elements.taskInput.addEventListener('focus', () => {
        setTimeout(() => {
          // 确保输入框在视窗中可见
          this.elements.taskInput.scrollIntoView({ 
            behavior: 'smooth', 
            block: 'center' 
          });
        }, 300);
      });
      
      // 监听触摸事件，处理输入框外点击
      document.addEventListener('touchstart', (e) => {
        // 如果点击的不是输入框或其父元素，取消焦点
        if (!this.elements.taskInput.contains(e.target) && 
            !this.elements.addTaskBtn.contains(e.target)) {
          // 延迟失焦，避免与点击事件冲突
          setTimeout(() => {
            if (document.activeElement === this.elements.taskInput && 
                this.elements.taskInput.value.trim() === '') {
              this.elements.taskInput.blur();
            }
          }, 100);
        }
      });
    }
    
    /**
     * 处理键盘弹出
     */
    handleKeyboardOpen() {
      // 滚动到输入框
      setTimeout(() => {
        this.elements.taskInput.scrollIntoView({ 
          behavior: 'smooth', 
          block: 'start' 
        });
      }, 100);
    }
    
    /**
     * 处理键盘收起
     */
    handleKeyboardClose() {
      // 恢复正常滚动位置
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    
    /**
     * 处理设备方向变化
     */
    handleOrientationChange() {
      // 重新渲染以适应新的屏幕尺寸
      this.render();
      
      // 如果输入框有焦点，重新滚动到可见位置
      if (document.activeElement === this.elements.taskInput) {
        setTimeout(() => {
          this.elements.taskInput.scrollIntoView({ 
            behavior: 'smooth', 
            block: 'center' 
          });
        }, 100);
      }
    }
    
    /**
     * 处理添加任务
     */
    handleAddTask() {
      const text = this.elements.taskInput.value.trim();
      if (!text) return;
      
      // 获取当前用户信息
      const userInfo = this.getCurrentUserInfo();
      
      // 创建协作数据对象
      const collaborationData = {
        createdBy: userInfo.id,
        updatedBy: userInfo.id,
        assignee: userInfo.id // 默认分配给创建者
      };
      
      const task = this.taskManager.addTask(text, this.selectedPriority, collaborationData);
      if (task) {
        this.elements.taskInput.value = '';
        this.render();
        
        // 添加动画效果
        const newTaskElement = this.elements.activeTaskList.firstChild;
        if (newTaskElement) {
          newTaskElement.classList.add('task-adding');
          setTimeout(() => {
            newTaskElement.classList.remove('task-adding');
          }, 300);
        }
        
        // 无障碍访问支持
        if (this.accessibilityManager) {
          this.accessibilityManager.announceTaskAction('added', text);
        }
        
        // 重新聚焦输入框
        this.elements.taskInput.focus();
        
        // 触觉反馈 (移动设备)
        if ('vibrate' in navigator) {
          navigator.vibrate(20);
        }
      }
    }
    
    /**
     * 处理清除已完成任务
     */
    handleClearCompleted() {
      const completedTasks = this.taskManager.getCompletedTasks();
      if (completedTasks.length === 0) return;
      
      // 简单确认
      if (confirm(`确定要清除所有 ${completedTasks.length} 个已完成任务吗？`)) {
        const clearedCount = this.taskManager.clearCompleted();
        if (clearedCount > 0) {
          this.render();
        }
      }
    }
    
    /**
     * 处理任务切换完成状态
     * @param {string} taskId - 任务ID
     */
    handleToggleTask(taskId) {
      const task = this.taskManager.toggleTask(taskId);
      if (task) {
        // 找到对应的任务元素并添加动画
        const taskElement = document.querySelector(`[data-task-id="${taskId}"]`);
        if (taskElement) {
          const animationClass = task.completed ? 'task-completing' : 'task-uncompleting';
          taskElement.classList.add(animationClass);
          
          setTimeout(() => {
            taskElement.classList.remove(animationClass);
            this.render();
          }, 300);
          
          // 无障碍访问支持
          if (this.accessibilityManager) {
            const action = task.completed ? 'completed' : 'uncompleted';
            this.accessibilityManager.announceTaskAction(action, task.text);
          }
          
          // 触觉反馈
          if ('vibrate' in navigator) {
            navigator.vibrate(task.completed ? 30 : 20);
          }
        } else {
          this.render();
        }
      }
    }
    
    /**
     * 处理删除任务
     * @param {string} taskId - 任务ID
     */
    handleDeleteTask(taskId) {
      // 获取任务信息用于无障碍通告
      const task = this.taskManager.getTaskById(taskId);
      const taskElement = document.querySelector(`[data-task-id="${taskId}"]`);
      
      if (taskElement) {
        // 添加删除动画
        taskElement.classList.add('task-removing');
        
        // 触觉反馈
        if ('vibrate' in navigator) {
          navigator.vibrate(50);
        }
        
        // 延迟删除，等待动画完成
        setTimeout(() => {
          if (this.taskManager.deleteTask(taskId)) {
            // 无障碍访问支持
            if (this.accessibilityManager && task) {
              this.accessibilityManager.announceTaskAction('deleted', task.text);
            }
            this.render();
          }
        }, 300);
      } else {
        // 如果找不到元素，直接删除
        if (this.taskManager.deleteTask(taskId)) {
          // 无障碍访问支持
          if (this.accessibilityManager && task) {
            this.accessibilityManager.announceTaskAction('deleted', task.text);
          }
          this.render();
        }
      }
    }
    
    /**
     * 处理任务优先级编辑
     * @param {string} taskId - 任务ID
     * @param {Element} priorityBtn - 优先级按钮元素
     */
    handleTaskPriorityEdit(taskId, priorityBtn) {
      const task = this.taskManager.findTaskById(taskId);
      if (!task) return;
      
      // 获取所有优先级选项
      const priorities = ['urgent', 'high', 'medium', 'low'];
      const currentIndex = priorities.indexOf(task.priority);
      const nextIndex = (currentIndex + 1) % priorities.length;
      const nextPriority = priorities[nextIndex];
      
      // 更新任务优先级
      const updatedTask = this.taskManager.updateTask(taskId, { priority: nextPriority });
      if (updatedTask) {
        // 更新按钮图标
        const priorityIcon = priorityBtn.querySelector('.priority-icon');
        if (priorityIcon) {
          priorityIcon.textContent = this.getPriorityData(nextPriority).icon;
        }
        
        // 更新按钮title
        priorityBtn.title = `当前优先级: ${this.getPriorityData(nextPriority).label}，点击更改`;
        
        // 触觉反馈
        if ('vibrate' in navigator) {
          navigator.vibrate(30);
        }
        
        // 添加视觉反馈动画
        priorityBtn.classList.add('priority-changed');
        setTimeout(() => {
          priorityBtn.classList.remove('priority-changed');
        }, 200);
        
        console.log(`Task ${taskId} priority changed to ${nextPriority}`);
      }
    }
    
    /**
     * 按优先级和时间智能排序任务
     * @param {Array} tasks - 任务数组
     * @returns {Array} 排序后的任务数组
     */
    sortTasksByPriorityAndTime(tasks) {
      // 优先级权重映射
      const priorityWeights = {
        urgent: 4,
        high: 3, 
        medium: 2,
        low: 1
      };
      
      return [...tasks].sort((a, b) => {
        // 首先按优先级排序（权重高的在前）
        const priorityDiff = priorityWeights[b.priority] - priorityWeights[a.priority];
        
        if (priorityDiff !== 0) {
          return priorityDiff;
        }
        
        // 相同优先级按创建时间排序（新的在前）
        return b.createdAt - a.createdAt;
      });
    }
    
    /**
     * 渲染整个应用
     */
    render() {
      this.renderTaskCounts();
      this.renderActiveTasks();
      this.renderCompletedTasks();
      this.renderEmptyState();
      this.renderClearButton();
    }
    
    /**
     * 渲染任务计数
     */
    renderTaskCounts() {
      const stats = this.taskManager.getStats();
      this.elements.activeTasks.textContent = stats.active;
      this.elements.completedTasks.textContent = stats.completed;
    }
    
    /**
     * 渲染活跃任务列表
     */
    renderActiveTasks() {
      const activeTasks = this.taskManager.getActiveTasks();
      
      // 按优先级智能排序：优先级高的在前，相同优先级按创建时间倒序
      const sortedActiveTasks = this.sortTasksByPriorityAndTime(activeTasks);
      
      // 清理旧的任务元素和触摸处理器
      this.cleanupTaskList(this.elements.activeTaskList);
      
      sortedActiveTasks.forEach(task => {
        const taskElement = this.createTaskElement(task, false);
        this.elements.activeTaskList.appendChild(taskElement);
      });
    }
    
    /**
     * 渲染已完成任务列表
     */
    renderCompletedTasks() {
      const completedTasks = this.taskManager.getCompletedTasks();
      
      // 已完成任务按完成时间倒序排列
      const sortedCompletedTasks = completedTasks.sort((a, b) => b.completedAt - a.completedAt);
      
      // 清理旧的任务元素和触摸处理器
      this.cleanupTaskList(this.elements.completedTaskList);
      
      sortedCompletedTasks.forEach(task => {
        const taskElement = this.createTaskElement(task, true);
        this.elements.completedTaskList.appendChild(taskElement);
      });
    }
    
    /**
     * 渲染空状态
     */
    renderEmptyState() {
      const activeTasks = this.taskManager.getActiveTasks();
      this.elements.emptyState.style.display = activeTasks.length === 0 ? 'block' : 'none';
    }
    
    /**
     * 渲染任务列表（支持搜索高亮）
     * @param {Array} tasks - 任务数组
     * @param {Element} container - 容器元素
     * @param {string} query - 搜索查询（用于高亮）
     */
    renderTaskList(tasks, container, query = '') {
      // 清理旧的任务元素和触摸处理器
      this.cleanupTaskList(container);
      
      tasks.forEach(task => {
        const isCompleted = task.completed;
        const taskElement = this.createTaskElement(task, isCompleted, query);
        container.appendChild(taskElement);
      });
    }

    /**
     * 渲染清除按钮状态
     */
    renderClearButton() {
      const completedTasks = this.taskManager.getCompletedTasks();
      this.elements.clearCompletedBtn.disabled = completedTasks.length === 0;
    }
    
    /**
     * 创建任务元素
     * @param {Task} task - 任务对象
     * @param {boolean} isCompleted - 是否为已完成任务
     * @returns {Element} 任务元素
     */
    createTaskElement(task, isCompleted = false, searchQuery = '') {
      const li = createElement('li', {
        className: `task-item ${isCompleted ? 'completed' : ''} priority-${task.priority}`,
        dataset: { taskId: task.id, priority: task.priority }
      });
      
      // 处理搜索高亮
      const highlightedText = searchQuery ? 
        this.highlightSearchTerm(task.text, searchQuery) : 
        this.escapeHtml(task.text);
      
      // 增强的任务显示结构，支持滑动操作和优先级显示
      li.innerHTML = `
        <div class="task-priority-indicator priority-${task.priority}"></div>
        <div class="task-content">
          <label class="task-checkbox-label">
            <input type="checkbox" class="task-checkbox" ${isCompleted ? 'checked' : ''}>
            <div class="task-text-container">
              <span class="task-text">${highlightedText}</span>
              ${task.priority && task.priority !== 'medium' ? 
                `<span class="task-priority-badge priority-${task.priority}">
                  <span class="priority-icon">${this.getPriorityData(task.priority).icon}</span>
                  <span class="priority-label">${this.getPriorityData(task.priority).label}</span>
                </span>` : ''}
            </div>
          </label>
          <div class="task-actions">
            <button class="task-priority-btn" aria-label="更改优先级" title="当前: ${this.getPriorityData(task.priority).label}，点击更改">
              <span class="priority-icon">${this.getPriorityData(task.priority).icon}</span>
            </button>
            <button class="task-delete-btn" aria-label="删除任务">×</button>
          </div>
        </div>
        <div class="task-meta">
          <span class="task-time">${formatDateTime(isCompleted ? task.completedAt : task.createdAt)}</span>
          <span class="task-priority-text priority-${task.priority}">${this.getPriorityData(task.priority).label}</span>
          ${task.assignee ? `<span class="task-assignee">@${task.assignee}</span>` : ''}
          ${task.collaborators && task.collaborators.length > 0 ? 
            `<span class="task-collaborators">${task.collaborators.length} 协作者</span>` : ''}
        </div>
        <div class="task-swipe-actions">
          <button class="swipe-delete-btn" aria-label="删除任务">🗑️</button>
        </div>
      `;
      
      // 绑定基本事件
      const checkbox = li.querySelector('.task-checkbox');
      const deleteBtn = li.querySelector('.task-delete-btn');
      const priorityBtn = li.querySelector('.task-priority-btn');
      const swipeDeleteBtn = li.querySelector('.swipe-delete-btn');
      
      checkbox.addEventListener('change', () => {
        this.handleToggleTask(task.id);
      });
      
      deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.handleDeleteTask(task.id);
      });
      
      priorityBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.handleTaskPriorityEdit(task.id, priorityBtn);
      });
      
      swipeDeleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.handleDeleteTask(task.id);
      });
      
      // 绑定增强的触摸事件
      this.bindEnhancedTouchEvents(li, task.id);
      
      // 添加无障碍访问支持
      if (this.accessibilityManager) {
        this.accessibilityManager.updateTaskAccessibility(li, task);
      }
      
      return li;
    }
    
    /**
     * 绑定增强的触摸事件
     * @param {Element} element - 任务元素
     * @param {string} taskId - 任务ID
     */
    bindEnhancedTouchEvents(element, taskId) {
      // 滑动手势处理器
      const swipeHandler = new SwipeGestureHandler(element, {
        onSwipeLeft: (deltaX, velocity) => {
          // 左滑删除，添加删除确认效果
          this.handleSwipeDelete(element, taskId, velocity);
        },
        onSwipeRight: (deltaX, velocity) => {
          // 右滑切换完成状态
          this.handleToggleTask(taskId);
          this.resetSwipeState(element);
          
          // 根据速度提供不同的触觉反馈
          if ('vibrate' in navigator) {
            const vibrationPattern = velocity > 0.5 ? [30, 20, 30] : [20];
            navigator.vibrate(vibrationPattern);
          }
        },
        onSwipeMove: (transform, deltaX) => {
          // 实时更新滑动状态
          this.updateSwipeVisualFeedback(element, transform, deltaX);
        },
        onSwipeEnd: (deltaX, velocity, shouldTrigger) => {
          if (!shouldTrigger) {
            this.resetSwipeState(element);
          }
        },
        onSwipeCancel: () => {
          this.resetSwipeState(element);
        }
      });
      
      // 长按手势处理器
      const longPressHandler = new LongPressGestureHandler(element, {
        onLongPress: () => {
          // 长按显示详细操作菜单或编辑模式
          this.handleLongPress(taskId, element);
        },
        onLongPressStart: () => {
          element.classList.add('long-press');
        },
        onLongPressEnd: () => {
          element.classList.remove('long-press');
        }
      });
      
      // 触摸反馈处理器
      const feedbackHandler = new TouchFeedbackHandler(element, {
        feedback: true,
        haptic: true,
        visual: true,
        ripple: false // 任务项不需要波纹效果
      });
      
      // 存储处理器引用以便后续清理
      element._touchHandlers = {
        swipe: swipeHandler,
        longPress: longPressHandler,
        feedback: feedbackHandler
      };
      
      // 为按钮添加触摸反馈
      const deleteBtn = element.querySelector('.task-delete-btn');
      const swipeDeleteBtn = element.querySelector('.swipe-delete-btn');
      
      if (deleteBtn) {
        new TouchFeedbackHandler(deleteBtn, {
          ripple: true,
          haptic: true
        });
      }
      
      if (swipeDeleteBtn) {
        new TouchFeedbackHandler(swipeDeleteBtn, {
          ripple: true,
          haptic: true
        });
      }
    }
    
    /**
     * 处理滑动删除
     * @param {Element} element - 任务元素
     * @param {string} taskId - 任务ID
     * @param {number} velocity - 滑动速度
     */
    handleSwipeDelete(element, taskId, velocity = 0) {
      // 根据滑动速度确定动画时长
      const animationDuration = Math.max(200, 400 - (velocity * 200));
      
      // 添加删除动画
      element.style.transform = 'translateX(-100%)';
      element.style.opacity = '0';
      element.style.transition = `all ${animationDuration}ms cubic-bezier(0.4, 0.0, 0.2, 1)`;
      
      // 触觉反馈
      if ('vibrate' in navigator) {
        navigator.vibrate([50, 30, 50]);
      }
      
      // 延迟删除以显示动画
      setTimeout(() => {
        this.handleDeleteTask(taskId);
      }, animationDuration);
    }
    
    /**
     * 更新滑动视觉反馈
     * @param {Element} element - 任务元素  
     * @param {number} transform - 变换距离
     * @param {number} deltaX - X轴偏移量
     */
    updateSwipeVisualFeedback(element, transform, deltaX) {
      // 更新滑动操作按钮的可见性
      const swipeActions = element.querySelector('.task-swipe-actions');
      if (swipeActions) {
        const opacity = Math.min(1, Math.abs(transform) / 60);
        swipeActions.style.opacity = opacity;
      }
      
      // 根据滑动方向更新背景色
      if (deltaX < -20) {
        element.style.background = `linear-gradient(90deg, var(--bg-primary) 0%, rgba(239, 68, 68, 0.1) 100%)`;
      } else if (deltaX > 20) {
        element.style.background = `linear-gradient(-90deg, var(--bg-primary) 0%, rgba(16, 185, 129, 0.1) 100%)`;
      } else {
        element.style.background = '';
      }
    }
    
    /**
     * 处理长按事件
     * @param {string} taskId - 任务ID
     * @param {Element} element - 任务元素
     */
    handleLongPress(taskId, element) {
      // 长按进入编辑模式
      const task = this.taskManager.getTaskById(taskId);
      if (!task) return;
      
      const taskTextElement = element.querySelector('.task-text');
      if (taskTextElement && !taskTextElement.contentEditable) {
        this.startEditTask(taskId, taskTextElement);
        
        // 触觉反馈
        if ('vibrate' in navigator) {
          navigator.vibrate([100, 50, 100]);
        }
      }
    }
    
    /**
     * 开始编辑任务
     * @param {string} taskId - 任务ID
     * @param {Element} textElement - 文本元素
     */
    startEditTask(taskId, textElement) {
      if (this.currentEditingTask) {
        this.cancelEditTask();
      }
      
      this.currentEditingTask = taskId;
      const originalText = textElement.textContent;
      
      // 使文本可编辑
      textElement.contentEditable = true;
      textElement.classList.add('editing');
      textElement.focus();
      
      // 选中所有文本
      const range = document.createRange();
      range.selectNodeContents(textElement);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      
      // 绑定编辑事件
      const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.saveEditTask(taskId, textElement);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          this.cancelEditTask(textElement, originalText);
        }
      };
      
      const handleBlur = () => {
        setTimeout(() => {
          if (document.activeElement !== textElement) {
            this.saveEditTask(taskId, textElement);
          }
        }, 100);
      };
      
      textElement.addEventListener('keydown', handleKeyDown);
      textElement.addEventListener('blur', handleBlur);
      
      // 保存事件处理器引用
      textElement._editHandlers = {
        keydown: handleKeyDown,
        blur: handleBlur,
        originalText
      };
    }
    
    /**
     * 保存编辑的任务
     * @param {string} taskId - 任务ID
     * @param {Element} textElement - 文本元素
     */
    saveEditTask(taskId, textElement) {
      const newText = textElement.textContent.trim();
      
      if (newText && newText !== textElement._editHandlers.originalText) {
        const success = this.taskManager.updateTaskText(taskId, newText);
        if (success) {
          // 触觉反馈
          if ('vibrate' in navigator) {
            navigator.vibrate(20);
          }
        }
      }
      
      this.finishEditTask(textElement);
    }
    
    /**
     * 取消编辑任务
     * @param {Element} textElement - 文本元素
     * @param {string} originalText - 原始文本
     */
    cancelEditTask(textElement, originalText) {
      if (textElement && originalText) {
        textElement.textContent = originalText;
      }
      this.finishEditTask(textElement);
    }
    
    /**
     * 完成编辑任务
     * @param {Element} textElement - 文本元素
     */
    finishEditTask(textElement) {
      if (!textElement) return;
      
      // 清理编辑状态
      textElement.contentEditable = false;
      textElement.classList.remove('editing');
      
      // 移除事件监听器
      if (textElement._editHandlers) {
        textElement.removeEventListener('keydown', textElement._editHandlers.keydown);
        textElement.removeEventListener('blur', textElement._editHandlers.blur);
        delete textElement._editHandlers;
      }
      
      this.currentEditingTask = null;
      this.render();
    }
    
    /**
     * 重置滑动状态
     * @param {Element} element - 任务元素
     */
    resetSwipeState(element) {
      element.classList.remove('swipe-left', 'swipe-right', 'swiping');
      element.style.transform = '';
      element.style.transition = '';
      element.style.opacity = '';
      element.style.background = '';
      
      // 重置滑动操作按钮
      const swipeActions = element.querySelector('.task-swipe-actions');
      if (swipeActions) {
        swipeActions.style.opacity = '';
      }
    }
    
    /**
     * 清理任务列表中的触摸处理器
     * @param {Element} taskList - 任务列表元素
     */
    cleanupTaskList(taskList) {
      // 清理所有任务元素的触摸处理器
      const taskElements = taskList.querySelectorAll('.task-item');
      taskElements.forEach(element => {
        this.cleanupTaskElement(element);
      });
      
      // 清空列表
      taskList.innerHTML = '';
    }
    
    /**
     * 清理单个任务元素的触摸处理器
     * @param {Element} element - 任务元素
     */
    cleanupTaskElement(element) {
      if (element._touchHandlers) {
        const handlers = element._touchHandlers;
        
        // 销毁所有触摸处理器
        if (handlers.swipe && typeof handlers.swipe.destroy === 'function') {
          handlers.swipe.destroy();
        }
        if (handlers.longPress && typeof handlers.longPress.destroy === 'function') {
          handlers.longPress.destroy();
        }
        if (handlers.feedback && typeof handlers.feedback.destroy === 'function') {
          handlers.feedback.destroy();
        }
        
        // 清理引用
        delete element._touchHandlers;
      }
      
      // 清理编辑状态的事件监听器
      if (element._editHandlers) {
        const textElement = element.querySelector('.task-text');
        if (textElement && element._editHandlers) {
          textElement.removeEventListener('keydown', element._editHandlers.keydown);
          textElement.removeEventListener('blur', element._editHandlers.blur);
          delete element._editHandlers;
        }
      }
      
      // 移除波纹元素
      const ripples = element.querySelectorAll('.touch-ripple');
      ripples.forEach(ripple => {
        if (ripple.parentNode) {
          ripple.parentNode.removeChild(ripple);
        }
      });
    }

    /**
     * 清理不活跃的元素（当页面隐藏时调用）
     */
    cleanupInactiveElements() {
      // 清理波纹动画元素
      const ripples = document.querySelectorAll('.touch-ripple');
      ripples.forEach(ripple => {
        if (ripple.parentNode) {
          ripple.parentNode.removeChild(ripple);
        }
      });
      
      // 强制垃圾回收（如果可用）
      if (window.gc) {
        window.gc();
      }
    }
    
    /**
     * 应用程序清理
     */
    cleanup() {
      // 清理所有任务列表
      this.cleanupTaskList(this.elements.activeTaskList);
      this.cleanupTaskList(this.elements.completedTaskList);
      
      // 清理当前编辑状态
      if (this.currentEditingTask) {
        this.currentEditingTask = null;
      }
      
      // 清理任务管理器
      if (this.taskManager && typeof this.taskManager.cleanup === 'function') {
        this.taskManager.cleanup();
      }
      
      console.log('TodoApp cleaned up');
    }

    /**
     * HTML转义函数
     * @param {string} text - 原始文本
     * @returns {string} 转义后的文本
     */
    escapeHtml(text) {
      const div = document.createElement('div');
      div.textContent = text;
      return div.innerHTML;
    }
    
    /**
     * 高亮搜索关键词
     * @param {string} text - 原始文本
     * @param {string} searchTerm - 搜索词
     * @returns {string} 高亮后的HTML
     */
    highlightSearchTerm(text, searchTerm) {
      if (!searchTerm || !text) {
        return this.escapeHtml(text);
      }
      
      const escapedText = this.escapeHtml(text);
      const escapedSearchTerm = this.escapeHtml(searchTerm.toLowerCase());
      
      // 支持多个关键词搜索
      const keywords = escapedSearchTerm.split(/\s+/).filter(word => word.length > 0);
      
      let highlightedText = escapedText;
      
      keywords.forEach(keyword => {
        const regex = new RegExp(`(${keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
        highlightedText = highlightedText.replace(regex, '<span class="search-highlight">$1</span>');
      });
      
      return highlightedText;
    }
    
    /**
     * 获取优先级标签
     * @param {string} priority - 优先级
     * @returns {string} 优先级标签
     */
    getPriorityLabel(priority) {
      const priorityLabels = {
        urgent: '🚨',
        high: '🔴', 
        medium: '🟡',
        low: '🟢'
      };
      return priorityLabels[priority] || '';
    }
    
    /**
     * 显示错误消息
     * @param {string} message - 错误消息
     */
    showErrorMessage(message) {
      // 检查是否有全局错误消息显示函数
      if (typeof showErrorMessage === 'function') {
        showErrorMessage(message);
      } else {
        console.error(message);
        
        // 简单的错误提示实现
        const errorDiv = document.createElement('div');
        errorDiv.className = 'error-message';
        errorDiv.textContent = message;
        errorDiv.style.cssText = `
          position: fixed;
          top: 20px;
          right: 20px;
          background: #fee;
          color: #c00;
          padding: 10px 15px;
          border-radius: 5px;
          border: 1px solid #fcc;
          z-index: 1000;
          max-width: 300px;
        `;
        
        document.body.appendChild(errorDiv);
        
        // 3秒后自动移除
        setTimeout(() => {
          if (errorDiv.parentNode) {
            errorDiv.parentNode.removeChild(errorDiv);
          }
        }, 3000);
      }
    }
  }

  // 初始化应用
  safeExecute(() => {
    window.todoApp = new TodoApp();
  }, () => {
    console.error('Failed to initialize TodoApp');
    showErrorMessage('应用初始化失败，请刷新页面重试');
  });
});
/**
 * 任务管理器模块
 * 负责任务的增删改查、数据持久化、导入导出等功能
 */

/**
 * 增强版任务管理器类
 */
class TaskManager {
  constructor() {
    // 检查依赖
    if (typeof window.TodoStorage === 'undefined' || typeof window.TodoModels === 'undefined') {
      throw new Error('TaskManager requires TodoStorage and TodoModels to be loaded first');
    }
    
    const { hybridStorageManager, storageManager } = window.TodoStorage;
    const { Task, AppState } = window.TodoModels;
    
    // 优先使用混合存储管理器，如果不可用则使用基础存储管理器
    this.storage = hybridStorageManager || storageManager;
    this.isCloudSyncEnabled = !!hybridStorageManager;
    this.Task = Task;
    this.AppState = AppState;
    
    // 初始化数据
    this.tasks = [];
    this.appState = new AppState();
    this.isInitialized = false;
    
    // 事件监听器
    this.eventListeners = {
      taskAdded: [],
      taskUpdated: [],
      taskDeleted: [],
      taskCompleted: [],
      dataLoaded: [],
      dataExported: [],
      dataImported: [],
      cloudSyncStarted: [],
      cloudSyncCompleted: [],
      cloudSyncFailed: [],
      conflictDetected: [],
      realtimeConnected: [],
      realtimeDisconnected: [],
      realtimeTaskReceived: []
    };
    
    // 自动保存配置
    this.autoSaveEnabled = true;
    this.autoSaveDelay = 500; // 毫秒
    this.autoSaveTimer = null;
    
    this.initialize();
  }
  
  /**
   * 初始化任务管理器
   */
  async initialize() {
    try {
      await this.loadFromStorage();
      
      // 如果启用了云同步，设置云同步事件监听
      if (this.isCloudSyncEnabled && this.storage.onSync) {
        this.setupCloudSyncListeners();
        
        // 检查用户认证状态并处理数据迁移
        await this.handleAuthenticationStateChange();
      }
      
      this.isInitialized = true;
      this.emit('dataLoaded', { 
        tasks: this.tasks, 
        appState: this.appState,
        cloudSyncEnabled: this.isCloudSyncEnabled
      });
      console.log(`TaskManager initialized with ${this.tasks.length} tasks`);
    } catch (error) {
      console.error('Failed to initialize TaskManager:', error);
      throw error;
    }
  }
  
  /**
   * 添加事件监听器
   * @param {string} event - 事件名称
   * @param {Function} listener - 监听函数
   */
  on(event, listener) {
    if (this.eventListeners[event]) {
      this.eventListeners[event].push(listener);
    }
  }
  
  /**
   * 移除事件监听器
   * @param {string} event - 事件名称
   * @param {Function} listener - 监听函数
   */
  off(event, listener) {
    if (this.eventListeners[event]) {
      const index = this.eventListeners[event].indexOf(listener);
      if (index > -1) {
        this.eventListeners[event].splice(index, 1);
      }
    }
  }
  
  /**
   * 触发事件
   * @param {string} event - 事件名称
   * @param {*} data - 事件数据
   */
  emit(event, data) {
    if (this.eventListeners[event]) {
      this.eventListeners[event].forEach(listener => {
        try {
          listener(data);
        } catch (error) {
          console.error(`Error in event listener for ${event}:`, error);
        }
      });
    }
  }
  
  /**
   * 从存储加载数据
   */
  async loadFromStorage() {
    try {
      // 对于云同步存储，使用异步方法
      let tasksData, appStateData;
      
      if (this.isCloudSyncEnabled && this.storage.get.constructor.name === 'AsyncFunction') {
        tasksData = await this.storage.get('tasks', []);
        appStateData = await this.storage.get('app_state', {});
      } else {
        tasksData = this.storage.get('tasks', []);
        appStateData = this.storage.get('app_state', {});
      }
      
      // 验证任务数据
      const validation = this.Task.validateTasks(tasksData);
      
      if (!validation.valid) {
        console.warn('Some tasks failed validation:', validation.errors);
      }
      
      this.tasks = validation.validTasks;
      
      // 加载应用状态
      try {
        this.appState = this.AppState.fromJSON(appStateData);
      } catch (error) {
        console.warn('Failed to restore app state, using defaults:', error.message);
        this.appState = new this.AppState();
      }
      
      console.log(`Loaded ${this.tasks.length} tasks from storage`);
    } catch (error) {
      console.error('Failed to load from storage:', error);
      // 使用默认值
      this.tasks = [];
      this.appState = new this.AppState();
    }
  }
  
  /**
   * 保存数据到存储
   * @param {boolean} immediate - 是否立即保存
   */
  saveToStorage(immediate = false) {
    if (!this.autoSaveEnabled && !immediate) {
      return;
    }
    
    // 清除之前的定时器
    if (this.autoSaveTimer) {
      clearTimeout(this.autoSaveTimer);
    }
    
    const doSave = () => {
      try {
        const tasksData = this.tasks.map(task => task.toJSON());
        const appStateData = this.appState.toJSON();
        
        const tasksSaved = this.storage.set('tasks', tasksData);
        const stateSaved = this.storage.set('app_state', appStateData);
        
        if (tasksSaved && stateSaved) {
          console.log(`Saved ${this.tasks.length} tasks to storage`);
        } else {
          console.warn('Failed to save some data to storage');
        }
      } catch (error) {
        console.error('Failed to save to storage:', error);
      }
    };
    
    if (immediate) {
      doSave();
    } else {
      this.autoSaveTimer = setTimeout(doSave, this.autoSaveDelay);
    }
  }
  
  /**
   * 添加新任务
   * @param {string} text - 任务文本
   * @param {string|Object} priorityOrOptions - 优先级字符串或选项对象
   * @param {Object} collaborationOptions - 协作选项（当第二个参数为字符串时使用）
   * @returns {Task|null} 创建的任务或null
   */
  addTask(text, priorityOrOptions = 'medium', collaborationOptions = {}) {
    try {
      // 兼容性处理：支持新的调用方式和旧的调用方式
      let priority, collaborationData;
      
      if (typeof priorityOrOptions === 'string') {
        // 旧的调用方式: addTask(text, priority, collaborationOptions)
        priority = priorityOrOptions;
        collaborationData = collaborationOptions;
      } else if (typeof priorityOrOptions === 'object') {
        // 新的调用方式: addTask(text, {priority, assignee, collaborators, createdBy})
        const options = priorityOrOptions;
        priority = options.priority || 'medium';
        collaborationData = {
          assignee: options.assignee,
          collaborators: options.collaborators,
          createdBy: options.createdBy,
          updatedBy: options.createdBy || options.updatedBy
        };
      }
      
      // 获取当前用户上下文
      const currentUser = this.getCurrentUserContext();
      
      // 如果没有指定创建者，使用当前用户
      if (!collaborationData.createdBy) {
        collaborationData.createdBy = currentUser.id;
        collaborationData.updatedBy = currentUser.id;
      }
      
      const task = new this.Task(text, null, priority, collaborationData);
      this.tasks.unshift(task); // 新任务添加到顶部
      
      // 更新统计
      this.appState.updateStats('create', task);
      
      this.saveToStorage();
      this.emit('taskAdded', task);
      
      // 广播到实时同步
      this.broadcastTaskChange('task_created', task);
      
      console.log('Task added:', task.id);
      return task;
    } catch (error) {
      console.error('Failed to add task:', error.message);
      return null;
    }
  }
  
  /**
   * 删除任务
   * @param {string} taskId - 任务ID
   * @returns {boolean} 是否删除成功
   */
  deleteTask(taskId) {
    const index = this.tasks.findIndex(task => task.id === taskId);
    if (index === -1) {
      console.warn(`Task not found: ${taskId}`);
      return false;
    }
    
    const deletedTask = this.tasks[index];
    this.tasks.splice(index, 1);
    
    // 更新统计
    this.appState.updateStats('delete', deletedTask);
    
    this.saveToStorage();
    this.emit('taskDeleted', deletedTask);
    
    // 广播到实时同步
    this.broadcastTaskChange('task_deleted', deletedTask);
    
    console.log('Task deleted:', taskId);
    return true;
  }
  
  /**
   * 更新任务
   * @param {string} taskId - 任务ID
   * @param {Object} updates - 更新内容
   * @returns {Task|null} 更新后的任务或null
   */
  updateTask(taskId, updates) {
    const task = this.findTaskById(taskId);
    if (!task) {
      console.warn(`Task not found: ${taskId}`);
      return null;
    }
    
    let updated = false;
    const currentUser = this.getCurrentUserContext();
    
    try {
      // 更新文本
      if (updates.text !== undefined) {
        if (task.updateText(updates.text, currentUser.id)) {
          updated = true;
        } else {
          throw new Error('Failed to update task text');
        }
      }
      
      // 更新优先级
      if (updates.priority !== undefined) {
        if (task.updatePriority(updates.priority, currentUser.id)) {
          updated = true;
        } else {
          throw new Error('Failed to update task priority');
        }
      }
      
      // 更新完成状态
      if (updates.completed !== undefined && updates.completed !== task.completed) {
        if (updates.completed) {
          task.complete(currentUser.id);
          this.appState.updateStats('complete', task);
          this.emit('taskCompleted', task);
        } else {
          task.uncomplete(currentUser.id);
        }
        updated = true;
      }
      
      if (updated) {
        this.saveToStorage();
        this.emit('taskUpdated', task);
        
        // 广播到实时同步
        this.broadcastTaskChange('task_updated', task);
        
        console.log('Task updated:', taskId);
      }
      
      return task;
    } catch (error) {
      console.error('Failed to update task:', error.message);
      return null;
    }
  }
  
  /**
   * 切换任务完成状态
   * @param {string} taskId - 任务ID
   * @returns {Task|null} 更新后的任务或null
   */
  toggleTask(taskId) {
    const task = this.findTaskById(taskId);
    if (!task) {
      console.warn(`Task not found: ${taskId}`);
      return null;
    }
    
    const currentUser = this.getCurrentUserContext();
    const wasCompleted = task.completed;
    task.toggle(currentUser.id);
    
    // 更新统计
    if (!wasCompleted && task.completed) {
      this.appState.updateStats('complete', task);
      this.emit('taskCompleted', task);
    }
    
    this.saveToStorage();
    this.emit('taskUpdated', task);
    
    // 广播到实时同步
    this.broadcastTaskChange('task_completed', task);
    
    console.log('Task toggled:', taskId, task.completed ? 'completed' : 'active');
    return task;
  }
  
  /**
   * 批量更新任务
   * @param {Array} updates - 更新列表 [{id, updates}, ...]
   * @returns {Array} 更新结果列表
   */
  batchUpdateTasks(updates) {
    if (!Array.isArray(updates)) {
      throw new Error('Updates must be an array');
    }
    
    const results = [];
    let hasChanges = false;
    
    updates.forEach(({ id, updates: taskUpdates }) => {
      try {
        const task = this.updateTask(id, taskUpdates);
        results.push({ id, success: !!task, task });
        if (task) hasChanges = true;
      } catch (error) {
        results.push({ id, success: false, error: error.message });
      }
    });
    
    if (hasChanges) {
      this.saveToStorage(true); // 立即保存批量更新
    }
    
    console.log(`Batch updated ${updates.length} tasks`);
    return results;
  }
  
  /**
   * 批量删除任务
   * @param {Array} taskIds - 任务ID数组
   * @returns {number} 删除的任务数量
   */
  batchDeleteTasks(taskIds) {
    if (!Array.isArray(taskIds)) {
      throw new Error('Task IDs must be an array');
    }
    
    let deletedCount = 0;
    const deletedTasks = [];
    
    // 从后往前删除，避免索引问题
    for (let i = this.tasks.length - 1; i >= 0; i--) {
      const task = this.tasks[i];
      if (taskIds.includes(task.id)) {
        this.tasks.splice(i, 1);
        deletedTasks.push(task);
        deletedCount++;
        
        // 更新统计
        this.appState.updateStats('delete', task);
      }
    }
    
    if (deletedCount > 0) {
      this.saveToStorage(true);
      deletedTasks.forEach(task => this.emit('taskDeleted', task));
      console.log(`Batch deleted ${deletedCount} tasks`);
    }
    
    return deletedCount;
  }
  
  /**
   * 清除所有已完成的任务
   * @returns {number} 清除的任务数量
   */
  clearCompleted() {
    const completedTasks = this.tasks.filter(task => task.completed);
    const completedIds = completedTasks.map(task => task.id);
    
    return this.batchDeleteTasks(completedIds);
  }
  
  /**
   * 根据ID查找任务
   * @param {string} taskId - 任务ID
   * @returns {Task|null} 找到的任务或null
   */
  findTaskById(taskId) {
    return this.tasks.find(task => task.id === taskId) || null;
  }
  
  /**
   * 获取过滤后的任务列表
   * @param {string} filter - 过滤类型 ('all', 'active', 'completed')
   * @returns {Task[]} 过滤后的任务数组
   */
  getFilteredTasks(filter = this.appState.filter) {
    switch (filter) {
      case 'active':
        return this.tasks.filter(task => !task.completed);
      case 'completed':
        return this.tasks.filter(task => task.completed);
      case 'all':
      default:
        return this.tasks;
    }
  }
  
  /**
   * 搜索任务
   * @param {string} query - 搜索关键词
   * @param {Object} options - 搜索选项
   * @returns {Task[]} 匹配的任务数组
   */
  searchTasks(query, options = {}) {
    if (!query || typeof query !== 'string') {
      return [];
    }
    
    const {
      caseSensitive = false,
      includeCompleted = true,
      exactMatch = false
    } = options;
    
    const searchTerm = caseSensitive ? query : query.toLowerCase();
    
    return this.tasks.filter(task => {
      if (!includeCompleted && task.completed) {
        return false;
      }
      
      const taskText = caseSensitive ? task.text : task.text.toLowerCase();
      
      if (exactMatch) {
        return taskText === searchTerm;
      } else {
        return taskText.includes(searchTerm);
      }
    });
  }
  
  /**
   * 高级搜索和筛选任务
   * @param {Object} searchFilters - 搜索和筛选条件
   * @returns {Object} 包含结果和统计信息的对象
   */
  advancedSearchAndFilter(searchFilters = {}) {
    const {
      query = '',
      statusFilter = 'all', // all, active, completed
      priorityFilters = [], // array of priority values
      dateRange = null, // {start: Date, end: Date} or preset string
      assigneeFilter = null, // user ID
      collaboratorsFilter = [], // array of user IDs
      sortBy = 'created_desc', // sorting option
      caseSensitive = false,
      exactMatch = false,
      includeCompleted = true
    } = searchFilters;
    
    let filteredTasks = [...this.tasks];
    const searchStats = {
      totalTasks: this.tasks.length,
      matchedTasks: 0,
      filtersApplied: [],
      searchPerformed: false
    };
    
    // 文本搜索
    if (query && query.trim()) {
      searchStats.searchPerformed = true;
      searchStats.filtersApplied.push(`搜索: "${query}"`);
      
      const searchTerm = caseSensitive ? query.trim() : query.trim().toLowerCase();
      
      filteredTasks = filteredTasks.filter(task => {
        const taskText = caseSensitive ? task.text : task.text.toLowerCase();
        
        if (exactMatch) {
          return taskText === searchTerm;
        } else {
          // 支持模糊搜索和关键词匹配
          return this._fuzzyTextMatch(taskText, searchTerm);
        }
      });
    }
    
    // 状态筛选
    if (statusFilter && statusFilter !== 'all') {
      searchStats.filtersApplied.push(`状态: ${this._getStatusDisplayName(statusFilter)}`);
      
      switch (statusFilter) {
        case 'active':
          filteredTasks = filteredTasks.filter(task => !task.completed);
          break;
        case 'completed':
          filteredTasks = filteredTasks.filter(task => task.completed);
          break;
      }
    }
    
    // 优先级筛选
    if (priorityFilters && priorityFilters.length > 0) {
      searchStats.filtersApplied.push(`优先级: ${priorityFilters.map(p => this._getPriorityDisplayName(p)).join(', ')}`);
      filteredTasks = filteredTasks.filter(task => priorityFilters.includes(task.priority));
    }
    
    // 日期范围筛选
    if (dateRange) {
      const { startDate, endDate } = this._parseDateRange(dateRange);
      if (startDate || endDate) {
        searchStats.filtersApplied.push(`日期: ${this._getDateRangeDisplayName(dateRange, startDate, endDate)}`);
        filteredTasks = filteredTasks.filter(task => this._isTaskInDateRange(task, startDate, endDate));
      }
    }
    
    // 分配者筛选
    if (assigneeFilter) {
      searchStats.filtersApplied.push(`分配给: ${assigneeFilter}`);
      filteredTasks = filteredTasks.filter(task => task.isAssignedTo(assigneeFilter));
    }
    
    // 协作者筛选
    if (collaboratorsFilter && collaboratorsFilter.length > 0) {
      searchStats.filtersApplied.push(`协作者: ${collaboratorsFilter.join(', ')}`);
      filteredTasks = filteredTasks.filter(task => 
        collaboratorsFilter.some(userId => task.isCollaborator(userId))
      );
    }
    
    // 排序
    const sortedTasks = this._sortTasks(filteredTasks, sortBy);
    searchStats.matchedTasks = sortedTasks.length;
    
    return {
      tasks: sortedTasks,
      stats: searchStats,
      hasFilters: searchStats.filtersApplied.length > 0,
      query: query.trim()
    };
  }
  
  /**
   * 模糊文本匹配
   * @param {string} taskText - 任务文本
   * @param {string} searchTerm - 搜索词
   * @returns {boolean} 是否匹配
   */
  _fuzzyTextMatch(taskText, searchTerm) {
    // 简单的关键词匹配
    const keywords = searchTerm.split(/\s+/).filter(word => word.length > 0);
    
    return keywords.every(keyword => {
      // 直接包含匹配
      if (taskText.includes(keyword)) {
        return true;
      }
      
      // 简单的模糊匹配（允许1个字符差异）
      if (keyword.length > 3) {
        return this._levenshteinDistance(keyword, taskText) <= Math.floor(keyword.length / 3);
      }
      
      return false;
    });
  }
  
  /**
   * 计算编辑距离（用于模糊匹配）
   * @param {string} str1 - 字符串1
   * @param {string} str2 - 字符串2
   * @returns {number} 编辑距离
   */
  _levenshteinDistance(str1, str2) {
    const matrix = Array(str2.length + 1).fill(null).map(() => Array(str1.length + 1).fill(null));
    
    for (let i = 0; i <= str1.length; i++) {
      matrix[0][i] = i;
    }
    
    for (let j = 0; j <= str2.length; j++) {
      matrix[j][0] = j;
    }
    
    for (let j = 1; j <= str2.length; j++) {
      for (let i = 1; i <= str1.length; i++) {
        const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
        matrix[j][i] = Math.min(
          matrix[j][i - 1] + 1,     // deletion
          matrix[j - 1][i] + 1,     // insertion
          matrix[j - 1][i - 1] + cost // substitution
        );
      }
    }
    
    return matrix[str2.length][str1.length];
  }
  
  /**
   * 解析日期范围
   * @param {string|Object} dateRange - 日期范围
   * @returns {Object} 开始和结束日期
   */
  _parseDateRange(dateRange) {
    if (typeof dateRange === 'object' && dateRange.start && dateRange.end) {
      return {
        startDate: new Date(dateRange.start),
        endDate: new Date(dateRange.end)
      };
    }
    
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    switch (dateRange) {
      case 'today':
        return {
          startDate: today,
          endDate: new Date(today.getTime() + 24 * 60 * 60 * 1000)
        };
        
      case 'yesterday':
        const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
        return {
          startDate: yesterday,
          endDate: today
        };
        
      case 'week':
        const weekStart = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
        return {
          startDate: weekStart,
          endDate: new Date(today.getTime() + 24 * 60 * 60 * 1000)
        };
        
      case 'month':
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        return {
          startDate: monthStart,
          endDate: new Date(today.getTime() + 24 * 60 * 60 * 1000)
        };
        
      default:
        return { startDate: null, endDate: null };
    }
  }
  
  /**
   * 检查任务是否在日期范围内
   * @param {Task} task - 任务对象
   * @param {Date} startDate - 开始日期
   * @param {Date} endDate - 结束日期
   * @returns {boolean} 是否在范围内
   */
  _isTaskInDateRange(task, startDate, endDate) {
    const taskDate = new Date(task.createdAt);
    
    if (startDate && taskDate < startDate) {
      return false;
    }
    
    if (endDate && taskDate >= endDate) {
      return false;
    }
    
    return true;
  }
  
  /**
   * 任务排序
   * @param {Task[]} tasks - 任务数组
   * @param {string} sortBy - 排序方式
   * @returns {Task[]} 排序后的任务数组
   */
  _sortTasks(tasks, sortBy) {
    const sortedTasks = [...tasks];
    
    switch (sortBy) {
      case 'created_asc':
        return sortedTasks.sort((a, b) => a.createdAt - b.createdAt);
        
      case 'created_desc':
        return sortedTasks.sort((a, b) => b.createdAt - a.createdAt);
        
      case 'updated_asc':
        return sortedTasks.sort((a, b) => a.updatedAt - b.updatedAt);
        
      case 'updated_desc':
        return sortedTasks.sort((a, b) => b.updatedAt - a.updatedAt);
        
      case 'priority_asc':
        return sortedTasks.sort((a, b) => a.getPriorityWeight() - b.getPriorityWeight());
        
      case 'priority_desc':
        return sortedTasks.sort((a, b) => b.getPriorityWeight() - a.getPriorityWeight());
        
      case 'alpha_asc':
        return sortedTasks.sort((a, b) => a.text.localeCompare(b.text));
        
      case 'alpha_desc':
        return sortedTasks.sort((a, b) => b.text.localeCompare(a.text));
        
      case 'completion_asc':
        return sortedTasks.sort((a, b) => {
          if (a.completed === b.completed) {
            return b.createdAt - a.createdAt; // 同状态按创建时间倒序
          }
          return a.completed ? 1 : -1; // 未完成的在前
        });
        
      case 'completion_desc':
        return sortedTasks.sort((a, b) => {
          if (a.completed === b.completed) {
            return b.createdAt - a.createdAt;
          }
          return b.completed ? 1 : -1; // 已完成的在前
        });
        
      default:
        return sortedTasks;
    }
  }
  
  /**
   * 获取状态显示名称
   * @param {string} status - 状态值
   * @returns {string} 显示名称
   */
  _getStatusDisplayName(status) {
    const statusMap = {
      all: '全部',
      active: '待完成',
      completed: '已完成'
    };
    return statusMap[status] || status;
  }
  
  /**
   * 获取优先级显示名称
   * @param {string} priority - 优先级值
   * @returns {string} 显示名称
   */
  _getPriorityDisplayName(priority) {
    const priorityMap = {
      urgent: '紧急',
      high: '重要',
      medium: '普通',
      low: '较低'
    };
    return priorityMap[priority] || priority;
  }
  
  /**
   * 获取日期范围显示名称
   * @param {string|Object} dateRange - 日期范围
   * @param {Date} startDate - 开始日期
   * @param {Date} endDate - 结束日期
   * @returns {string} 显示名称
   */
  _getDateRangeDisplayName(dateRange, startDate, endDate) {
    if (typeof dateRange === 'string') {
      const rangeMap = {
        today: '今天',
        yesterday: '昨天',
        week: '本周',
        month: '本月'
      };
      return rangeMap[dateRange] || dateRange;
    }
    
    if (startDate && endDate) {
      return `${startDate.toLocaleDateString()} - ${endDate.toLocaleDateString()}`;
    } else if (startDate) {
      return `从 ${startDate.toLocaleDateString()}`;
    } else if (endDate) {
      return `到 ${endDate.toLocaleDateString()}`;
    }
    
    return '自定义日期';
  }
  
  /**
   * 获取搜索建议
   * @param {string} query - 搜索查询
   * @param {number} limit - 建议数量限制
   * @returns {Array} 搜索建议数组
   */
  getSearchSuggestions(query, limit = 5) {
    if (!query || query.trim().length < 2) {
      return [];
    }
    
    const searchTerm = query.trim().toLowerCase();
    const suggestions = new Set();
    
    // 从现有任务中提取关键词
    this.tasks.forEach(task => {
      const words = task.text.toLowerCase().split(/\s+/);
      words.forEach(word => {
        if (word.length >= 2 && word.includes(searchTerm)) {
          suggestions.add(word);
        }
      });
      
      // 如果任务文本包含搜索词，添加整个任务文本
      if (task.text.toLowerCase().includes(searchTerm)) {
        suggestions.add(task.text);
      }
    });
    
    return Array.from(suggestions).slice(0, limit);
  }
  
  /**
   * 获取热门搜索标签
   * @returns {Array} 热门标签数组
   */
  getPopularSearchTags() {
    const wordFrequency = {};
    const stopWords = new Set(['的', '了', '和', '是', '在', '有', '我', '你', '他', '她', '它']);
    
    // 统计词频
    this.tasks.forEach(task => {
      const words = task.text.split(/[\s\u4e00-\u9fff]+/).filter(word => 
        word.length >= 2 && !stopWords.has(word)
      );
      
      words.forEach(word => {
        const normalizedWord = word.toLowerCase();
        wordFrequency[normalizedWord] = (wordFrequency[normalizedWord] || 0) + 1;
      });
    });
    
    // 按频率排序，返回前10个
    return Object.entries(wordFrequency)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10)
      .map(([word, frequency]) => ({ word, frequency }));
  }
  
  /**
   * 分配任务给用户
   * @param {string} taskId - 任务ID
   * @param {string} userId - 用户ID
   * @param {string} updatedBy - 更新者ID
   * @returns {Task|null} 更新后的任务或null
   */
  assignTask(taskId, userId, updatedBy = 'anonymous') {
    const task = this.findTaskById(taskId);
    if (!task) {
      console.warn(`Task not found: ${taskId}`);
      return null;
    }
    
    if (task.assignTo(userId, updatedBy)) {
      this.saveToStorage();
      this.emit('taskUpdated', task);
      console.log(`Task ${taskId} assigned to ${userId}`);
      return task;
    }
    
    return null;
  }
  
  /**
   * 取消任务分配
   * @param {string} taskId - 任务ID
   * @param {string} updatedBy - 更新者ID
   * @returns {Task|null} 更新后的任务或null
   */
  unassignTask(taskId, updatedBy = 'anonymous') {
    const task = this.findTaskById(taskId);
    if (!task) {
      console.warn(`Task not found: ${taskId}`);
      return null;
    }
    
    if (task.unassign(updatedBy)) {
      this.saveToStorage();
      this.emit('taskUpdated', task);
      console.log(`Task ${taskId} unassigned`);
      return task;
    }
    
    return null;
  }
  
  /**
   * 添加协作者到任务
   * @param {string} taskId - 任务ID
   * @param {string} userId - 用户ID
   * @param {string} updatedBy - 更新者ID
   * @returns {Task|null} 更新后的任务或null
   */
  addCollaboratorToTask(taskId, userId, updatedBy = 'anonymous') {
    const task = this.findTaskById(taskId);
    if (!task) {
      console.warn(`Task not found: ${taskId}`);
      return null;
    }
    
    if (task.addCollaborator(userId, updatedBy)) {
      this.saveToStorage();
      this.emit('taskUpdated', task);
      console.log(`Collaborator ${userId} added to task ${taskId}`);
      return task;
    }
    
    return null;
  }
  
  /**
   * 从任务移除协作者
   * @param {string} taskId - 任务ID
   * @param {string} userId - 用户ID
   * @param {string} updatedBy - 更新者ID
   * @returns {Task|null} 更新后的任务或null
   */
  removeCollaboratorFromTask(taskId, userId, updatedBy = 'anonymous') {
    const task = this.findTaskById(taskId);
    if (!task) {
      console.warn(`Task not found: ${taskId}`);
      return null;
    }
    
    if (task.removeCollaborator(userId, updatedBy)) {
      this.saveToStorage();
      this.emit('taskUpdated', task);
      console.log(`Collaborator ${userId} removed from task ${taskId}`);
      return task;
    }
    
    return null;
  }
  
  /**
   * 获取用户分配的任务
   * @param {string} userId - 用户ID
   * @returns {Task[]} 分配给该用户的任务数组
   */
  getTasksAssignedTo(userId) {
    return this.tasks.filter(task => task.isAssignedTo(userId));
  }
  
  /**
   * 获取用户参与协作的任务
   * @param {string} userId - 用户ID
   * @returns {Task[]} 用户作为协作者的任务数组
   */
  getTasksWithCollaborator(userId) {
    return this.tasks.filter(task => task.isCollaborator(userId));
  }
  
  /**
   * 获取用户有权访问的所有任务
   * @param {string} userId - 用户ID
   * @returns {Task[]} 用户有权访问的任务数组
   */
  getTasksForUser(userId) {
    return this.tasks.filter(task => task.hasAccess(userId));
  }
  
  /**
   * 按优先级获取任务
   * @param {string} priority - 优先级 ('urgent', 'high', 'medium', 'low')
   * @returns {Task[]} 指定优先级的任务数组
   */
  getTasksByPriority(priority) {
    return this.tasks.filter(task => task.priority === priority);
  }
  
  /**
   * 获取按优先级排序的任务
   * @param {string} order - 排序顺序 ('asc', 'desc')
   * @returns {Task[]} 排序后的任务数组
   */
  getTasksSortedByPriority(order = 'desc') {
    const sortedTasks = [...this.tasks].sort((a, b) => {
      const weightA = a.getPriorityWeight();
      const weightB = b.getPriorityWeight();
      return order === 'asc' ? weightA - weightB : weightB - weightA;
    });
    
    return sortedTasks;
  }
  
  /**
   * 删除任务 (removeTask的别名，符合API规范)
   * @param {string} taskId - 任务ID
   * @returns {boolean} 是否删除成功
   */
  removeTask(taskId) {
    return this.deleteTask(taskId);
  }

  /**
   * 获取所有任务
   * @returns {Task[]} 所有任务数组
   */
  getAllTasks() {
    return [...this.tasks];
  }

  /**
   * 按状态获取任务 (getTasksByStatus的标准实现)
   * @param {string} status - 任务状态 ('active', 'completed', 'all')
   * @returns {Task[]} 过滤后的任务数组
   */
  getTasksByStatus(status) {
    return this.getFilteredTasks(status);
  }

  /**
   * 获取活跃任务 (App.js兼容方法)
   * @returns {Task[]} 活跃任务数组
   */
  getActiveTasks() {
    return this.getFilteredTasks('active');
  }

  /**
   * 获取已完成任务 (App.js兼容方法)  
   * @returns {Task[]} 已完成任务数组
   */
  getCompletedTasks() {
    return this.getFilteredTasks('completed');
  }

  /**
   * 获取任务统计信息 (getTaskStats的标准实现)
   * @returns {Object} 统计信息
   */
  getTaskStats() {
    return this.getStats();
  }

  /**
   * 获取任务统计信息
   * @returns {Object} 统计信息
   */
  getStats() {
    const activeTasks = this.getFilteredTasks('active');
    const completedTasks = this.getFilteredTasks('completed');
    const usage = this.appState.getUsageStats(this.tasks);
    
    return {
      ...usage,
      active: activeTasks.length,
      completed: completedTasks.length,
      storage: this.storage.getStorageInfo()
    };
  }
  
  /**
   * 设置过滤器
   * @param {string} filter - 过滤器类型
   * @returns {boolean} 设置是否成功
   */
  setFilter(filter) {
    if (this.appState.setFilter(filter)) {
      this.saveToStorage();
      return true;
    }
    return false;
  }
  
  /**
   * 获取当前过滤器
   * @returns {string} 当前过滤器
   */
  getFilter() {
    return this.appState.filter;
  }
  
  /**
   * 导出所有数据
   * @param {Object} options - 导出选项
   * @returns {Object} 导出的数据
   */
  exportData(options = {}) {
    const {
      includeCompleted = true,
      includeSettings = true,
      includeStats = true,
      format = 'json'
    } = options;
    
    try {
      let tasks = this.tasks;
      if (!includeCompleted) {
        tasks = tasks.filter(task => !task.completed);
      }
      
      const exportData = {
        version: '1.0',
        timestamp: Date.now(),
        format: format,
        tasks: tasks.map(task => task.toJSON())
      };
      
      if (includeSettings || includeStats) {
        const appStateData = this.appState.toJSON();
        
        if (includeSettings) {
          exportData.settings = appStateData.settings;
        }
        
        if (includeStats) {
          exportData.stats = appStateData.stats;
          exportData.filter = appStateData.filter;
        }
      }
      
      this.emit('dataExported', exportData);
      console.log(`Exported ${tasks.length} tasks`);
      
      return exportData;
    } catch (error) {
      console.error('Failed to export data:', error);
      throw error;
    }
  }
  
  /**
   * 导入数据
   * @param {Object} importData - 要导入的数据
   * @param {Object} options - 导入选项
   * @returns {Object} 导入结果
   */
  importData(importData, options = {}) {
    const {
      merge = false,      // 是否合并现有数据
      validate = true,    // 是否验证数据
      backup = true       // 是否在导入前创建备份
    } = options;
    
    try {
      if (!importData || typeof importData !== 'object') {
        throw new Error('Invalid import data format');
      }
      
      // 创建备份
      if (backup) {
        const backupData = this.exportData();
        // 这里可以保存备份到特殊的键
        this.storage.set('import_backup', backupData);
      }
      
      let newTasks = [];
      let stats = {
        imported: 0,
        failed: 0,
        duplicates: 0
      };
      
      // 处理任务数据
      if (importData.tasks && Array.isArray(importData.tasks)) {
        const validation = this.Task.validateTasks(importData.tasks);
        
        if (validate && !validation.valid) {
          console.warn('Import validation warnings:', validation.errors);
        }
        
        newTasks = validation.validTasks;
        stats.failed = validation.invalidCount;
        
        if (merge) {
          // 合并模式：检查重复任务
          const existingIds = new Set(this.tasks.map(task => task.id));
          const uniqueNewTasks = newTasks.filter(task => {
            if (existingIds.has(task.id)) {
              stats.duplicates++;
              return false;
            }
            return true;
          });
          
          this.tasks = [...this.tasks, ...uniqueNewTasks];
          stats.imported = uniqueNewTasks.length;
        } else {
          // 替换模式：完全替换现有任务
          this.tasks = newTasks;
          stats.imported = newTasks.length;
        }
      }
      
      // 处理应用状态数据
      if (importData.settings || importData.stats || importData.filter) {
        try {
          if (importData.settings) {
            this.appState.updateSettings(importData.settings);
          }
          
          if (importData.stats) {
            Object.assign(this.appState.stats, importData.stats);
          }
          
          if (importData.filter) {
            this.appState.setFilter(importData.filter);
          }
        } catch (error) {
          console.warn('Failed to import some app state data:', error.message);
        }
      }
      
      // 保存导入的数据
      this.saveToStorage(true);
      
      this.emit('dataImported', { data: importData, stats });
      console.log(`Import completed:`, stats);
      
      return {
        success: true,
        stats
      };
      
    } catch (error) {
      console.error('Failed to import data:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }
  
  /**
   * 数据完整性检查
   * @returns {Object} 检查结果
   */
  validateIntegrity() {
    const issues = [];
    
    try {
      // 检查任务数据完整性
      this.tasks.forEach((task, index) => {
        try {
          if (!task.id) {
            issues.push(`Task at index ${index} has no ID`);
          }
          if (!task.text || task.text.trim().length === 0) {
            issues.push(`Task at index ${index} has empty text`);
          }
          if (typeof task.completed !== 'boolean') {
            issues.push(`Task at index ${index} has invalid completed status`);
          }
          if (typeof task.createdAt !== 'number' || task.createdAt <= 0) {
            issues.push(`Task at index ${index} has invalid createdAt timestamp`);
          }
          if (task.completed && task.completedAt === null) {
            issues.push(`Task at index ${index} is completed but has no completedAt timestamp`);
          }
        } catch (error) {
          issues.push(`Task at index ${index} validation failed: ${error.message}`);
        }
      });
      
      // 检查ID唯一性
      const ids = this.tasks.map(task => task.id);
      const uniqueIds = new Set(ids);
      if (ids.length !== uniqueIds.size) {
        issues.push('Duplicate task IDs found');
      }
      
      // 检查应用状态
      if (!this.AppState.isValidFilter(this.appState.filter)) {
        issues.push(`Invalid filter value: ${this.appState.filter}`);
      }
      
    } catch (error) {
      issues.push(`Integrity check failed: ${error.message}`);
    }
    
    return {
      valid: issues.length === 0,
      issues,
      taskCount: this.tasks.length,
      checkedAt: Date.now()
    };
  }
  
  /**
   * 修复数据完整性问题
   * @returns {Object} 修复结果
   */
  repairIntegrity() {
    const before = this.validateIntegrity();
    let repaired = 0;
    
    try {
      // 修复任务数据
      this.tasks = this.tasks.filter((task, index) => {
        try {
          // 修复缺少的ID
          if (!task.id) {
            task.id = task.generateId ? task.generateId() : `repaired_${Date.now()}_${index}`;
            repaired++;
          }
          
          // 修复空文本
          if (!task.text || task.text.trim().length === 0) {
            task.text = `未命名任务 ${index + 1}`;
            repaired++;
          }
          
          // 修复布尔值
          if (typeof task.completed !== 'boolean') {
            task.completed = false;
            repaired++;
          }
          
          // 修复时间戳
          if (typeof task.createdAt !== 'number' || task.createdAt <= 0) {
            task.createdAt = Date.now() - (index * 1000); // 错开时间
            repaired++;
          }
          
          // 修复完成时间戳
          if (task.completed && task.completedAt === null) {
            task.completedAt = task.createdAt + 60000; // 假设1分钟后完成
            repaired++;
          }
          
          return true;
        } catch (error) {
          console.warn(`Failed to repair task at index ${index}, removing it:`, error);
          repaired++;
          return false;
        }
      });
      
      // 处理重复ID
      const idCount = {};
      this.tasks.forEach(task => {
        idCount[task.id] = (idCount[task.id] || 0) + 1;
      });
      
      const duplicateIds = Object.keys(idCount).filter(id => idCount[id] > 1);
      if (duplicateIds.length > 0) {
        this.tasks.forEach(task => {
          if (duplicateIds.includes(task.id)) {
            task.id = task.generateId ? task.generateId() : `repaired_${Date.now()}_${Math.random()}`;
            repaired++;
          }
        });
      }
      
      // 修复过滤器
      if (!this.AppState.isValidFilter(this.appState.filter)) {
        this.appState.filter = 'all';
        repaired++;
      }
      
      if (repaired > 0) {
        this.saveToStorage(true);
      }
      
      const after = this.validateIntegrity();
      
      console.log(`Integrity repair completed: ${repaired} issues fixed`);
      
      return {
        success: true,
        repaired,
        before: before.issues.length,
        after: after.issues.length,
        remainingIssues: after.issues
      };
      
    } catch (error) {
      console.error('Failed to repair integrity:', error);
      return {
        success: false,
        error: error.message,
        repaired
      };
    }
  }
  
  /**
   * 设置云同步事件监听器
   */
  setupCloudSyncListeners() {
    if (!this.storage.onSync) return;
    
    this.storage.onSync('syncStarted', (data) => {
      this.emit('cloudSyncStarted', data);
    });
    
    this.storage.onSync('syncCompleted', (data) => {
      // 云同步完成后重新加载数据
      this.loadFromStorage().then(() => {
        this.emit('cloudSyncCompleted', data);
      });
    });
    
    this.storage.onSync('syncFailed', (data) => {
      this.emit('cloudSyncFailed', data);
    });
    
    this.storage.onSync('conflictDetected', (data) => {
      this.emit('conflictDetected', data);
    });
  }
  
  /**
   * 处理认证状态变化
   */
  async handleAuthenticationStateChange() {
    if (!window.TodoAuth) return;
    
    const authManager = window.TodoAuth.authManager;
    if (!authManager) return;
    
    const user = authManager.getCurrentUser();
    
    // 如果用户刚从匿名模式切换到认证模式，处理数据迁移
    if (user && !user.isAnonymous && authManager.getAnonymousDataBackup()) {
      await this.migrateAnonymousData();
    }
    
    // 监听认证状态变化
    authManager.addEventListener('userSignedIn', async () => {
      await this.handleUserSignIn();
    });
    
    authManager.addEventListener('userSignedOut', () => {
      this.handleUserSignOut();
    });
    
    // 设置实时同步集成
    this.setupRealtimeIntegration();
  }
  
  /**
   * 处理用户登录
   */
  async handleUserSignIn() {
    try {
      // 触发云端数据同步
      if (this.isCloudSyncEnabled && this.storage.sync) {
        await this.storage.sync('download'); // 先下载云端数据
        await this.loadFromStorage(); // 重新加载数据
      }
    } catch (error) {
      console.error('Failed to sync data after user sign in:', error);
    }
  }
  
  /**
   * 处理用户登出
   */
  handleUserSignOut() {
    // 用户登出后，云同步功能会自动停用
    // 数据将继续保存在本地存储中
    console.log('User signed out, cloud sync disabled');
    
    // 同时停用实时同步
    this.handleRealtimeDisconnected();
  }
  
  /**
   * 迁移匿名用户数据到认证用户账户
   */
  async migrateAnonymousData() {
    if (!window.TodoAuth) return;
    
    const authManager = window.TodoAuth.authManager;
    const anonymousBackup = authManager.getAnonymousDataBackup();
    
    if (!anonymousBackup) {
      console.log('No anonymous data to migrate');
      return;
    }
    
    try {
      console.log('Starting anonymous data migration...');
      
      // 将匿名数据导入到当前账户
      const importResult = this.importData({
        tasks: anonymousBackup.tasks,
        settings: anonymousBackup.appState?.settings,
        stats: anonymousBackup.appState?.stats
      }, {
        merge: true, // 合并现有数据
        validate: true
      });
      
      if (importResult.success) {
        console.log('Anonymous data migrated successfully:', importResult.stats);
        
        // 清除匿名数据备份
        authManager.clearAnonymousDataBackup();
        
        // 触发云端同步
        if (this.isCloudSyncEnabled && this.storage.sync) {
          await this.storage.sync('upload');
        }
      } else {
        console.error('Anonymous data migration failed:', importResult.error);
      }
    } catch (error) {
      console.error('Error during anonymous data migration:', error);
    }
  }
  
  /**
   * 手动触发云同步
   * @param {string} direction - 同步方向 ('upload', 'download', 'bidirectional')
   * @returns {Promise<Object>} 同步结果
   */
  async triggerCloudSync(direction = 'bidirectional') {
    if (!this.isCloudSyncEnabled || !this.storage.sync) {
      throw new Error('Cloud sync is not available');
    }
    
    try {
      const result = await this.storage.sync(direction);
      
      // 同步完成后重新加载数据
      if (direction === 'download' || direction === 'bidirectional') {
        await this.loadFromStorage();
      }
      
      return result;
    } catch (error) {
      console.error('Manual cloud sync failed:', error);
      throw error;
    }
  }
  
  /**
   * 获取云同步状态
   * @returns {Object} 同步状态信息
   */
  getCloudSyncStatus() {
    if (!this.isCloudSyncEnabled || !this.storage.getSyncStatus) {
      return {
        enabled: false,
        available: false
      };
    }
    
    return {
      enabled: true,
      ...this.storage.getSyncStatus()
    };
  }
  
  /**
   * 设置云同步模式
   * @param {string} mode - 同步模式
   */
  setCloudSyncMode(mode) {
    if (this.isCloudSyncEnabled && this.storage.setSyncMode) {
      this.storage.setSyncMode(mode);
    }
  }
  
  /**
   * 获取当前用户上下文（用于协作功能）
   */
  getCurrentUserContext() {
    if (!window.TodoAuth) return { id: 'anonymous', isAnonymous: true };
    
    const user = window.TodoAuth.authManager.getCurrentUser();
    return user ? {
      id: user.id,
      email: user.email,
      displayName: user.getDisplayName(),
      isAnonymous: user.isAnonymous
    } : { id: 'anonymous', isAnonymous: true };
  }
  
  /**
   * 设置实时同步集成
   */
  setupRealtimeIntegration() {
    // 检查实时同步模块是否可用
    if (!window.TodoRealtime) {
      console.log('Realtime module not available, skipping realtime integration');
      return;
    }
    
    const realtimeManager = window.TodoRealtime.realtimeManager;
    
    // 监听实时事件
    realtimeManager.addEventListener('taskCreated', (data) => {
      this.handleRealtimeTaskCreated(data);
    });
    
    realtimeManager.addEventListener('taskUpdated', (data) => {
      this.handleRealtimeTaskUpdated(data);
    });
    
    realtimeManager.addEventListener('taskDeleted', (data) => {
      this.handleRealtimeTaskDeleted(data);
    });
    
    realtimeManager.addEventListener('connectionStatusChanged', (data) => {
      this.handleRealtimeConnectionChanged(data);
    });
    
    realtimeManager.addEventListener('syncConflict', (data) => {
      this.handleRealtimeSyncConflict(data);
    });
    
    console.log('Realtime integration setup completed');
  }
  
  /**
   * 处理远程任务创建
   */
  handleRealtimeTaskCreated(data) {
    if (!data.isRemote) return; // 只处理远程事件
    
    try {
      const taskData = data.task;
      const task = new this.Task(taskData);
      
      // 添加到本地任务列表（不触发保存，避免循环）
      this.tasks.push(task);
      
      // 触发UI更新事件
      this.emitEvent('realtimeTaskReceived', {
        type: 'created',
        task: task,
        isRemote: true
      });
      
      console.log('Realtime task created received:', task.id);
      
    } catch (error) {
      console.error('Failed to handle realtime task created:', error);
    }
  }
  
  /**
   * 处理远程任务更新
   */
  handleRealtimeTaskUpdated(data) {
    if (!data.isRemote) return; // 只处理远程事件
    
    try {
      const taskData = data.task;
      const existingTaskIndex = this.tasks.findIndex(t => t.id === taskData.id);
      
      if (existingTaskIndex !== -1) {
        // 更新现有任务
        const updatedTask = new this.Task(taskData);
        this.tasks[existingTaskIndex] = updatedTask;
        
        // 触发UI更新事件
        this.emitEvent('realtimeTaskReceived', {
          type: 'updated',
          task: updatedTask,
          oldTask: data.oldTask,
          isRemote: true
        });
        
        console.log('Realtime task updated received:', updatedTask.id);
      } else {
        console.warn('Received update for unknown task:', taskData.id);
      }
      
    } catch (error) {
      console.error('Failed to handle realtime task updated:', error);
    }
  }
  
  /**
   * 处理远程任务删除
   */
  handleRealtimeTaskDeleted(data) {
    if (!data.isRemote) return; // 只处理远程事件
    
    try {
      const taskData = data.task;
      const taskIndex = this.tasks.findIndex(t => t.id === taskData.id);
      
      if (taskIndex !== -1) {
        // 从本地列表删除
        const deletedTask = this.tasks.splice(taskIndex, 1)[0];
        
        // 触发UI更新事件
        this.emitEvent('realtimeTaskReceived', {
          type: 'deleted',
          task: deletedTask,
          isRemote: true
        });
        
        console.log('Realtime task deleted received:', deletedTask.id);
      } else {
        console.warn('Received delete for unknown task:', taskData.id);
      }
      
    } catch (error) {
      console.error('Failed to handle realtime task deleted:', error);
    }
  }
  
  /**
   * 处理实时连接状态变化
   */
  handleRealtimeConnectionChanged(data) {
    const isConnected = data.status === 'connected';
    
    if (isConnected) {
      this.emitEvent('realtimeConnected', data);
      console.log('Realtime sync connected');
    } else {
      this.emitEvent('realtimeDisconnected', data);
      console.log('Realtime sync disconnected:', data.status);
    }
  }
  
  /**
   * 处理实时同步冲突
   */
  handleRealtimeSyncConflict(data) {
    // 转发冲突事件给UI层处理
    this.emitEvent('conflictDetected', {
      type: 'realtime_conflict',
      conflict: data.conflict,
      resolve: data.resolve
    });
    
    console.log('Realtime sync conflict detected:', data.conflict);
  }
  
  /**
   * 处理实时连接断开
   */
  handleRealtimeDisconnected() {
    // 清理实时同步相关状态
    console.log('Realtime sync disconnected');
  }
  
  /**
   * 广播任务变更到实时同步
   */
  broadcastTaskChange(eventType, task) {
    if (!window.TodoRealtime) return;
    
    const realtimeManager = window.TodoRealtime.realtimeManager;
    if (realtimeManager.isConnected()) {
      // 异步广播，不阻塞主要操作
      setTimeout(() => {
        realtimeManager.broadcastTaskChange(eventType, task);
      }, 0);
    }
  }
  
  /**
   * 清理任务管理器资源
   */
  cleanup() {
    // 清理自动保存定时器
    if (this.autoSaveTimer) {
      clearTimeout(this.autoSaveTimer);
      this.autoSaveTimer = null;
    }
    
    // 清理事件监听器
    this.eventListeners = {
      taskAdded: [],
      taskUpdated: [],
      taskDeleted: [],
      taskCompleted: [],
      dataLoaded: [],
      dataExported: [],
      dataImported: [],
      cloudSyncStarted: [],
      cloudSyncCompleted: [],
      cloudSyncFailed: [],
      conflictDetected: []
    };
    
    // 最后保存一次数据
    try {
      this.saveToStorage(true);
    } catch (error) {
      console.warn('Failed to save data during cleanup:', error);
    }
    
    // 清理任务数组和状态
    this.tasks = [];
    this.appState = null;
    this.isInitialized = false;
    
    console.log('TaskManager cleaned up');
  }
}

// 导出到全局对象
window.TodoTaskManager = {
  TaskManager
};
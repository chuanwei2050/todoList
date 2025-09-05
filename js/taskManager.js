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
    
    const { storageManager } = window.TodoStorage;
    const { Task, AppState } = window.TodoModels;
    
    this.storage = storageManager;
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
      dataImported: []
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
      this.isInitialized = true;
      this.emit('dataLoaded', { tasks: this.tasks, appState: this.appState });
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
      // 加载任务数据
      const tasksData = this.storage.get('tasks', []);
      const validation = this.Task.validateTasks(tasksData);
      
      if (!validation.valid) {
        console.warn('Some tasks failed validation:', validation.errors);
      }
      
      this.tasks = validation.validTasks;
      
      // 加载应用状态
      const appStateData = this.storage.get('app_state', {});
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
      
      const task = new this.Task(text, null, priority, collaborationData);
      this.tasks.unshift(task); // 新任务添加到顶部
      
      // 更新统计
      this.appState.updateStats('create', task);
      
      this.saveToStorage();
      this.emit('taskAdded', task);
      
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
    
    try {
      // 更新文本
      if (updates.text !== undefined) {
        if (task.updateText(updates.text)) {
          updated = true;
        } else {
          throw new Error('Failed to update task text');
        }
      }
      
      // 更新优先级
      if (updates.priority !== undefined) {
        if (task.updatePriority(updates.priority)) {
          updated = true;
        } else {
          throw new Error('Failed to update task priority');
        }
      }
      
      // 更新完成状态
      if (updates.completed !== undefined && updates.completed !== task.completed) {
        if (updates.completed) {
          task.complete();
          this.appState.updateStats('complete', task);
          this.emit('taskCompleted', task);
        } else {
          task.uncomplete();
        }
        updated = true;
      }
      
      if (updated) {
        this.saveToStorage();
        this.emit('taskUpdated', task);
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
    
    const wasCompleted = task.completed;
    task.toggle();
    
    // 更新统计
    if (!wasCompleted && task.completed) {
      this.appState.updateStats('complete', task);
      this.emit('taskCompleted', task);
    }
    
    this.saveToStorage();
    this.emit('taskUpdated', task);
    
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
      dataImported: []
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
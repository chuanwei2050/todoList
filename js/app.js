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

  /**
   * 任务数据模型类
   */
  class Task {
    constructor(text, id = null) {
      this.id = id || generateTaskId();
      this.text = sanitizeTaskText(text);
      this.completed = false;
      this.createdAt = getCurrentTimestamp();
      this.completedAt = null;
    }
    
    /**
     * 标记任务为完成
     */
    complete() {
      this.completed = true;
      this.completedAt = getCurrentTimestamp();
    }
    
    /**
     * 标记任务为未完成
     */
    uncomplete() {
      this.completed = false;
      this.completedAt = null;
    }
    
    /**
     * 更新任务文本
     * @param {string} newText - 新文本
     */
    updateText(newText) {
      const cleanText = sanitizeTaskText(newText);
      if (isValidTaskText(cleanText)) {
        this.text = cleanText;
        return true;
      }
      return false;
    }
    
    /**
     * 转换为普通对象用于存储
     * @returns {Object} 普通对象
     */
    toJSON() {
      return {
        id: this.id,
        text: this.text,
        completed: this.completed,
        createdAt: this.createdAt,
        completedAt: this.completedAt
      };
    }
    
    /**
     * 从普通对象创建Task实例
     * @param {Object} data - 任务数据
     * @returns {Task} Task实例
     */
    static fromJSON(data) {
      const task = new Task(data.text, data.id);
      task.completed = data.completed || false;
      task.createdAt = data.createdAt || getCurrentTimestamp();
      task.completedAt = data.completedAt || null;
      return task;
    }
  }

  /**
   * 任务管理器类 - 负责数据管理和持久化
   */
  class TaskManager {
    constructor() {
      this.tasks = [];
      this.filter = FILTER_TYPES.ALL;
      this.storageAvailable = isStorageAvailable();
      
      // 如果存储不可用，显示警告
      if (!this.storageAvailable) {
        console.warn('LocalStorage is not available. Data will not persist between sessions.');
      }
      
      this.loadFromStorage();
    }
    
    /**
     * 从存储加载数据
     */
    loadFromStorage() {
      if (!this.storageAvailable) return;
      
      const tasksData = getFromStorage(STORAGE_KEYS.TASKS, []);
      const appState = getFromStorage(STORAGE_KEYS.APP_STATE, {});
      
      // 恢复任务数据
      this.tasks = tasksData.map(taskData => {
        try {
          return Task.fromJSON(taskData);
        } catch (error) {
          console.warn('Failed to restore task:', taskData, error);
          return null;
        }
      }).filter(task => task !== null);
      
      // 恢复应用状态
      this.filter = appState.filter || FILTER_TYPES.ALL;
      
      console.log(`Loaded ${this.tasks.length} tasks from storage`);
    }
    
    /**
     * 保存数据到存储
     */
    saveToStorage() {
      if (!this.storageAvailable) return false;
      
      const tasksData = this.tasks.map(task => task.toJSON());
      const appState = {
        filter: this.filter,
        lastUpdated: getCurrentTimestamp()
      };
      
      const tasksSaved = saveToStorage(STORAGE_KEYS.TASKS, tasksData);
      const stateSaved = saveToStorage(STORAGE_KEYS.APP_STATE, appState);
      
      return tasksSaved && stateSaved;
    }
    
    /**
     * 添加新任务
     * @param {string} text - 任务文本
     * @returns {Task|null} 创建的任务或null
     */
    addTask(text) {
      if (!isValidTaskText(text)) {
        showErrorMessage('任务内容不能为空且不能超过200个字符');
        return null;
      }
      
      const task = new Task(text);
      this.tasks.unshift(task); // 新任务添加到顶部
      this.saveToStorage();
      
      console.log('Task added:', task.toJSON());
      return task;
    }
    
    /**
     * 删除任务
     * @param {string} taskId - 任务ID
     * @returns {boolean} 是否删除成功
     */
    deleteTask(taskId) {
      const initialLength = this.tasks.length;
      this.tasks = removeById(this.tasks, taskId);
      
      if (this.tasks.length < initialLength) {
        this.saveToStorage();
        console.log('Task deleted:', taskId);
        return true;
      }
      
      return false;
    }
    
    /**
     * 切换任务完成状态
     * @param {string} taskId - 任务ID
     * @returns {Task|null} 更新后的任务或null
     */
    toggleTask(taskId) {
      const task = findById(this.tasks, taskId);
      if (!task) return null;
      
      if (task.completed) {
        task.uncomplete();
      } else {
        task.complete();
      }
      
      this.saveToStorage();
      console.log('Task toggled:', task.toJSON());
      return task;
    }
    
    /**
     * 更新任务文本
     * @param {string} taskId - 任务ID
     * @param {string} newText - 新文本
     * @returns {Task|null} 更新后的任务或null
     */
    updateTask(taskId, newText) {
      const task = findById(this.tasks, taskId);
      if (!task) return null;
      
      if (task.updateText(newText)) {
        this.saveToStorage();
        console.log('Task updated:', task.toJSON());
        return task;
      }
      
      showErrorMessage('任务内容不能为空且不能超过200个字符');
      return null;
    }
    
    /**
     * 清除所有已完成的任务
     * @returns {number} 清除的任务数量
     */
    clearCompleted() {
      const initialLength = this.tasks.length;
      this.tasks = this.tasks.filter(task => !task.completed);
      
      const clearedCount = initialLength - this.tasks.length;
      if (clearedCount > 0) {
        this.saveToStorage();
        console.log(`Cleared ${clearedCount} completed tasks`);
      }
      
      return clearedCount;
    }
    
    /**
     * 获取过滤后的任务列表
     * @param {string} filter - 过滤类型
     * @returns {Task[]} 过滤后的任务数组
     */
    getFilteredTasks(filter = this.filter) {
      switch (filter) {
        case FILTER_TYPES.ACTIVE:
          return this.tasks.filter(task => !task.completed);
        case FILTER_TYPES.COMPLETED:
          return this.tasks.filter(task => task.completed);
        case FILTER_TYPES.ALL:
        default:
          return this.tasks;
      }
    }
    
    /**
     * 获取活跃任务
     * @returns {Task[]} 活跃任务数组
     */
    getActiveTasks() {
      return this.tasks.filter(task => !task.completed);
    }
    
    /**
     * 获取已完成任务
     * @returns {Task[]} 已完成任务数组
     */
    getCompletedTasks() {
      return this.tasks.filter(task => task.completed);
    }
    
    /**
     * 获取任务统计信息
     * @returns {Object} 统计信息
     */
    getStats() {
      const activeTasks = this.getActiveTasks();
      const completedTasks = this.getCompletedTasks();
      
      return {
        total: this.tasks.length,
        active: activeTasks.length,
        completed: completedTasks.length,
        completionRate: this.tasks.length > 0 ? 
          Math.round((completedTasks.length / this.tasks.length) * 100) : 0
      };
    }
  }

  /**
   * 应用程序主类 - 负责UI管理和用户交互
   */
  class TodoApp {
    constructor() {
      this.taskManager = new TaskManager();
      this.currentEditingTask = null;
      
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
        completedTasksDetails: $('#completedTasksDetails')
      };
      
      // 检查必要元素是否存在
      const missingElements = Object.entries(this.elements)
        .filter(([key, element]) => !element)
        .map(([key]) => key);
      
      if (missingElements.length > 0) {
        console.error('Missing DOM elements:', missingElements);
        return;
      }
      
      this.bindEvents();
      this.render();
      
      // 自动聚焦输入框
      this.elements.taskInput.focus();
      
      console.log('TodoApp initialized successfully');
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
      });
    }
    
    /**
     * 处理添加任务
     */
    handleAddTask() {
      const text = this.elements.taskInput.value.trim();
      if (!text) return;
      
      const task = this.taskManager.addTask(text);
      if (task) {
        this.elements.taskInput.value = '';
        this.render();
        
        // 重新聚焦输入框
        this.elements.taskInput.focus();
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
        this.render();
      }
    }
    
    /**
     * 处理删除任务
     * @param {string} taskId - 任务ID
     */
    handleDeleteTask(taskId) {
      if (this.taskManager.deleteTask(taskId)) {
        this.render();
      }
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
      this.elements.activeTaskList.innerHTML = '';
      
      activeTasks.forEach(task => {
        const taskElement = this.createTaskElement(task, false);
        this.elements.activeTaskList.appendChild(taskElement);
      });
    }
    
    /**
     * 渲染已完成任务列表
     */
    renderCompletedTasks() {
      const completedTasks = this.taskManager.getCompletedTasks();
      this.elements.completedTaskList.innerHTML = '';
      
      completedTasks.forEach(task => {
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
    createTaskElement(task, isCompleted = false) {
      // 这里创建基本的任务元素结构
      // 完整的任务元素创建逻辑将在后续的任务中实现
      const li = createElement('li', {
        className: `task-item ${isCompleted ? 'completed' : ''}`,
        dataset: { taskId: task.id }
      });
      
      // 基本的任务显示
      li.innerHTML = `
        <div class="task-content">
          <label class="task-checkbox-label">
            <input type="checkbox" class="task-checkbox" ${isCompleted ? 'checked' : ''}>
            <span class="task-text">${this.escapeHtml(task.text)}</span>
          </label>
          <div class="task-actions">
            <button class="task-delete-btn" aria-label="删除任务">×</button>
          </div>
        </div>
        <div class="task-meta">
          <span class="task-time">${formatDateTime(isCompleted ? task.completedAt : task.createdAt)}</span>
        </div>
      `;
      
      // 绑定事件
      const checkbox = li.querySelector('.task-checkbox');
      const deleteBtn = li.querySelector('.task-delete-btn');
      
      checkbox.addEventListener('change', () => {
        this.handleToggleTask(task.id);
      });
      
      deleteBtn.addEventListener('click', () => {
        this.handleDeleteTask(task.id);
      });
      
      return li;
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
  }

  // 初始化应用
  safeExecute(() => {
    window.todoApp = new TodoApp();
  }, () => {
    console.error('Failed to initialize TodoApp');
    showErrorMessage('应用初始化失败，请刷新页面重试');
  });
});
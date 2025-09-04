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
      this.bindMobileEvents();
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
      
      const task = this.taskManager.addTask(text);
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
            this.render();
          }
        }, 300);
      } else {
        // 如果找不到元素，直接删除
        if (this.taskManager.deleteTask(taskId)) {
          this.render();
        }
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
      const li = createElement('li', {
        className: `task-item ${isCompleted ? 'completed' : ''}`,
        dataset: { taskId: task.id }
      });
      
      // 增强的任务显示结构，支持滑动操作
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
        <div class="task-swipe-actions">
          <button class="swipe-delete-btn" aria-label="删除任务">🗑️</button>
        </div>
      `;
      
      // 绑定基本事件
      const checkbox = li.querySelector('.task-checkbox');
      const deleteBtn = li.querySelector('.task-delete-btn');
      const swipeDeleteBtn = li.querySelector('.swipe-delete-btn');
      
      checkbox.addEventListener('change', () => {
        this.handleToggleTask(task.id);
      });
      
      deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.handleDeleteTask(task.id);
      });
      
      swipeDeleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.handleDeleteTask(task.id);
      });
      
      // 绑定触摸事件
      this.bindTouchEvents(li, task.id);
      
      return li;
    }
    
    /**
     * 绑定触摸事件
     * @param {Element} element - 任务元素
     * @param {string} taskId - 任务ID
     */
    bindTouchEvents(element, taskId) {
      let touchStartX = 0;
      let touchStartY = 0;
      let touchStartTime = 0;
      let isSwipeActive = false;
      let longPressTimer = null;
      
      // 触摸开始
      element.addEventListener('touchstart', (e) => {
        const touch = e.touches[0];
        touchStartX = touch.clientX;
        touchStartY = touch.clientY;
        touchStartTime = Date.now();
        isSwipeActive = false;
        
        // 长按定时器
        longPressTimer = setTimeout(() => {
          if (!isSwipeActive) {
            element.classList.add('long-press');
            // 触觉反馈 (iOS)
            if ('vibrate' in navigator) {
              navigator.vibrate(50);
            }
          }
        }, 500);
      });
      
      // 触摸移动
      element.addEventListener('touchmove', (e) => {
        if (!touchStartX) return;
        
        const touch = e.touches[0];
        const deltaX = touch.clientX - touchStartX;
        const deltaY = touch.clientY - touchStartY;
        
        // 判断是否为水平滑动
        if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 10) {
          isSwipeActive = true;
          clearTimeout(longPressTimer);
          element.classList.remove('long-press');
          
          // 防止页面滚动
          e.preventDefault();
          
          // 添加滑动状态
          element.classList.add('swiping');
          
          // 限制滑动距离
          const maxSwipe = 80;
          const boundedDelta = Math.max(-maxSwipe, Math.min(maxSwipe, deltaX));
          
          if (boundedDelta < -20) {
            element.classList.add('swipe-left');
            element.classList.remove('swipe-right');
          } else if (boundedDelta > 20) {
            element.classList.add('swipe-right');
            element.classList.remove('swipe-left');
          } else {
            element.classList.remove('swipe-left', 'swipe-right');
          }
          
          // 应用变换
          element.style.transform = `translateX(${boundedDelta}px)`;
        }
      });
      
      // 触摸结束
      element.addEventListener('touchend', (e) => {
        clearTimeout(longPressTimer);
        element.classList.remove('long-press', 'swiping');
        
        if (isSwipeActive) {
          const touch = e.changedTouches[0];
          const deltaX = touch.clientX - touchStartX;
          const touchDuration = Date.now() - touchStartTime;
          
          // 判断滑动操作
          if (Math.abs(deltaX) > 40 || (Math.abs(deltaX) > 20 && touchDuration < 300)) {
            if (deltaX < -40) {
              // 左滑删除
              this.handleSwipeDelete(element, taskId);
            } else {
              // 右滑完成/取消完成
              this.handleToggleTask(taskId);
              this.resetSwipeState(element);
            }
          } else {
            // 未达到滑动阈值，重置状态
            this.resetSwipeState(element);
          }
        }
        
        // 重置状态
        touchStartX = 0;
        touchStartY = 0;
        touchStartTime = 0;
        isSwipeActive = false;
      });
      
      // 触摸取消
      element.addEventListener('touchcancel', () => {
        clearTimeout(longPressTimer);
        element.classList.remove('long-press', 'swiping');
        this.resetSwipeState(element);
        
        touchStartX = 0;
        touchStartY = 0;
        touchStartTime = 0;
        isSwipeActive = false;
      });
    }
    
    /**
     * 处理滑动删除
     * @param {Element} element - 任务元素
     * @param {string} taskId - 任务ID
     */
    handleSwipeDelete(element, taskId) {
      // 添加删除动画
      element.style.transform = 'translateX(-100%)';
      element.style.opacity = '0';
      element.style.transition = 'all var(--duration-normal) var(--ease-out)';
      
      // 延迟删除以显示动画
      setTimeout(() => {
        this.handleDeleteTask(taskId);
      }, 300);
    }
    
    /**
     * 重置滑动状态
     * @param {Element} element - 任务元素
     */
    resetSwipeState(element) {
      element.classList.remove('swipe-left', 'swipe-right');
      element.style.transform = '';
      element.style.transition = '';
      element.style.opacity = '';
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
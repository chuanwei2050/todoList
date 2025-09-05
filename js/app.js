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
      this.setupTouchFeedback();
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
      
      // 清理旧的任务元素和触摸处理器
      this.cleanupTaskList(this.elements.activeTaskList);
      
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
      
      // 清理旧的任务元素和触摸处理器
      this.cleanupTaskList(this.elements.completedTaskList);
      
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
      
      // 绑定增强的触摸事件
      this.bindEnhancedTouchEvents(li, task.id);
      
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
  }

  // 初始化应用
  safeExecute(() => {
    window.todoApp = new TodoApp();
  }, () => {
    console.error('Failed to initialize TodoApp');
    showErrorMessage('应用初始化失败，请刷新页面重试');
  });
});
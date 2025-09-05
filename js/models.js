/**
 * 数据模型定义模块
 * 定义Task和AppState数据模型，提供数据验证和转换功能
 */

/**
 * 任务数据模型类
 */
class Task {
  constructor(text, id = null, priority = 'medium', collaborationData = {}) {
    // 验证输入参数
    if (!text || typeof text !== 'string') {
      throw new Error('Task text is required and must be a string');
    }
    
    const cleanText = this.sanitizeText(text);
    if (!this.isValidText(cleanText)) {
      throw new Error('Task text is invalid or too long');
    }

    if (!Task.isValidPriority(priority)) {
      throw new Error('Priority must be one of: urgent, high, medium, low');
    }
    
    this.id = id || this.generateId();
    this.text = cleanText;
    this.completed = false;
    this.priority = priority;
    this.createdAt = Date.now();
    this.completedAt = null;
    
    // v2.0 协作字段
    this.assignee = collaborationData.assignee || null;  // 分配给的用户ID
    this.collaborators = Array.isArray(collaborationData.collaborators) 
      ? [...collaborationData.collaborators] 
      : []; // 协作者用户ID数组
    this.createdBy = collaborationData.createdBy || 'anonymous'; // 创建者ID
    this.updatedBy = collaborationData.updatedBy || 'anonymous'; // 最后更新者ID
    this.updatedAt = Date.now(); // 最后更新时间
    
    // 升级版本号用于数据迁移
    this.version = '2.0';
    
    // 冻结对象防止意外修改关键属性
    Object.defineProperty(this, 'id', {
      writable: false,
      configurable: false
    });
    Object.defineProperty(this, 'createdAt', {
      writable: false,
      configurable: false
    });
    Object.defineProperty(this, 'version', {
      writable: false,
      configurable: false
    });
  }
  
  /**
   * 生成唯一任务ID
   * @returns {string} 唯一ID
   */
  generateId() {
    // 使用更强的ID生成策略
    const timestamp = Date.now().toString(36);
    const randomPart = Math.random().toString(36).substring(2, 15);
    const counterPart = (Task._counter = (Task._counter || 0) + 1).toString(36);
    
    return `task_${timestamp}_${randomPart}_${counterPart}`;
  }
  
  /**
   * 验证优先级
   * @param {string} priority - 优先级
   * @returns {boolean} 是否有效
   */
  static isValidPriority(priority) {
    const validPriorities = ['urgent', 'high', 'medium', 'low'];
    return validPriorities.includes(priority);
  }

  /**
   * 验证任务文本
   * @param {string} text - 文本内容
   * @returns {boolean} 是否有效
   */
  isValidText(text) {
    if (typeof text !== 'string') return false;
    const trimmed = text.trim();
    return trimmed.length > 0 && trimmed.length <= 200;
  }
  
  /**
   * 清理任务文本
   * @param {string} text - 原始文本
   * @returns {string} 清理后的文本
   */
  sanitizeText(text) {
    if (typeof text !== 'string') return '';
    
    // 清理多余的空白字符
    return text
      .trim()
      .replace(/\s+/g, ' ') // 将多个空白字符替换为单个空格
      .substring(0, 200); // 截断到最大长度
  }
  
  /**
   * 标记任务为完成
   * @param {string} updatedBy - 更新者ID
   */
  complete(updatedBy = 'anonymous') {
    if (this.completed) return this;
    
    this.completed = true;
    this.completedAt = Date.now();
    this.updatedBy = updatedBy;
    this.updatedAt = Date.now();
    return this;
  }
  
  /**
   * 标记任务为未完成
   * @param {string} updatedBy - 更新者ID
   */
  uncomplete(updatedBy = 'anonymous') {
    if (!this.completed) return this;
    
    this.completed = false;
    this.completedAt = null;
    this.updatedBy = updatedBy;
    this.updatedAt = Date.now();
    return this;
  }
  
  /**
   * 切换完成状态
   * @param {string} updatedBy - 更新者ID
   */
  toggle(updatedBy = 'anonymous') {
    return this.completed ? this.uncomplete(updatedBy) : this.complete(updatedBy);
  }
  
  /**
   * 更新任务文本
   * @param {string} newText - 新文本
   * @param {string} updatedBy - 更新者ID
   * @returns {boolean} 是否更新成功
   */
  updateText(newText, updatedBy = 'anonymous') {
    const cleanText = this.sanitizeText(newText);
    if (this.isValidText(cleanText)) {
      this.text = cleanText;
      this.updatedBy = updatedBy;
      this.updatedAt = Date.now();
      return true;
    }
    return false;
  }

  /**
   * 更新任务优先级
   * @param {string} newPriority - 新优先级
   * @param {string} updatedBy - 更新者ID
   * @returns {boolean} 是否更新成功
   */
  updatePriority(newPriority, updatedBy = 'anonymous') {
    if (Task.isValidPriority(newPriority)) {
      this.priority = newPriority;
      this.updatedBy = updatedBy;
      this.updatedAt = Date.now();
      return true;
    }
    return false;
  }
  
  /**
   * 检查任务是否过期（对于有截止时间的任务）
   * @returns {boolean} 是否过期
   */
  isOverdue() {
    // 当前版本没有截止时间功能，返回false
    // 为未来扩展预留
    return false;
  }
  
  /**
   * 获取任务持续时间（从创建到完成）
   * @returns {number|null} 持续时间（毫秒）或null
   */
  getDuration() {
    if (!this.completed || !this.completedAt) {
      return null;
    }
    
    return this.completedAt - this.createdAt;
  }
  
  /**
   * 获取任务的可读描述
   * @returns {string} 描述
   */
  getDescription() {
    const status = this.completed ? '已完成' : '进行中';
    const duration = this.getDuration();
    const durationText = duration ? ` (耗时: ${this.formatDuration(duration)})` : '';
    
    return `[${status}] ${this.text}${durationText}`;
  }
  
  /**
   * 格式化持续时间
   * @param {number} duration - 毫秒数
   * @returns {string} 格式化后的时间
   */
  formatDuration(duration) {
    const seconds = Math.floor(duration / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);
    
    if (days > 0) return `${days}天`;
    if (hours > 0) return `${hours}小时`;
    if (minutes > 0) return `${minutes}分钟`;
    return `${seconds}秒`;
  }
  
  /**
   * 分配任务给用户
   * @param {string} userId - 用户ID
   * @param {string} updatedBy - 更新者ID
   * @returns {boolean} 是否分配成功
   */
  assignTo(userId, updatedBy = 'anonymous') {
    if (!userId || typeof userId !== 'string') {
      return false;
    }
    
    this.assignee = userId;
    this.updatedBy = updatedBy;
    this.updatedAt = Date.now();
    return true;
  }
  
  /**
   * 取消任务分配
   * @param {string} updatedBy - 更新者ID  
   * @returns {boolean} 是否取消成功
   */
  unassign(updatedBy = 'anonymous') {
    this.assignee = null;
    this.updatedBy = updatedBy;
    this.updatedAt = Date.now();
    return true;
  }
  
  /**
   * 添加协作者
   * @param {string} userId - 用户ID
   * @param {string} updatedBy - 更新者ID
   * @returns {boolean} 是否添加成功
   */
  addCollaborator(userId, updatedBy = 'anonymous') {
    if (!userId || typeof userId !== 'string') {
      return false;
    }
    
    if (this.collaborators.includes(userId)) {
      return false; // 已存在
    }
    
    this.collaborators.push(userId);
    this.updatedBy = updatedBy;
    this.updatedAt = Date.now();
    return true;
  }
  
  /**
   * 移除协作者
   * @param {string} userId - 用户ID
   * @param {string} updatedBy - 更新者ID
   * @returns {boolean} 是否移除成功
   */
  removeCollaborator(userId, updatedBy = 'anonymous') {
    const index = this.collaborators.indexOf(userId);
    if (index === -1) {
      return false; // 不存在
    }
    
    this.collaborators.splice(index, 1);
    this.updatedBy = updatedBy;
    this.updatedAt = Date.now();
    return true;
  }
  
  /**
   * 检查是否分配给特定用户
   * @param {string} userId - 用户ID
   * @returns {boolean} 是否分配给该用户
   */
  isAssignedTo(userId) {
    return this.assignee === userId;
  }
  
  /**
   * 检查用户是否为协作者
   * @param {string} userId - 用户ID
   * @returns {boolean} 是否为协作者
   */
  isCollaborator(userId) {
    return this.collaborators.includes(userId);
  }
  
  /**
   * 检查用户是否有访问权限（创建者、分配者或协作者）
   * @param {string} userId - 用户ID
   * @returns {boolean} 是否有权限
   */
  hasAccess(userId) {
    return this.createdBy === userId || 
           this.assignee === userId || 
           this.collaborators.includes(userId);
  }
  
  /**
   * 获取任务的优先级权重（用于排序）
   * @returns {number} 权重值，数字越大优先级越高
   */
  getPriorityWeight() {
    const priorityWeights = {
      'urgent': 4,
      'high': 3,
      'medium': 2,
      'low': 1
    };
    return priorityWeights[this.priority] || 0;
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
      priority: this.priority,
      createdAt: this.createdAt,
      completedAt: this.completedAt,
      version: this.version,
      // v2.0 协作字段
      assignee: this.assignee,
      collaborators: [...this.collaborators],
      createdBy: this.createdBy,
      updatedBy: this.updatedBy,
      updatedAt: this.updatedAt
    };
  }
  
  /**
   * 创建任务的深拷贝
   * @returns {Task} 新的任务实例
   */
  clone() {
    const cloned = Task.fromJSON(this.toJSON());
    return cloned;
  }
  
  /**
   * 从普通对象创建Task实例
   * @param {Object} data - 任务数据
   * @returns {Task} Task实例
   */
  static fromJSON(data) {
    if (!data || typeof data !== 'object') {
      throw new Error('Invalid task data: must be an object');
    }
    
    // 必需字段检查
    const requiredFields = ['text'];
    for (const field of requiredFields) {
      if (!(field in data)) {
        throw new Error(`Missing required field: ${field}`);
      }
    }
    
    // 检测版本并处理数据迁移
    const isV1Data = !data.version || data.version === '1.0';
    
    // 创建协作数据对象，处理v1→v2迁移
    const collaborationData = {};
    if (!isV1Data) {
      // v2.0 数据，直接使用
      collaborationData.assignee = data.assignee || null;
      collaborationData.collaborators = Array.isArray(data.collaborators) ? data.collaborators : [];
      collaborationData.createdBy = data.createdBy || 'anonymous';
      collaborationData.updatedBy = data.updatedBy || 'anonymous';
    } else {
      // v1.0 数据迁移：设置默认值
      collaborationData.assignee = null;
      collaborationData.collaborators = [];
      collaborationData.createdBy = 'legacy';
      collaborationData.updatedBy = 'legacy';
    }
    
    // 创建新实例 (如果没有priority字段，使用默认值)
    const priority = data.priority && Task.isValidPriority(data.priority) ? data.priority : 'medium';
    const task = new Task(data.text, data.id, priority, collaborationData);
    
    // 恢复状态
    if (typeof data.completed === 'boolean') {
      task.completed = data.completed;
    }
    
    // 恢复创建时间（如果提供的话）
    if (typeof data.createdAt === 'number' && data.createdAt > 0 && data.createdAt !== task.createdAt) {
      // 先删除属性再重新定义
      delete task.createdAt;
      Object.defineProperty(task, 'createdAt', {
        value: data.createdAt,
        writable: false,
        configurable: false
      });
    }
    
    if (typeof data.completedAt === 'number' && data.completedAt > 0) {
      task.completedAt = data.completedAt;
    } else if (data.completedAt === null) {
      task.completedAt = null;
    }
    
    // 恢复updatedAt时间（如果是v2数据的话）
    if (!isV1Data && typeof data.updatedAt === 'number' && data.updatedAt > 0) {
      task.updatedAt = data.updatedAt;
    }
    
    return task;
  }
  
  /**
   * 批量验证任务数组
   * @param {Array} tasks - 任务数组
   * @returns {Array} 验证结果数组
   */
  static validateTasks(tasks) {
    if (!Array.isArray(tasks)) {
      return { valid: false, errors: ['Tasks must be an array'] };
    }
    
    const errors = [];
    const validTasks = [];
    
    tasks.forEach((taskData, index) => {
      try {
        const task = Task.fromJSON(taskData);
        validTasks.push(task);
      } catch (error) {
        errors.push(`Task ${index}: ${error.message}`);
      }
    });
    
    return {
      valid: errors.length === 0,
      errors,
      validTasks,
      invalidCount: errors.length
    };
  }
}

/**
 * 应用状态数据模型类
 */
class AppState {
  constructor() {
    this.filter = 'all'; // all, active, completed
    this.lastUpdated = Date.now();
    this.version = '1.0';
    this.settings = {
      theme: 'auto', // auto, light, dark
      language: 'zh-CN',
      autoSave: true,
      showCompletedTasks: true
    };
    
    // 统计信息
    this.stats = {
      totalTasksCreated: 0,
      totalTasksCompleted: 0,
      totalTasksDeleted: 0,
      lastTaskCreatedAt: null,
      lastTaskCompletedAt: null
    };
    
    // 冻结版本号
    Object.defineProperty(this, 'version', {
      writable: false,
      configurable: false
    });
  }
  
  /**
   * 验证过滤器类型
   * @param {string} filter - 过滤器
   * @returns {boolean} 是否有效
   */
  static isValidFilter(filter) {
    const validFilters = ['all', 'active', 'completed'];
    return validFilters.includes(filter);
  }
  
  /**
   * 设置过滤器
   * @param {string} filter - 过滤器类型
   * @returns {boolean} 设置是否成功
   */
  setFilter(filter) {
    if (AppState.isValidFilter(filter)) {
      this.filter = filter;
      this.lastUpdated = Date.now();
      return true;
    }
    return false;
  }
  
  /**
   * 更新设置
   * @param {Object} newSettings - 新设置
   * @returns {boolean} 更新是否成功
   */
  updateSettings(newSettings) {
    if (!newSettings || typeof newSettings !== 'object') {
      return false;
    }
    
    try {
      // 验证设置字段
      if (newSettings.theme && !['auto', 'light', 'dark'].includes(newSettings.theme)) {
        throw new Error('Invalid theme value');
      }
      
      if (newSettings.language && typeof newSettings.language !== 'string') {
        throw new Error('Invalid language value');
      }
      
      if (newSettings.autoSave !== undefined && typeof newSettings.autoSave !== 'boolean') {
        throw new Error('Invalid autoSave value');
      }
      
      if (newSettings.showCompletedTasks !== undefined && typeof newSettings.showCompletedTasks !== 'boolean') {
        throw new Error('Invalid showCompletedTasks value');
      }
      
      // 合并设置
      Object.assign(this.settings, newSettings);
      this.lastUpdated = Date.now();
      return true;
    } catch (error) {
      console.error('Failed to update settings:', error.message);
      return false;
    }
  }
  
  /**
   * 更新统计信息
   * @param {string} action - 动作类型 (create, complete, delete)
   * @param {Task} task - 相关任务（可选）
   */
  updateStats(action, task = null) {
    const now = Date.now();
    
    switch (action) {
      case 'create':
        this.stats.totalTasksCreated++;
        this.stats.lastTaskCreatedAt = now;
        break;
      case 'complete':
        this.stats.totalTasksCompleted++;
        this.stats.lastTaskCompletedAt = now;
        break;
      case 'delete':
        this.stats.totalTasksDeleted++;
        break;
    }
    
    this.lastUpdated = now;
  }
  
  /**
   * 获取使用时长统计
   * @param {Array} tasks - 当前所有任务
   * @returns {Object} 统计信息
   */
  getUsageStats(tasks = []) {
    const now = Date.now();
    const activeTasks = tasks.filter(task => !task.completed);
    const completedTasks = tasks.filter(task => task.completed);
    
    // 计算完成率
    const completionRate = tasks.length > 0 ? 
      Math.round((completedTasks.length / tasks.length) * 100) : 0;
    
    // 计算平均完成时间
    const completedWithDuration = completedTasks.filter(task => task.getDuration() !== null);
    const averageCompletionTime = completedWithDuration.length > 0 ?
      completedWithDuration.reduce((sum, task) => sum + task.getDuration(), 0) / completedWithDuration.length : 0;
    
    return {
      totalTasks: tasks.length,
      activeTasks: activeTasks.length,
      completedTasks: completedTasks.length,
      completionRate,
      averageCompletionTime: Math.round(averageCompletionTime),
      totalTasksCreated: this.stats.totalTasksCreated,
      totalTasksCompleted: this.stats.totalTasksCompleted,
      totalTasksDeleted: this.stats.totalTasksDeleted
    };
  }
  
  /**
   * 转换为普通对象用于存储
   * @returns {Object} 普通对象
   */
  toJSON() {
    return {
      filter: this.filter,
      lastUpdated: this.lastUpdated,
      version: this.version,
      settings: { ...this.settings },
      stats: { ...this.stats }
    };
  }
  
  /**
   * 从普通对象创建AppState实例
   * @param {Object} data - 状态数据
   * @returns {AppState} AppState实例
   */
  static fromJSON(data) {
    if (!data || typeof data !== 'object') {
      throw new Error('Invalid app state data: must be an object');
    }
    
    const appState = new AppState();
    
    // 恢复过滤器
    if (data.filter && AppState.isValidFilter(data.filter)) {
      appState.filter = data.filter;
    }
    
    // 恢复时间戳
    if (typeof data.lastUpdated === 'number' && data.lastUpdated > 0) {
      appState.lastUpdated = data.lastUpdated;
    }
    
    // 恢复设置
    if (data.settings && typeof data.settings === 'object') {
      try {
        appState.updateSettings(data.settings);
      } catch (error) {
        console.warn('Failed to restore some settings:', error.message);
      }
    }
    
    // 恢复统计信息
    if (data.stats && typeof data.stats === 'object') {
      Object.assign(appState.stats, data.stats);
    }
    
    return appState;
  }
  
  /**
   * 重置统计信息
   */
  resetStats() {
    this.stats = {
      totalTasksCreated: 0,
      totalTasksCompleted: 0,
      totalTasksDeleted: 0,
      lastTaskCreatedAt: null,
      lastTaskCompletedAt: null
    };
    this.lastUpdated = Date.now();
  }
}

// 导出到全局对象
window.TodoModels = {
  Task,
  AppState
};
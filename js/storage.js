/**
 * 高级LocalStorage封装模块
 * 提供数据验证、错误恢复、数据备份等功能
 */

/**
 * 存储管理类 - 封装LocalStorage操作，提供数据完整性保障
 */
class StorageManager {
  constructor() {
    this.isAvailable = this.checkStorageAvailability();
    this.prefix = 'todolist_';
    this.backupPrefix = 'todolist_backup_';
    this.maxRetries = 3;
    this.compressionThreshold = 1000; // 超过1KB的数据进行压缩标记
    
    if (!this.isAvailable) {
      console.warn('LocalStorage not available, using memory storage as fallback');
      this.memoryStorage = new Map();
      this.maxMemoryItems = 1000; // 内存存储项目数限制
      this.memoryCleanupInterval = null;
      this.setupMemoryCleanup();
    }
  }
  
  /**
   * 检查LocalStorage是否可用
   * @returns {boolean} 是否可用
   */
  checkStorageAvailability() {
    try {
      const testKey = '__storage_availability_test__';
      const testValue = 'test';
      localStorage.setItem(testKey, testValue);
      
      if (localStorage.getItem(testKey) !== testValue) {
        throw new Error('Storage read test failed');
      }
      
      localStorage.removeItem(testKey);
      return true;
    } catch (error) {
      console.warn('LocalStorage availability check failed:', error.message);
      return false;
    }
  }
  
  /**
   * 生成完整的存储键名
   * @param {string} key - 原始键名
   * @returns {string} 完整键名
   */
  getFullKey(key) {
    return this.prefix + key;
  }
  
  /**
   * 生成备份键名
   * @param {string} key - 原始键名
   * @returns {string} 备份键名
   */
  getBackupKey(key) {
    return this.backupPrefix + key;
  }
  
  /**
   * 验证数据结构
   * @param {string} key - 存储键
   * @param {*} value - 数据值
   * @returns {boolean} 验证结果
   */
  validateData(key, value) {
    try {
      // 基本类型检查
      if (value === undefined) {
        throw new Error('Value cannot be undefined');
      }
      
      // 根据键名进行特定验证
      if (key === 'tasks') {
        return this.validateTasksData(value);
      } else if (key === 'app_state') {
        return this.validateAppStateData(value);
      }
      
      // 其他数据的基本验证
      const serialized = JSON.stringify(value);
      if (serialized.length > 10 * 1024 * 1024) { // 10MB限制
        throw new Error('Data size exceeds 10MB limit');
      }
      
      return true;
    } catch (error) {
      console.error(`Data validation failed for key "${key}":`, error.message);
      return false;
    }
  }
  
  /**
   * 验证任务数据格式
   * @param {Array} tasks - 任务数组
   * @returns {boolean} 验证结果
   */
  validateTasksData(tasks) {
    if (!Array.isArray(tasks)) {
      throw new Error('Tasks must be an array');
    }
    
    for (let i = 0; i < tasks.length; i++) {
      const task = tasks[i];
      if (!task || typeof task !== 'object') {
        throw new Error(`Task at index ${i} is not an object`);
      }
      
      // 检测数据版本
      const isV1Data = !task.version || task.version === '1.0';
      const isV2Data = task.version === '2.0';
      
      // 必需字段检查
      const requiredFields = ['id', 'text', 'completed', 'createdAt'];
      for (const field of requiredFields) {
        if (!(field in task)) {
          throw new Error(`Task at index ${i} missing required field: ${field}`);
        }
      }
      
      // 字段类型检查
      if (typeof task.id !== 'string' || task.id.length === 0) {
        throw new Error(`Task at index ${i} has invalid id`);
      }
      if (typeof task.text !== 'string' || task.text.length === 0) {
        throw new Error(`Task at index ${i} has invalid text`);
      }
      if (typeof task.completed !== 'boolean') {
        throw new Error(`Task at index ${i} has invalid completed status`);
      }
      if (typeof task.createdAt !== 'number' || task.createdAt <= 0) {
        throw new Error(`Task at index ${i} has invalid createdAt timestamp`);
      }
      if (task.completedAt !== null && (typeof task.completedAt !== 'number' || task.completedAt <= 0)) {
        throw new Error(`Task at index ${i} has invalid completedAt timestamp`);
      }
      
      // 验证priority字段
      if (task.priority !== undefined) {
        const validPriorities = isV2Data ? ['urgent', 'high', 'medium', 'low'] : ['high', 'medium', 'low'];
        if (!validPriorities.includes(task.priority)) {
          throw new Error(`Task at index ${i} has invalid priority: ${task.priority}`);
        }
      }
      
      // v2.0 字段验证（仅当数据版本为2.0时进行严格验证）
      if (isV2Data) {
        // assignee字段验证
        if (task.assignee !== null && task.assignee !== undefined) {
          if (typeof task.assignee !== 'string' || task.assignee.length === 0) {
            throw new Error(`Task at index ${i} has invalid assignee`);
          }
        }
        
        // collaborators数组验证
        if (task.collaborators !== undefined) {
          if (!Array.isArray(task.collaborators)) {
            throw new Error(`Task at index ${i} has invalid collaborators (must be array)`);
          }
          for (let j = 0; j < task.collaborators.length; j++) {
            if (typeof task.collaborators[j] !== 'string' || task.collaborators[j].length === 0) {
              throw new Error(`Task at index ${i} has invalid collaborator at index ${j}`);
            }
          }
        }
        
        // createdBy和updatedBy字段验证
        if (task.createdBy !== undefined && (typeof task.createdBy !== 'string' || task.createdBy.length === 0)) {
          throw new Error(`Task at index ${i} has invalid createdBy`);
        }
        if (task.updatedBy !== undefined && (typeof task.updatedBy !== 'string' || task.updatedBy.length === 0)) {
          throw new Error(`Task at index ${i} has invalid updatedBy`);
        }
        
        // updatedAt时间戳验证
        if (task.updatedAt !== undefined && (typeof task.updatedAt !== 'number' || task.updatedAt <= 0)) {
          throw new Error(`Task at index ${i} has invalid updatedAt timestamp`);
        }
      }
    }
    
    return true;
  }
  
  /**
   * 验证应用状态数据格式
   * @param {Object} appState - 应用状态对象
   * @returns {boolean} 验证结果
   */
  validateAppStateData(appState) {
    if (!appState || typeof appState !== 'object') {
      throw new Error('AppState must be an object');
    }
    
    // 允许的过滤器类型
    const validFilters = ['all', 'active', 'completed'];
    
    if (appState.filter && !validFilters.includes(appState.filter)) {
      throw new Error(`Invalid filter value: ${appState.filter}`);
    }
    
    if (appState.lastUpdated && (typeof appState.lastUpdated !== 'number' || appState.lastUpdated <= 0)) {
      throw new Error('Invalid lastUpdated timestamp');
    }
    
    return true;
  }
  
  /**
   * 创建数据备份
   * @param {string} key - 存储键
   * @param {*} value - 数据值
   * @returns {boolean} 备份是否成功
   */
  createBackup(key, value) {
    try {
      if (!this.isAvailable) return false;
      
      const backupData = {
        originalKey: key,
        data: value,
        timestamp: Date.now(),
        version: '1.0'
      };
      
      localStorage.setItem(this.getBackupKey(key), JSON.stringify(backupData));
      return true;
    } catch (error) {
      console.warn(`Failed to create backup for key "${key}":`, error.message);
      return false;
    }
  }
  
  /**
   * 从备份恢复数据
   * @param {string} key - 存储键
   * @returns {*|null} 恢复的数据或null
   */
  restoreFromBackup(key) {
    try {
      if (!this.isAvailable) return null;
      
      const backupKey = this.getBackupKey(key);
      const backupItem = localStorage.getItem(backupKey);
      
      if (!backupItem) {
        console.info(`No backup found for key "${key}"`);
        return null;
      }
      
      const backupData = JSON.parse(backupItem);
      
      // 验证备份数据结构
      if (!backupData || typeof backupData !== 'object' || !backupData.data) {
        throw new Error('Invalid backup data structure');
      }
      
      // 验证恢复的数据
      if (this.validateData(key, backupData.data)) {
        console.info(`Successfully restored data from backup for key "${key}"`);
        return backupData.data;
      }
      
      throw new Error('Backup data validation failed');
    } catch (error) {
      console.error(`Failed to restore from backup for key "${key}":`, error.message);
      return null;
    }
  }
  
  /**
   * 获取存储数据
   * @param {string} key - 存储键
   * @param {*} defaultValue - 默认值
   * @returns {*} 存储的数据或默认值
   */
  get(key, defaultValue = null) {
    let attempts = 0;
    
    while (attempts < this.maxRetries) {
      try {
        if (!this.isAvailable) {
          return this.getMemoryStorage(key) || defaultValue;
        }
        
        const fullKey = this.getFullKey(key);
        const item = localStorage.getItem(fullKey);
        
        if (item === null) {
          return defaultValue;
        }
        
        const parsed = JSON.parse(item);
        
        // 验证读取的数据
        if (this.validateData(key, parsed)) {
          return parsed;
        }
        
        throw new Error('Retrieved data validation failed');
        
      } catch (error) {
        attempts++;
        console.warn(`Attempt ${attempts} failed to get data for key "${key}":`, error.message);
        
        if (attempts >= this.maxRetries) {
          // 最后一次尝试：从备份恢复
          console.warn(`All attempts failed for key "${key}", trying backup restore...`);
          const restoredData = this.restoreFromBackup(key);
          
          if (restoredData !== null) {
            // 尝试重新保存恢复的数据
            this.set(key, restoredData);
            return restoredData;
          }
          
          console.error(`Failed to get data for key "${key}" after ${this.maxRetries} attempts and backup restore`);
          return defaultValue;
        }
        
        // 短暂延迟后重试
        if (attempts < this.maxRetries) {
          setTimeout(() => {}, 100);
        }
      }
    }
    
    return defaultValue;
  }
  
  /**
   * 设置存储数据
   * @param {string} key - 存储键
   * @param {*} value - 数据值
   * @returns {boolean} 是否设置成功
   */
  set(key, value) {
    let attempts = 0;
    
    // 先验证数据
    if (!this.validateData(key, value)) {
      console.error(`Data validation failed for key "${key}"`);
      return false;
    }
    
    while (attempts < this.maxRetries) {
      try {
        if (!this.isAvailable) {
          this.setMemoryStorage(key, value);
          return true;
        }
        
        const fullKey = this.getFullKey(key);
        
        // 在设置新数据前创建备份
        try {
          const currentData = this.get(key);
          if (currentData !== null) {
            this.createBackup(key, currentData);
          }
        } catch (backupError) {
          console.warn(`Failed to create backup before setting key "${key}":`, backupError.message);
          // 继续执行，不因备份失败而中断设置操作
        }
        
        const serialized = JSON.stringify(value);
        localStorage.setItem(fullKey, serialized);
        
        // 验证写入是否成功
        const verification = localStorage.getItem(fullKey);
        if (verification === serialized) {
          return true;
        }
        
        throw new Error('Write verification failed');
        
      } catch (error) {
        attempts++;
        console.warn(`Attempt ${attempts} failed to set data for key "${key}":`, error.message);
        
        // 特殊处理存储空间不足的错误
        if (error.name === 'QuotaExceededError' || error.message.includes('quota')) {
          console.warn('Storage quota exceeded, attempting cleanup...');
          this.cleanup();
          
          // 清理后重试一次
          if (attempts < this.maxRetries) {
            continue;
          }
        }
        
        if (attempts >= this.maxRetries) {
          console.error(`Failed to set data for key "${key}" after ${this.maxRetries} attempts`);
          return false;
        }
        
        // 短暂延迟后重试
        if (attempts < this.maxRetries) {
          setTimeout(() => {}, 100);
        }
      }
    }
    
    return false;
  }
  
  /**
   * 删除存储数据
   * @param {string} key - 存储键
   * @returns {boolean} 是否删除成功
   */
  remove(key) {
    try {
      if (!this.isAvailable) {
        this.memoryStorage.delete(key);
        return true;
      }
      
      const fullKey = this.getFullKey(key);
      const backupKey = this.getBackupKey(key);
      
      localStorage.removeItem(fullKey);
      localStorage.removeItem(backupKey);
      
      return true;
    } catch (error) {
      console.error(`Failed to remove data for key "${key}":`, error.message);
      return false;
    }
  }
  
  /**
   * 清理过期和无用数据
   * @returns {number} 清理的项目数量
   */
  cleanup() {
    let cleanedCount = 0;
    
    try {
      if (!this.isAvailable) return 0;
      
      const keysToRemove = [];
      const currentTime = Date.now();
      const maxAge = 30 * 24 * 60 * 60 * 1000; // 30天
      
      // 检查备份数据，清理过期备份
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        
        if (key && key.startsWith(this.backupPrefix)) {
          try {
            const item = localStorage.getItem(key);
            const backupData = JSON.parse(item);
            
            if (backupData.timestamp && (currentTime - backupData.timestamp) > maxAge) {
              keysToRemove.push(key);
            }
          } catch (error) {
            // 无法解析的备份数据也删除
            keysToRemove.push(key);
          }
        }
      }
      
      // 删除过期项目
      keysToRemove.forEach(key => {
        localStorage.removeItem(key);
        cleanedCount++;
      });
      
      if (cleanedCount > 0) {
        console.info(`Cleaned up ${cleanedCount} expired items from storage`);
      }
      
    } catch (error) {
      console.error('Storage cleanup failed:', error.message);
    }
    
    return cleanedCount;
  }
  
  /**
   * 获取存储使用情况统计
   * @returns {Object} 统计信息
   */
  getStorageInfo() {
    try {
      if (!this.isAvailable) {
        return {
          available: false,
          total: 0,
          used: this.memoryStorage.size,
          remaining: Infinity,
          utilization: 0
        };
      }
      
      // 估算已使用的存储空间
      let usedBytes = 0;
      let itemCount = 0;
      
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(this.prefix)) {
          const value = localStorage.getItem(key);
          usedBytes += (key.length + (value ? value.length : 0)) * 2; // UTF-16编码，每字符2字节
          itemCount++;
        }
      }
      
      // 估算总可用空间（通常为5-10MB）
      const estimatedTotal = 5 * 1024 * 1024; // 5MB保守估计
      
      return {
        available: true,
        total: estimatedTotal,
        used: usedBytes,
        remaining: estimatedTotal - usedBytes,
        utilization: Math.round((usedBytes / estimatedTotal) * 100),
        itemCount: itemCount
      };
    } catch (error) {
      console.error('Failed to get storage info:', error.message);
      return {
        available: false,
        total: 0,
        used: 0,
        remaining: 0,
        utilization: 0,
        itemCount: 0,
        error: error.message
      };
    }
  }
  
  /**
   * 导出所有数据用于备份
   * @returns {Object|null} 导出的数据或null
   */
  exportData() {
    try {
      const exportData = {
        version: '1.0',
        timestamp: Date.now(),
        data: {}
      };
      
      if (!this.isAvailable) {
        // 从内存存储导出
        this.memoryStorage.forEach((value, key) => {
          exportData.data[key] = value;
        });
      } else {
        // 从localStorage导出
        for (let i = 0; i < localStorage.length; i++) {
          const fullKey = localStorage.key(i);
          
          if (fullKey && fullKey.startsWith(this.prefix) && !fullKey.startsWith(this.backupPrefix)) {
            const key = fullKey.substring(this.prefix.length);
            const value = localStorage.getItem(fullKey);
            
            try {
              exportData.data[key] = JSON.parse(value);
            } catch (error) {
              console.warn(`Failed to parse data for key "${key}" during export`);
            }
          }
        }
      }
      
      return exportData;
    } catch (error) {
      console.error('Failed to export data:', error.message);
      return null;
    }
  }
  
  /**
   * 设置内存清理机制
   */
  setupMemoryCleanup() {
    // 每分钟检查一次内存使用情况
    this.memoryCleanupInterval = setInterval(() => {
      this.cleanupMemoryStorage();
    }, 60000);
    
    // 页面关闭时清理
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', () => {
        this.cleanup();
      });
    }
  }
  
  /**
   * 清理内存存储
   */
  cleanupMemoryStorage() {
    if (!this.memoryStorage || this.memoryStorage.size <= this.maxMemoryItems) {
      return;
    }
    
    // 转换为数组以便排序
    const entries = Array.from(this.memoryStorage.entries());
    
    // 按访问时间排序（如果有访问时间）
    entries.sort((a, b) => {
      const aTime = a[1]._lastAccessed || 0;
      const bTime = b[1]._lastAccessed || 0;
      return aTime - bTime;
    });
    
    // 删除最旧的项目，保留最新的maxMemoryItems个
    const itemsToDelete = entries.length - this.maxMemoryItems;
    for (let i = 0; i < itemsToDelete; i++) {
      this.memoryStorage.delete(entries[i][0]);
    }
    
    console.info(`Memory storage cleanup: removed ${itemsToDelete} oldest items`);
  }
  
  /**
   * 设置内存存储数据（带限制）
   * @param {string} key - 存储键
   * @param {*} value - 数据值
   */
  setMemoryStorage(key, value) {
    // 检查是否需要清理
    if (this.memoryStorage.size >= this.maxMemoryItems) {
      this.cleanupMemoryStorage();
    }
    
    // 包装数据，添加访问时间
    const wrappedValue = {
      data: value,
      _lastAccessed: Date.now()
    };
    
    this.memoryStorage.set(key, wrappedValue);
  }
  
  /**
   * 获取内存存储数据
   * @param {string} key - 存储键
   * @returns {*} 存储的数据
   */
  getMemoryStorage(key) {
    const wrapped = this.memoryStorage.get(key);
    if (wrapped) {
      // 更新访问时间
      wrapped._lastAccessed = Date.now();
      return wrapped.data;
    }
    return undefined;
  }

  /**
   * 导入数据从备份
   * @param {Object} importData - 要导入的数据
   * @returns {boolean} 导入是否成功
   */
  importData(importData) {
    try {
      if (!importData || typeof importData !== 'object' || !importData.data) {
        throw new Error('Invalid import data format');
      }
      
      // 验证版本兼容性
      if (importData.version && importData.version !== '1.0') {
        console.warn(`Import data version ${importData.version} may not be fully compatible`);
      }
      
      let importedCount = 0;
      let failedCount = 0;
      
      // 逐一导入数据
      for (const [key, value] of Object.entries(importData.data)) {
        try {
          if (this.validateData(key, value)) {
            if (this.set(key, value)) {
              importedCount++;
            } else {
              failedCount++;
              console.warn(`Failed to import data for key "${key}"`);
            }
          } else {
            failedCount++;
            console.warn(`Validation failed for imported data key "${key}"`);
          }
        } catch (error) {
          failedCount++;
          console.warn(`Error importing data for key "${key}":`, error.message);
        }
      }
      
      console.info(`Data import completed: ${importedCount} successful, ${failedCount} failed`);
      return failedCount === 0;
      
    } catch (error) {
      console.error('Failed to import data:', error.message);
      return false;
    }
  }
  
  /**
   * 销毁存储管理器，清理资源
   */
  destroy() {
    // 清理定时器
    if (this.memoryCleanupInterval) {
      clearInterval(this.memoryCleanupInterval);
      this.memoryCleanupInterval = null;
    }
    
    // 清理内存存储
    if (this.memoryStorage) {
      this.memoryStorage.clear();
      this.memoryStorage = null;
    }
    
    console.log('StorageManager destroyed');
  }
}

// 创建全局存储管理器实例
const storageManager = new StorageManager();

/**
 * 云存储适配器接口
 * 定义云存储提供者必须实现的方法
 */
class CloudStorageAdapter {
  constructor(config = {}) {
    this.config = config;
    this.isAvailable = false;
    this.isOnline = navigator.onLine;
    
    // 监听网络状态变化
    window.addEventListener('online', () => {
      this.isOnline = true;
      this.onNetworkStatusChange(true);
    });
    
    window.addEventListener('offline', () => {
      this.isOnline = false;
      this.onNetworkStatusChange(false);
    });
  }
  
  /**
   * 初始化云存储连接
   * @returns {Promise<boolean>} 初始化是否成功
   */
  async initialize() {
    throw new Error('initialize() method must be implemented by cloud storage adapter');
  }
  
  /**
   * 检查云存储是否可用
   * @returns {boolean} 是否可用
   */
  isCloudAvailable() {
    return this.isAvailable && this.isOnline;
  }
  
  /**
   * 获取用户上下文（从认证管理器）
   * @returns {Object|null} 用户信息
   */
  getUserContext() {
    if (typeof window.TodoAuth !== 'undefined' && window.TodoAuth.authManager) {
      const user = window.TodoAuth.authManager.getCurrentUser();
      return user && !user.isAnonymous ? user : null;
    }
    return null;
  }
  
  /**
   * 网络状态变化回调
   * @param {boolean} isOnline - 是否在线
   */
  onNetworkStatusChange(isOnline) {
    // 子类可以重写此方法处理网络状态变化
  }
  
  /**
   * 云端读取数据
   * @param {string} key - 存储键
   * @param {*} defaultValue - 默认值
   * @returns {Promise<*>} 数据或默认值
   */
  async cloudGet(key, defaultValue = null) {
    throw new Error('cloudGet() method must be implemented by cloud storage adapter');
  }
  
  /**
   * 云端存储数据
   * @param {string} key - 存储键
   * @param {*} value - 数据值
   * @returns {Promise<boolean>} 是否成功
   */
  async cloudSet(key, value) {
    throw new Error('cloudSet() method must be implemented by cloud storage adapter');
  }
  
  /**
   * 云端删除数据
   * @param {string} key - 存储键
   * @returns {Promise<boolean>} 是否成功
   */
  async cloudRemove(key) {
    throw new Error('cloudRemove() method must be implemented by cloud storage adapter');
  }
  
  /**
   * 批量同步数据到云端
   * @param {Object} dataMap - 键值对数据
   * @returns {Promise<Object>} 同步结果
   */
  async batchSync(dataMap) {
    throw new Error('batchSync() method must be implemented by cloud storage adapter');
  }
  
  /**
   * 获取云端数据的最后修改时间
   * @param {string} key - 存储键
   * @returns {Promise<number|null>} 时间戳或null
   */
  async getLastModified(key) {
    throw new Error('getLastModified() method must be implemented by cloud storage adapter');
  }
}

/**
 * Supabase云存储适配器实现
 */
class SupabaseStorageAdapter extends CloudStorageAdapter {
  constructor(config = {}) {
    super(config);
    
    this.supabaseClient = null;
    this.tableName = config.tableName || 'user_data';
    this.maxRetries = config.maxRetries || 3;
    this.retryDelay = config.retryDelay || 1000;
    
    // 同步队列，用于处理离线时的操作
    this.syncQueue = [];
    this.isSyncing = false;
  }
  
  /**
   * 初始化Supabase连接
   */
  async initialize() {
    try {
      // 检查Supabase是否可用
      if (typeof window.supabaseClient === 'undefined') {
        console.warn('Supabase client not available, cloud storage disabled');
        return false;
      }
      
      this.supabaseClient = window.supabaseClient;
      
      // 测试连接
      const { data, error } = await this.supabaseClient
        .from(this.tableName)
        .select('id')
        .limit(1);
      
      if (error) {
        console.warn('Supabase connection test failed:', error.message);
        return false;
      }
      
      this.isAvailable = true;
      console.log('Supabase storage adapter initialized successfully');
      return true;
    } catch (error) {
      console.error('Failed to initialize Supabase storage adapter:', error);
      return false;
    }
  }
  
  /**
   * 网络状态变化处理
   */
  onNetworkStatusChange(isOnline) {
    if (isOnline && this.syncQueue.length > 0) {
      // 网络恢复时处理同步队列
      this.processSyncQueue();
    }
  }
  
  /**
   * 从云端读取数据
   */
  async cloudGet(key, defaultValue = null) {
    if (!this.isCloudAvailable()) {
      return defaultValue;
    }
    
    const user = this.getUserContext();
    if (!user) {
      return defaultValue;
    }
    
    try {
      const { data, error } = await this.supabaseClient
        .from(this.tableName)
        .select('data, updated_at')
        .eq('user_id', user.id)
        .eq('key', key)
        .single();
      
      if (error) {
        if (error.code === 'PGRST116') {
          // 数据不存在
          return defaultValue;
        }
        throw error;
      }
      
      return data?.data || defaultValue;
    } catch (error) {
      console.error(`Failed to read from cloud storage (${key}):`, error);
      return defaultValue;
    }
  }
  
  /**
   * 保存数据到云端
   */
  async cloudSet(key, value) {
    if (!this.isCloudAvailable()) {
      // 离线时添加到同步队列
      this.addToSyncQueue('set', key, value);
      return true; // 乐观返回成功，实际同步延后
    }
    
    const user = this.getUserContext();
    if (!user) {
      throw new Error('User not authenticated for cloud storage');
    }
    
    try {
      const now = new Date().toISOString();
      const { error } = await this.supabaseClient
        .from(this.tableName)
        .upsert({
          user_id: user.id,
          key: key,
          data: value,
          updated_at: now
        }, {
          onConflict: 'user_id,key'
        });
      
      if (error) {
        throw error;
      }
      
      return true;
    } catch (error) {
      console.error(`Failed to write to cloud storage (${key}):`, error);
      
      // 失败时添加到同步队列
      this.addToSyncQueue('set', key, value);
      return false;
    }
  }
  
  /**
   * 从云端删除数据
   */
  async cloudRemove(key) {
    if (!this.isCloudAvailable()) {
      this.addToSyncQueue('remove', key);
      return true;
    }
    
    const user = this.getUserContext();
    if (!user) {
      throw new Error('User not authenticated for cloud storage');
    }
    
    try {
      const { error } = await this.supabaseClient
        .from(this.tableName)
        .delete()
        .eq('user_id', user.id)
        .eq('key', key);
      
      if (error) {
        throw error;
      }
      
      return true;
    } catch (error) {
      console.error(`Failed to delete from cloud storage (${key}):`, error);
      this.addToSyncQueue('remove', key);
      return false;
    }
  }
  
  /**
   * 批量同步数据
   */
  async batchSync(dataMap) {
    if (!this.isCloudAvailable()) {
      // 离线时将所有操作添加到队列
      Object.entries(dataMap).forEach(([key, value]) => {
        this.addToSyncQueue('set', key, value);
      });
      return { success: false, error: 'Offline' };
    }
    
    const user = this.getUserContext();
    if (!user) {
      throw new Error('User not authenticated for cloud storage');
    }
    
    try {
      const now = new Date().toISOString();
      const records = Object.entries(dataMap).map(([key, value]) => ({
        user_id: user.id,
        key: key,
        data: value,
        updated_at: now
      }));
      
      const { error } = await this.supabaseClient
        .from(this.tableName)
        .upsert(records, {
          onConflict: 'user_id,key'
        });
      
      if (error) {
        throw error;
      }
      
      return { success: true, synced: records.length };
    } catch (error) {
      console.error('Batch sync failed:', error);
      
      // 失败时添加到队列
      Object.entries(dataMap).forEach(([key, value]) => {
        this.addToSyncQueue('set', key, value);
      });
      
      return { success: false, error: error.message };
    }
  }
  
  /**
   * 获取云端数据最后修改时间
   */
  async getLastModified(key) {
    if (!this.isCloudAvailable()) {
      return null;
    }
    
    const user = this.getUserContext();
    if (!user) {
      return null;
    }
    
    try {
      const { data, error } = await this.supabaseClient
        .from(this.tableName)
        .select('updated_at')
        .eq('user_id', user.id)
        .eq('key', key)
        .single();
      
      if (error || !data) {
        return null;
      }
      
      return new Date(data.updated_at).getTime();
    } catch (error) {
      console.error(`Failed to get last modified time for ${key}:`, error);
      return null;
    }
  }
  
  /**
   * 添加操作到同步队列
   */
  addToSyncQueue(operation, key, value = null) {
    const queueItem = {
      id: Date.now() + Math.random(),
      operation,
      key,
      value,
      timestamp: Date.now()
    };
    
    // 避免重复的操作
    const existingIndex = this.syncQueue.findIndex(
      item => item.key === key && item.operation === operation
    );
    
    if (existingIndex >= 0) {
      // 更新现有操作
      this.syncQueue[existingIndex] = queueItem;
    } else {
      this.syncQueue.push(queueItem);
    }
    
    console.log(`Added to sync queue: ${operation} ${key}`);
  }
  
  /**
   * 处理同步队列
   */
  async processSyncQueue() {
    if (this.isSyncing || this.syncQueue.length === 0) {
      return;
    }
    
    this.isSyncing = true;
    console.log(`Processing sync queue with ${this.syncQueue.length} items`);
    
    const results = { success: 0, failed: 0 };
    
    try {
      // 按时间戳排序，确保操作顺序
      const sortedQueue = [...this.syncQueue].sort((a, b) => a.timestamp - b.timestamp);
      
      for (const item of sortedQueue) {
        try {
          let success = false;
          
          switch (item.operation) {
            case 'set':
              success = await this.cloudSet(item.key, item.value);
              break;
            case 'remove':
              success = await this.cloudRemove(item.key);
              break;
          }
          
          if (success) {
            results.success++;
            // 从队列中移除成功的项目
            this.syncQueue = this.syncQueue.filter(queueItem => queueItem.id !== item.id);
          } else {
            results.failed++;
          }
        } catch (error) {
          console.error('Sync queue item failed:', error);
          results.failed++;
        }
      }
    } finally {
      this.isSyncing = false;
    }
    
    console.log(`Sync queue processed: ${results.success} success, ${results.failed} failed`);
    return results;
  }
  
  /**
   * 获取同步队列状态
   */
  getSyncQueueStatus() {
    return {
      pending: this.syncQueue.length,
      isSyncing: this.isSyncing,
      items: this.syncQueue.map(item => ({
        operation: item.operation,
        key: item.key,
        timestamp: item.timestamp
      }))
    };
  }
}

/**
 * 混合存储管理器 - 结合本地存储和云存储
 */
class HybridStorage extends StorageManager {
  constructor(cloudAdapter = null) {
    super();
    
    this.cloudAdapter = cloudAdapter;
    this.hybridMode = 'local_first'; // 'local_first', 'cloud_first', 'local_only', 'cloud_only'
    this.syncEnabled = true;
    this.autoSyncInterval = 30000; // 30秒
    this.autoSyncTimer = null;
    
    // 同步状态跟踪
    this.lastSyncTime = 0;
    this.syncInProgress = false;
    this.syncConflicts = [];
    
    // 事件监听器
    this.syncListeners = {
      syncStarted: [],
      syncCompleted: [],
      syncFailed: [],
      conflictDetected: []
    };
    
    this.initialize();
  }
  
  /**
   * 初始化混合存储
   */
  async initialize() {
    try {
      // 初始化云存储适配器
      if (this.cloudAdapter) {
        const cloudInitialized = await this.cloudAdapter.initialize();
        if (cloudInitialized) {
          console.log('Cloud storage initialized successfully');
          
          // 启动自动同步
          if (this.syncEnabled) {
            this.startAutoSync();
          }
        }
      }
      
      console.log('HybridStorage initialized successfully');
    } catch (error) {
      console.error('HybridStorage initialization failed:', error);
    }
  }
  
  /**
   * 扩展原有get方法，支持云同步
   */
  async get(key, defaultValue = null) {
    try {
      let localValue = super.get(key, null);
      
      // 如果没有云存储或云存储不可用，直接返回本地值
      if (!this.cloudAdapter || !this.cloudAdapter.isCloudAvailable()) {
        return localValue !== null ? localValue : defaultValue;
      }
      
      // 根据模式决定读取策略
      switch (this.hybridMode) {
        case 'local_only':
          return localValue !== null ? localValue : defaultValue;
          
        case 'cloud_only':
          return await this.cloudAdapter.cloudGet(key, defaultValue);
          
        case 'cloud_first':
          try {
            const cloudValue = await this.cloudAdapter.cloudGet(key, null);
            if (cloudValue !== null) {
              // 更新本地缓存
              this.set(key, cloudValue);
              return cloudValue;
            }
          } catch (error) {
            console.warn(`Cloud read failed for ${key}, falling back to local:`, error);
          }
          return localValue !== null ? localValue : defaultValue;
          
        case 'local_first':
        default:
          if (localValue !== null) {
            return localValue;
          }
          
          // 本地没有数据时尝试从云端获取
          try {
            const cloudValue = await this.cloudAdapter.cloudGet(key, null);
            if (cloudValue !== null) {
              // 缓存到本地
              this.set(key, cloudValue);
              return cloudValue;
            }
          } catch (error) {
            console.warn(`Cloud read failed for ${key}:`, error);
          }
          
          return defaultValue;
      }
    } catch (error) {
      console.error(`HybridStorage.get failed for ${key}:`, error);
      return super.get(key, defaultValue);
    }
  }
  
  /**
   * 扩展原有set方法，支持云同步
   */
  set(key, value) {
    try {
      // 首先保存到本地
      const localSuccess = super.set(key, value);
      
      // 异步同步到云端
      if (this.cloudAdapter && this.syncEnabled) {
        this.cloudAdapter.cloudSet(key, value).catch(error => {
          console.warn(`Cloud sync failed for ${key}:`, error);
        });
      }
      
      return localSuccess;
    } catch (error) {
      console.error(`HybridStorage.set failed for ${key}:`, error);
      return false;
    }
  }
  
  /**
   * 扩展原有remove方法，支持云同步
   */
  remove(key) {
    try {
      const localSuccess = super.remove(key);
      
      // 异步从云端删除
      if (this.cloudAdapter && this.syncEnabled) {
        this.cloudAdapter.cloudRemove(key).catch(error => {
          console.warn(`Cloud remove failed for ${key}:`, error);
        });
      }
      
      return localSuccess;
    } catch (error) {
      console.error(`HybridStorage.remove failed for ${key}:`, error);
      return false;
    }
  }
  
  /**
   * 手动触发完整同步
   */
  async sync(direction = 'bidirectional') {
    if (!this.cloudAdapter || !this.cloudAdapter.isCloudAvailable()) {
      throw new Error('Cloud storage not available for sync');
    }
    
    if (this.syncInProgress) {
      console.warn('Sync already in progress');
      return;
    }
    
    this.syncInProgress = true;
    this.emitSyncEvent('syncStarted', { direction, timestamp: Date.now() });
    
    try {
      const result = await this.performSync(direction);
      
      this.lastSyncTime = Date.now();
      this.emitSyncEvent('syncCompleted', result);
      
      console.log('Sync completed successfully:', result);
      return result;
    } catch (error) {
      console.error('Sync failed:', error);
      this.emitSyncEvent('syncFailed', { error: error.message });
      throw error;
    } finally {
      this.syncInProgress = false;
    }
  }
  
  /**
   * 执行同步操作
   */
  async performSync(direction) {
    const result = {
      direction,
      uploaded: 0,
      downloaded: 0,
      conflicts: 0,
      errors: []
    };
    
    try {
      // 获取本地所有数据
      const localData = this.exportData();
      const localKeys = Object.keys(localData.data);
      
      if (direction === 'upload' || direction === 'bidirectional') {
        // 上传本地数据到云端
        const uploadResult = await this.cloudAdapter.batchSync(localData.data);
        if (uploadResult.success) {
          result.uploaded = uploadResult.synced || localKeys.length;
        } else {
          result.errors.push(`Upload failed: ${uploadResult.error}`);
        }
      }
      
      if (direction === 'download' || direction === 'bidirectional') {
        // 从云端下载数据
        for (const key of ['tasks', 'app_state']) {
          try {
            const cloudValue = await this.cloudAdapter.cloudGet(key, null);
            const localValue = super.get(key, null);
            
            if (cloudValue !== null) {
              if (direction === 'bidirectional' && localValue !== null) {
                // 双向同步时检查冲突
                const conflict = await this.detectConflict(key, localValue, cloudValue);
                if (conflict) {
                  this.syncConflicts.push(conflict);
                  result.conflicts++;
                  this.emitSyncEvent('conflictDetected', conflict);
                  
                  // 使用冲突解决策略
                  const resolvedValue = this.resolveConflict(conflict);
                  if (resolvedValue) {
                    super.set(key, resolvedValue);
                  }
                  continue;
                }
              }
              
              super.set(key, cloudValue);
              result.downloaded++;
            }
          } catch (error) {
            result.errors.push(`Download failed for ${key}: ${error.message}`);
          }
        }
      }
      
      return result;
    } catch (error) {
      result.errors.push(`Sync operation failed: ${error.message}`);
      throw error;
    }
  }
  
  /**
   * 检测数据冲突
   */
  async detectConflict(key, localValue, cloudValue) {
    // 简单的时间戳比较策略
    const localTimestamp = this.getDataTimestamp(localValue);
    const cloudTimestamp = await this.cloudAdapter.getLastModified(key);
    
    if (localTimestamp && cloudTimestamp && 
        Math.abs(localTimestamp - cloudTimestamp) > 1000) { // 1秒容差
      return {
        key,
        localValue,
        cloudValue,
        localTimestamp,
        cloudTimestamp,
        detectedAt: Date.now()
      };
    }
    
    return null;
  }
  
  /**
   * 解决数据冲突
   */
  resolveConflict(conflict) {
    // 默认策略：使用最新的数据（基于时间戳）
    if (conflict.cloudTimestamp > conflict.localTimestamp) {
      console.log(`Conflict resolved: using cloud version for ${conflict.key}`);
      return conflict.cloudValue;
    } else {
      console.log(`Conflict resolved: using local version for ${conflict.key}`);
      return conflict.localValue;
    }
  }
  
  /**
   * 获取数据时间戳
   */
  getDataTimestamp(data) {
    if (data && typeof data === 'object') {
      return data.lastUpdated || data.updatedAt || null;
    }
    return null;
  }
  
  /**
   * 启动自动同步
   */
  startAutoSync() {
    this.stopAutoSync();
    
    if (this.autoSyncInterval > 0) {
      this.autoSyncTimer = setInterval(async () => {
        try {
          await this.sync('upload');
        } catch (error) {
          console.warn('Auto sync failed:', error);
        }
      }, this.autoSyncInterval);
      
      console.log(`Auto sync started with interval ${this.autoSyncInterval}ms`);
    }
  }
  
  /**
   * 停止自动同步
   */
  stopAutoSync() {
    if (this.autoSyncTimer) {
      clearInterval(this.autoSyncTimer);
      this.autoSyncTimer = null;
    }
  }
  
  /**
   * 设置同步模式
   */
  setSyncMode(mode) {
    const validModes = ['local_first', 'cloud_first', 'local_only', 'cloud_only'];
    if (validModes.includes(mode)) {
      this.hybridMode = mode;
      console.log(`Sync mode set to: ${mode}`);
    } else {
      throw new Error(`Invalid sync mode: ${mode}`);
    }
  }
  
  /**
   * 获取同步状态
   */
  getSyncStatus() {
    return {
      cloudAvailable: this.cloudAdapter?.isCloudAvailable() || false,
      syncEnabled: this.syncEnabled,
      syncMode: this.hybridMode,
      lastSyncTime: this.lastSyncTime,
      syncInProgress: this.syncInProgress,
      autoSyncInterval: this.autoSyncInterval,
      conflictsCount: this.syncConflicts.length,
      queueStatus: this.cloudAdapter?.getSyncQueueStatus?.()
    };
  }
  
  /**
   * 添加同步事件监听器
   */
  onSync(event, listener) {
    if (this.syncListeners[event]) {
      this.syncListeners[event].push(listener);
    }
  }
  
  /**
   * 移除同步事件监听器
   */
  offSync(event, listener) {
    if (this.syncListeners[event]) {
      const index = this.syncListeners[event].indexOf(listener);
      if (index > -1) {
        this.syncListeners[event].splice(index, 1);
      }
    }
  }
  
  /**
   * 触发同步事件
   */
  emitSyncEvent(event, data) {
    if (this.syncListeners[event]) {
      this.syncListeners[event].forEach(listener => {
        try {
          listener(data);
        } catch (error) {
          console.error(`Error in sync event listener for ${event}:`, error);
        }
      });
    }
  }
  
  /**
   * 销毁混合存储管理器
   */
  destroy() {
    this.stopAutoSync();
    
    // 清理事件监听器
    this.syncListeners = {
      syncStarted: [],
      syncCompleted: [],
      syncFailed: [],
      conflictDetected: []
    };
    
    // 调用父类销毁方法
    super.destroy();
    
    console.log('HybridStorage destroyed');
  }
}

// 创建云存储适配器实例
const supabaseAdapter = new SupabaseStorageAdapter({
  tableName: 'user_data',
  maxRetries: 3,
  retryDelay: 1000
});

// 创建混合存储管理器实例
const hybridStorageManager = new HybridStorage(supabaseAdapter);

// 导出到全局对象，用于向后兼容
window.TodoStorage = {
  StorageManager,
  storageManager,
  CloudStorageAdapter,
  SupabaseStorageAdapter,
  HybridStorage,
  supabaseAdapter,
  hybridStorageManager
};
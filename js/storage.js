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

// 导出到全局对象，用于向后兼容
window.TodoStorage = {
  StorageManager,
  storageManager
};
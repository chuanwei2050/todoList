/**
 * 数据迁移管理器
 * 处理匿名数据到认证用户的迁移，确保数据平滑过渡
 */

/**
 * 数据迁移管理器类
 */
class DataMigrationManager {
  constructor() {
    // 检查依赖
    if (typeof window.TodoStorage === 'undefined' || 
        typeof window.TodoModels === 'undefined') {
      console.warn('DataMigrationManager dependencies not fully available');
    }
    
    this.storage = window.TodoStorage?.storageManager || {
      getItem: (key) => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
      removeItem: (key) => localStorage.removeItem(key)
    };
    
    // 迁移配置
    this.config = {
      storageKeys: {
        migrationStatus: 'data_migration_status',
        migrationBackup: 'data_migration_backup',
        migrationLog: 'data_migration_log'
      },
      maxBackups: 3,
      migrationTimeout: 30000 // 30秒
    };
    
    // 迁移状态
    this.migrationStatus = {
      isInProgress: false,
      lastMigrationAt: null,
      migratedUserId: null,
      backupCount: 0
    };
    
    // 事件监听器
    this.eventListeners = {
      migrationStarted: [],
      migrationProgress: [],
      migrationCompleted: [],
      migrationFailed: [],
      backupCreated: [],
      backupRestored: []
    };
    
    this.initialize();
  }
  
  /**
   * 初始化迁移管理器
   */
  initialize() {
    try {
      // 恢复迁移状态
      this.restoreMigrationStatus();
      
      console.log('DataMigrationManager initialized successfully');
    } catch (error) {
      console.error('DataMigrationManager initialization failed:', error);
    }
  }
  
  /**
   * 恢复迁移状态
   */
  restoreMigrationStatus() {
    try {
      const savedStatus = this.storage.getItem(this.config.storageKeys.migrationStatus);
      if (savedStatus) {
        this.migrationStatus = { ...this.migrationStatus, ...JSON.parse(savedStatus) };
      }
    } catch (error) {
      console.error('Failed to restore migration status:', error);
    }
  }
  
  /**
   * 保存迁移状态
   */
  saveMigrationStatus() {
    try {
      this.storage.setItem(
        this.config.storageKeys.migrationStatus, 
        JSON.stringify(this.migrationStatus)
      );
    } catch (error) {
      console.error('Failed to save migration status:', error);
    }
  }
  
  /**
   * 检查是否有匿名数据需要迁移
   */
  hasAnonymousDataToMigrate() {
    try {
      // 检查TaskManager中是否有数据
      const taskManager = window.TodoTaskManager?.TaskManager;
      if (!taskManager) return false;
      
      const tasks = taskManager.getAllTasks();
      const appState = taskManager.getAppState();
      
      // 检查是否有任务或应用状态需要迁移
      const hasTasks = tasks && tasks.length > 0;
      const hasAppState = appState && (
        appState.filter !== 'all' ||
        appState.sortBy !== 'created' ||
        Object.keys(appState.preferences || {}).length > 0
      );
      
      return hasTasks || hasAppState;
    } catch (error) {
      console.error('Error checking anonymous data:', error);
      return false;
    }
  }
  
  /**
   * 创建数据备份
   */
  async createDataBackup(backupId = null) {
    const id = backupId || `backup_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    try {
      this.emitEvent('migrationProgress', { 
        phase: 'backup', 
        message: '创建数据备份...', 
        progress: 10 
      });
      
      const taskManager = window.TodoTaskManager?.TaskManager;
      if (!taskManager) {
        throw new Error('TaskManager not available for backup');
      }
      
      // 获取所有数据
      const tasks = taskManager.getAllTasks();
      const appState = taskManager.getAppState();
      
      // 创建备份对象
      const backup = {
        id,
        timestamp: Date.now(),
        version: '2.0',
        data: {
          tasks: tasks.map(task => ({
            ...task,
            // 标记为匿名数据源
            originalSource: 'anonymous',
            backupId: id
          })),
          appState: {
            ...appState,
            originalSource: 'anonymous',
            backupId: id
          }
        },
        metadata: {
          taskCount: tasks.length,
          deviceInfo: this.getDeviceInfo(),
          userAgent: navigator.userAgent,
          migrationVersion: '2.0'
        }
      };
      
      // 保存备份
      const existingBackups = this.getExistingBackups();
      existingBackups.push(backup);
      
      // 限制备份数量
      if (existingBackups.length > this.config.maxBackups) {
        existingBackups.splice(0, existingBackups.length - this.config.maxBackups);
      }
      
      this.storage.setItem(
        this.config.storageKeys.migrationBackup, 
        JSON.stringify(existingBackups)
      );
      
      // 更新状态
      this.migrationStatus.backupCount = existingBackups.length;
      this.saveMigrationStatus();
      
      this.emitEvent('backupCreated', { backup, backupId: id });
      this.emitEvent('migrationProgress', { 
        phase: 'backup', 
        message: '数据备份完成', 
        progress: 25 
      });
      
      return backup;
    } catch (error) {
      console.error('Failed to create data backup:', error);
      throw new Error(`备份创建失败: ${error.message}`);
    }
  }
  
  /**
   * 执行数据迁移到认证用户
   */
  async migrateToAuthenticatedUser(userId, userInfo = {}) {
    if (this.migrationStatus.isInProgress) {
      throw new Error('迁移已在进行中，请等待完成');
    }
    
    this.migrationStatus.isInProgress = true;
    this.saveMigrationStatus();
    
    const migrationId = `migration_${Date.now()}_${userId}`;
    
    try {
      this.emitEvent('migrationStarted', { userId, migrationId });
      
      // 第一步：创建备份
      const backup = await this.createDataBackup(migrationId);
      
      // 第二步：准备迁移数据
      this.emitEvent('migrationProgress', { 
        phase: 'prepare', 
        message: '准备迁移数据...', 
        progress: 30 
      });
      
      const taskManager = window.TodoTaskManager?.TaskManager;
      if (!taskManager) {
        throw new Error('TaskManager not available for migration');
      }
      
      // 第三步：更新任务数据
      this.emitEvent('migrationProgress', { 
        phase: 'tasks', 
        message: '迁移任务数据...', 
        progress: 50 
      });
      
      const tasks = taskManager.getAllTasks();
      const migratedTasks = tasks.map(task => {
        // 更新任务的用户信息
        const updatedTask = { ...task };
        
        // 设置创建者和更新者
        if (updatedTask.createdBy === 'anonymous') {
          updatedTask.createdBy = userId;
        }
        if (updatedTask.updatedBy === 'anonymous') {
          updatedTask.updatedBy = userId;
        }
        
        // 如果没有分配者，设置为当前用户
        if (!updatedTask.assignee) {
          updatedTask.assignee = userId;
        }
        
        // 添加迁移元数据
        updatedTask.migrationInfo = {
          migratedFrom: 'anonymous',
          migratedAt: Date.now(),
          migrationId,
          originalCreatedBy: task.createdBy
        };
        
        updatedTask.updatedAt = Date.now();
        
        return updatedTask;
      });
      
      // 第四步：更新应用状态
      this.emitEvent('migrationProgress', { 
        phase: 'appstate', 
        message: '迁移应用设置...', 
        progress: 70 
      });
      
      const appState = taskManager.getAppState();
      const migratedAppState = {
        ...appState,
        userId,
        migratedFrom: 'anonymous',
        migratedAt: Date.now(),
        migrationId,
        preferences: {
          ...appState.preferences,
          // 合并用户偏好设置
          ...userInfo.preferences
        }
      };
      
      // 第五步：应用迁移数据
      this.emitEvent('migrationProgress', { 
        phase: 'apply', 
        message: '应用迁移数据...', 
        progress: 85 
      });
      
      // 批量更新任务
      for (const task of migratedTasks) {
        await taskManager.updateTask(task.id, {
          text: task.text,
          priority: task.priority,
          assignee: task.assignee,
          collaborators: task.collaborators,
          createdBy: task.createdBy,
          updatedBy: task.updatedBy,
          migrationInfo: task.migrationInfo
        });
      }
      
      // 更新应用状态
      taskManager.updateAppState(migratedAppState);
      
      // 第六步：完成迁移
      this.emitEvent('migrationProgress', { 
        phase: 'complete', 
        message: '迁移完成', 
        progress: 100 
      });
      
      // 更新迁移状态
      this.migrationStatus.isInProgress = false;
      this.migrationStatus.lastMigrationAt = Date.now();
      this.migrationStatus.migratedUserId = userId;
      this.saveMigrationStatus();
      
      // 记录迁移日志
      this.logMigration({
        migrationId,
        userId,
        timestamp: Date.now(),
        taskCount: migratedTasks.length,
        success: true,
        backupId: backup.id
      });
      
      this.emitEvent('migrationCompleted', { 
        userId, 
        migrationId, 
        taskCount: migratedTasks.length,
        backup
      });
      
      return {
        success: true,
        migrationId,
        taskCount: migratedTasks.length,
        backup,
        message: `成功迁移 ${migratedTasks.length} 个任务`
      };
      
    } catch (error) {
      // 迁移失败，恢复状态
      this.migrationStatus.isInProgress = false;
      this.saveMigrationStatus();
      
      // 记录失败日志
      this.logMigration({
        migrationId,
        userId,
        timestamp: Date.now(),
        success: false,
        error: error.message
      });
      
      this.emitEvent('migrationFailed', { userId, migrationId, error });
      
      console.error('Data migration failed:', error);
      throw error;
    }
  }
  
  /**
   * 从备份恢复数据
   */
  async restoreFromBackup(backupId) {
    try {
      const backups = this.getExistingBackups();
      const backup = backups.find(b => b.id === backupId);
      
      if (!backup) {
        throw new Error('找不到指定的备份');
      }
      
      const taskManager = window.TodoTaskManager?.TaskManager;
      if (!taskManager) {
        throw new Error('TaskManager not available for restore');
      }
      
      // 清空现有数据
      taskManager.clearAllTasks();
      
      // 恢复任务
      for (const taskData of backup.data.tasks) {
        await taskManager.addTask(taskData.text, taskData.priority, {
          assignee: taskData.assignee,
          collaborators: taskData.collaborators,
          createdBy: taskData.createdBy,
          updatedBy: taskData.updatedBy
        });
      }
      
      // 恢复应用状态
      taskManager.updateAppState(backup.data.appState);
      
      this.emitEvent('backupRestored', { backupId, backup });
      
      return {
        success: true,
        backupId,
        taskCount: backup.data.tasks.length,
        message: `成功从备份恢复 ${backup.data.tasks.length} 个任务`
      };
      
    } catch (error) {
      console.error('Failed to restore from backup:', error);
      throw error;
    }
  }
  
  /**
   * 获取现有备份
   */
  getExistingBackups() {
    try {
      const backups = this.storage.getItem(this.config.storageKeys.migrationBackup);
      return backups ? JSON.parse(backups) : [];
    } catch (error) {
      console.error('Failed to get existing backups:', error);
      return [];
    }
  }
  
  /**
   * 删除备份
   */
  deleteBackup(backupId) {
    try {
      const backups = this.getExistingBackups();
      const filteredBackups = backups.filter(b => b.id !== backupId);
      
      this.storage.setItem(
        this.config.storageKeys.migrationBackup, 
        JSON.stringify(filteredBackups)
      );
      
      this.migrationStatus.backupCount = filteredBackups.length;
      this.saveMigrationStatus();
      
      return true;
    } catch (error) {
      console.error('Failed to delete backup:', error);
      return false;
    }
  }
  
  /**
   * 记录迁移日志
   */
  logMigration(logEntry) {
    try {
      const existingLogs = this.getMigrationLogs();
      existingLogs.push(logEntry);
      
      // 限制日志数量（保留最近50条）
      if (existingLogs.length > 50) {
        existingLogs.splice(0, existingLogs.length - 50);
      }
      
      this.storage.setItem(
        this.config.storageKeys.migrationLog, 
        JSON.stringify(existingLogs)
      );
    } catch (error) {
      console.error('Failed to log migration:', error);
    }
  }
  
  /**
   * 获取迁移日志
   */
  getMigrationLogs() {
    try {
      const logs = this.storage.getItem(this.config.storageKeys.migrationLog);
      return logs ? JSON.parse(logs) : [];
    } catch (error) {
      console.error('Failed to get migration logs:', error);
      return [];
    }
  }
  
  /**
   * 获取设备信息
   */
  getDeviceInfo() {
    return {
      timestamp: Date.now(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      language: navigator.language,
      platform: navigator.platform,
      screenSize: `${screen.width}x${screen.height}`,
      colorDepth: screen.colorDepth
    };
  }
  
  /**
   * 清理迁移数据
   */
  cleanup() {
    try {
      // 清理旧的备份（保留最近3个）
      const backups = this.getExistingBackups();
      if (backups.length > this.config.maxBackups) {
        backups.sort((a, b) => b.timestamp - a.timestamp);
        const keepBackups = backups.slice(0, this.config.maxBackups);
        
        this.storage.setItem(
          this.config.storageKeys.migrationBackup, 
          JSON.stringify(keepBackups)
        );
      }
      
      // 清理旧的日志（保留最近30天）
      const thirtyDaysAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);
      const logs = this.getMigrationLogs();
      const recentLogs = logs.filter(log => log.timestamp > thirtyDaysAgo);
      
      if (recentLogs.length !== logs.length) {
        this.storage.setItem(
          this.config.storageKeys.migrationLog, 
          JSON.stringify(recentLogs)
        );
      }
      
      console.log('Migration data cleanup completed');
    } catch (error) {
      console.error('Failed to cleanup migration data:', error);
    }
  }
  
  /**
   * 获取迁移状态
   */
  getMigrationStatus() {
    return { ...this.migrationStatus };
  }
  
  /**
   * 重置迁移状态
   */
  resetMigrationStatus() {
    this.migrationStatus = {
      isInProgress: false,
      lastMigrationAt: null,
      migratedUserId: null,
      backupCount: 0
    };
    this.saveMigrationStatus();
  }
  
  /**
   * 添加事件监听器
   */
  addEventListener(event, callback) {
    if (this.eventListeners[event]) {
      this.eventListeners[event].push(callback);
    }
  }
  
  /**
   * 移除事件监听器
   */
  removeEventListener(event, callback) {
    if (this.eventListeners[event]) {
      const index = this.eventListeners[event].indexOf(callback);
      if (index > -1) {
        this.eventListeners[event].splice(index, 1);
      }
    }
  }
  
  /**
   * 触发事件
   */
  emitEvent(event, data) {
    if (this.eventListeners[event]) {
      this.eventListeners[event].forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error(`Error in ${event} event listener:`, error);
        }
      });
    }
  }
  
  /**
   * 销毁迁移管理器
   */
  destroy() {
    // 清理事件监听器
    this.eventListeners = {
      migrationStarted: [],
      migrationProgress: [],
      migrationCompleted: [],
      migrationFailed: [],
      backupCreated: [],
      backupRestored: []
    };
  }
}

// 创建全局实例
const dataMigrationManager = new DataMigrationManager();

// 导出到全局命名空间
window.TodoDataMigration = {
  DataMigrationManager,
  dataMigrationManager
};

console.log('DataMigrationManager module loaded successfully');
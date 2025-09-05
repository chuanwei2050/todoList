/**
 * 数据层单元测试
 * 测试Task模型、TaskManager和Storage功能
 */

// 简单的测试框架
class SimpleTest {
  constructor() {
    this.tests = [];
    this.passed = 0;
    this.failed = 0;
  }
  
  test(name, testFunc) {
    this.tests.push({ name, testFunc });
  }
  
  async run() {
    console.log('='.repeat(50));
    console.log('开始运行数据层测试');
    console.log('='.repeat(50));
    
    for (const { name, testFunc } of this.tests) {
      try {
        await testFunc();
        console.log(`✓ ${name}`);
        this.passed++;
      } catch (error) {
        console.error(`✗ ${name}: ${error.message}`);
        this.failed++;
      }
    }
    
    console.log('='.repeat(50));
    console.log(`测试完成: ${this.passed} 通过, ${this.failed} 失败`);
    console.log('='.repeat(50));
    
    return this.failed === 0;
  }
}

// 断言工具
class Assert {
  static equal(actual, expected, message = '') {
    if (actual !== expected) {
      throw new Error(`${message || '值不相等'}: 期望 ${expected}, 实际 ${actual}`);
    }
  }
  
  static notEqual(actual, expected, message = '') {
    if (actual === expected) {
      throw new Error(`${message || '值应该不相等'}: 都是 ${actual}`);
    }
  }
  
  static true(value, message = '') {
    if (value !== true) {
      throw new Error(`${message || '应该为 true'}: 实际 ${value}`);
    }
  }
  
  static false(value, message = '') {
    if (value !== false) {
      throw new Error(`${message || '应该为 false'}: 实际 ${value}`);
    }
  }
  
  static isArray(value, message = '') {
    if (!Array.isArray(value)) {
      throw new Error(`${message || '应该是数组'}: 实际类型 ${typeof value}`);
    }
  }
  
  static isObject(value, message = '') {
    if (typeof value !== 'object' || value === null) {
      throw new Error(`${message || '应该是对象'}: 实际类型 ${typeof value}`);
    }
  }
  
  static throws(func, message = '') {
    try {
      func();
      throw new Error(`${message || '应该抛出异常'}: 但没有抛出异常`);
    } catch (error) {
      if (message && !error.message.includes(message)) {
        throw new Error(`抛出的异常不匹配: 期望包含 "${message}", 实际 "${error.message}"`);
      }
    }
  }
  
  static hasProperty(obj, prop, message = '') {
    if (!(prop in obj)) {
      throw new Error(`${message || '对象应该有属性'} ${prop}`);
    }
  }
  
  static lengthEqual(arr, expected, message = '') {
    if (arr.length !== expected) {
      throw new Error(`${message || '长度不匹配'}: 期望 ${expected}, 实际 ${arr.length}`);
    }
  }
}

// 清理和准备测试环境
function setupTestEnvironment() {
  // 清理localStorage
  if (typeof localStorage !== 'undefined') {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('todolist_')) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach(key => localStorage.removeItem(key));
  }
  
  console.log('测试环境已清理');
}

// 创建测试实例
const testRunner = new SimpleTest();

// ========== Task 模型测试 ==========
testRunner.test('Task: 创建基本任务', () => {
  const { Task } = window.TodoModels;
  const task = new Task('测试任务');
  
  Assert.hasProperty(task, 'id');
  Assert.hasProperty(task, 'text');
  Assert.hasProperty(task, 'completed');
  Assert.hasProperty(task, 'priority');
  Assert.hasProperty(task, 'createdAt');
  Assert.hasProperty(task, 'completedAt');
  
  Assert.equal(task.text, '测试任务');
  Assert.false(task.completed);
  Assert.equal(task.priority, 'medium');
  Assert.equal(task.completedAt, null);
  Assert.true(task.id.startsWith('task_'));
  Assert.true(task.createdAt > 0);
});

testRunner.test('Task: 创建高优先级任务', () => {
  const { Task } = window.TodoModels;
  const task = new Task('重要任务', null, 'high');
  
  Assert.equal(task.text, '重要任务');
  Assert.equal(task.priority, 'high');
});

testRunner.test('Task: 拒绝无效优先级', () => {
  const { Task } = window.TodoModels;
  Assert.throws(() => new Task('测试任务', null, 'invalid'), 'Priority must be one of');
});

testRunner.test('Task: 验证文本清理', () => {
  const { Task } = window.TodoModels;
  const task = new Task('  测试任务  ');
  Assert.equal(task.text, '测试任务');
});

testRunner.test('Task: 拒绝空文本', () => {
  const { Task } = window.TodoModels;
  Assert.throws(() => new Task(''), 'Task text is required');
  Assert.throws(() => new Task('   '), 'Task text is invalid');
});

testRunner.test('Task: 拒绝过长文本', () => {
  const { Task } = window.TodoModels;
  const longText = 'a'.repeat(201);
  Assert.throws(() => new Task(longText), 'Task text is invalid');
});

testRunner.test('Task: 完成任务', () => {
  const { Task } = window.TodoModels;
  const task = new Task('测试任务');
  
  Assert.false(task.completed);
  Assert.equal(task.completedAt, null);
  
  task.complete();
  
  Assert.true(task.completed);
  Assert.true(task.completedAt > 0);
  Assert.true(task.completedAt >= task.createdAt);
});

testRunner.test('Task: 取消完成任务', () => {
  const { Task } = window.TodoModels;
  const task = new Task('测试任务');
  
  task.complete();
  Assert.true(task.completed);
  
  task.uncomplete();
  Assert.false(task.completed);
  Assert.equal(task.completedAt, null);
});

testRunner.test('Task: 切换完成状态', () => {
  const { Task } = window.TodoModels;
  const task = new Task('测试任务');
  
  Assert.false(task.completed);
  
  task.toggle();
  Assert.true(task.completed);
  
  task.toggle();
  Assert.false(task.completed);
});

testRunner.test('Task: 更新文本', () => {
  const { Task } = window.TodoModels;
  const task = new Task('原始任务');
  
  Assert.true(task.updateText('新任务文本'));
  Assert.equal(task.text, '新任务文本');
  
  Assert.false(task.updateText(''));
  Assert.equal(task.text, '新任务文本'); // 应该保持不变
});

testRunner.test('Task: 更新优先级', () => {
  const { Task } = window.TodoModels;
  const task = new Task('测试任务');
  
  Assert.equal(task.priority, 'medium');
  Assert.true(task.updatePriority('high'));
  Assert.equal(task.priority, 'high');
  
  Assert.false(task.updatePriority('invalid'));
  Assert.equal(task.priority, 'high'); // 应该保持不变
});

testRunner.test('Task: JSON序列化和反序列化', () => {
  const { Task } = window.TodoModels;
  const originalTask = new Task('测试任务', null, 'high');
  originalTask.complete();
  
  const json = originalTask.toJSON();
  Assert.isObject(json);
  Assert.hasProperty(json, 'id');
  Assert.hasProperty(json, 'text');
  Assert.hasProperty(json, 'completed');
  Assert.hasProperty(json, 'priority');
  Assert.hasProperty(json, 'createdAt');
  Assert.hasProperty(json, 'completedAt');
  
  const restoredTask = Task.fromJSON(json);
  Assert.equal(restoredTask.id, originalTask.id);
  Assert.equal(restoredTask.text, originalTask.text);
  Assert.equal(restoredTask.completed, originalTask.completed);
  Assert.equal(restoredTask.priority, originalTask.priority);
  Assert.equal(restoredTask.createdAt, originalTask.createdAt);
  Assert.equal(restoredTask.completedAt, originalTask.completedAt);
});

testRunner.test('Task: 批量验证任务', () => {
  const { Task } = window.TodoModels;
  
  const validTasks = [
    { id: 'task_1', text: '任务1', completed: false, priority: 'medium', createdAt: Date.now() },
    { id: 'task_2', text: '任务2', completed: true, priority: 'high', createdAt: Date.now(), completedAt: Date.now() }
  ];
  
  const result = Task.validateTasks(validTasks);
  Assert.true(result.valid);
  Assert.equal(result.errors.length, 0);
  Assert.equal(result.validTasks.length, 2);
});

testRunner.test('Task: 验证无效任务数组', () => {
  const { Task } = window.TodoModels;
  
  const invalidTasks = [
    { id: 'task_1', text: '', completed: false, createdAt: Date.now() }, // 空文本
    { text: '任务2', completed: false, createdAt: Date.now() }, // 缺少ID
    { id: 'task_3', text: '任务3', completed: 'invalid', createdAt: Date.now() } // 无效completed
  ];
  
  const result = Task.validateTasks(invalidTasks);
  Assert.false(result.valid);
  Assert.true(result.errors.length > 0);
  Assert.equal(result.invalidCount, result.errors.length); // 使用实际的错误数量
});

// ========== AppState 模型测试 ==========
testRunner.test('AppState: 创建默认状态', () => {
  const { AppState } = window.TodoModels;
  const appState = new AppState();
  
  Assert.equal(appState.filter, 'all');
  Assert.true(appState.lastUpdated > 0);
  Assert.isObject(appState.settings);
  Assert.isObject(appState.stats);
});

testRunner.test('AppState: 设置过滤器', () => {
  const { AppState } = window.TodoModels;
  const appState = new AppState();
  
  Assert.true(appState.setFilter('active'));
  Assert.equal(appState.filter, 'active');
  
  Assert.true(appState.setFilter('completed'));
  Assert.equal(appState.filter, 'completed');
  
  Assert.false(appState.setFilter('invalid'));
  Assert.equal(appState.filter, 'completed'); // 应该保持不变
});

testRunner.test('AppState: 更新设置', () => {
  const { AppState } = window.TodoModels;
  const appState = new AppState();
  
  Assert.true(appState.updateSettings({ theme: 'dark' }));
  Assert.equal(appState.settings.theme, 'dark');
  
  Assert.false(appState.updateSettings({ theme: 'invalid' }));
  Assert.equal(appState.settings.theme, 'dark'); // 应该保持不变
});

testRunner.test('AppState: 更新统计信息', () => {
  const { AppState } = window.TodoModels;
  const appState = new AppState();
  
  appState.updateStats('create');
  Assert.equal(appState.stats.totalTasksCreated, 1);
  
  appState.updateStats('complete');
  Assert.equal(appState.stats.totalTasksCompleted, 1);
  
  appState.updateStats('delete');
  Assert.equal(appState.stats.totalTasksDeleted, 1);
});

// ========== Storage 测试 ==========
testRunner.test('StorageManager: 基本存储和读取', () => {
  const { storageManager } = window.TodoStorage;
  
  const testData = { test: 'value', number: 42 };
  
  Assert.true(storageManager.set('test_key', testData));
  const retrieved = storageManager.get('test_key');
  
  Assert.isObject(retrieved);
  Assert.equal(retrieved.test, 'value');
  Assert.equal(retrieved.number, 42);
});

testRunner.test('StorageManager: 默认值处理', () => {
  const { storageManager } = window.TodoStorage;
  
  const defaultValue = { default: true };
  const result = storageManager.get('nonexistent_key', defaultValue);
  
  Assert.isObject(result);
  Assert.equal(result.default, true);
});

testRunner.test('StorageManager: 数据验证', () => {
  const { storageManager } = window.TodoStorage;
  
  // 测试无效的任务数据
  const invalidTasks = [
    { id: 'invalid', completed: false, createdAt: Date.now() } // 缺少text字段
  ];
  
  Assert.false(storageManager.validateData('tasks', invalidTasks));
});

testRunner.test('StorageManager: 存储信息获取', () => {
  const { storageManager } = window.TodoStorage;
  
  const info = storageManager.getStorageInfo();
  Assert.isObject(info);
  Assert.hasProperty(info, 'available');
  Assert.hasProperty(info, 'used');
  Assert.hasProperty(info, 'total');
});

// ========== TaskManager 集成测试 ==========
testRunner.test('TaskManager: 创建和初始化', async () => {
  setupTestEnvironment(); // 清理环境
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  
  // 等待初始化完成
  await new Promise(resolve => setTimeout(resolve, 100));
  
  Assert.true(taskManager.isInitialized);
  Assert.isArray(taskManager.tasks);
  Assert.equal(taskManager.tasks.length, 0);
});

testRunner.test('TaskManager: 添加任务', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  const task = taskManager.addTask('新任务');
  Assert.isObject(task);
  Assert.equal(task.text, '新任务');
  Assert.equal(task.priority, 'medium');
  Assert.false(task.completed);
  Assert.equal(taskManager.tasks.length, 1);
});

testRunner.test('TaskManager: 添加高优先级任务', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  const task = taskManager.addTask('重要任务', 'high');
  Assert.isObject(task);
  Assert.equal(task.text, '重要任务');
  Assert.equal(task.priority, 'high');
  Assert.equal(taskManager.tasks.length, 1);
});

testRunner.test('TaskManager: 添加无效任务', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  const task = taskManager.addTask('');
  Assert.equal(task, null);
  Assert.equal(taskManager.tasks.length, 0);
});

testRunner.test('TaskManager: 切换任务状态', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  const task = taskManager.addTask('测试任务');
  const taskId = task.id;
  
  const toggledTask = taskManager.toggleTask(taskId);
  Assert.isObject(toggledTask);
  Assert.true(toggledTask.completed);
  
  const toggledAgain = taskManager.toggleTask(taskId);
  Assert.false(toggledAgain.completed);
});

testRunner.test('TaskManager: 删除任务', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  const task = taskManager.addTask('要删除的任务');
  Assert.equal(taskManager.tasks.length, 1);
  
  const deleted = taskManager.deleteTask(task.id);
  Assert.true(deleted);
  Assert.equal(taskManager.tasks.length, 0);
});

testRunner.test('TaskManager: removeTask别名', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  const task = taskManager.addTask('要删除的任务');
  Assert.equal(taskManager.tasks.length, 1);
  
  const deleted = taskManager.removeTask(task.id);
  Assert.true(deleted);
  Assert.equal(taskManager.tasks.length, 0);
});

testRunner.test('TaskManager: getAllTasks方法', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  taskManager.addTask('任务1');
  taskManager.addTask('任务2');
  
  const allTasks = taskManager.getAllTasks();
  Assert.isArray(allTasks);
  Assert.equal(allTasks.length, 2);
});

testRunner.test('TaskManager: getTasksByStatus方法', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  const task1 = taskManager.addTask('活跃任务');
  const task2 = taskManager.addTask('要完成的任务');
  taskManager.toggleTask(task2.id);
  
  const activeTasks = taskManager.getTasksByStatus('active');
  const completedTasks = taskManager.getTasksByStatus('completed');
  const allTasks = taskManager.getTasksByStatus('all');
  
  Assert.equal(activeTasks.length, 1);
  Assert.equal(completedTasks.length, 1);
  Assert.equal(allTasks.length, 2);
});

testRunner.test('TaskManager: getTaskStats方法', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  taskManager.addTask('任务1');
  taskManager.addTask('任务2');
  
  const stats = taskManager.getTaskStats();
  Assert.isObject(stats);
  Assert.hasProperty(stats, 'active');
  Assert.hasProperty(stats, 'completed');
  Assert.equal(stats.active, 2);
  Assert.equal(stats.completed, 0);
});

testRunner.test('TaskManager: 批量操作', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  // 添加多个任务
  const task1 = taskManager.addTask('任务1');
  const task2 = taskManager.addTask('任务2');
  const task3 = taskManager.addTask('任务3');
  
  Assert.equal(taskManager.tasks.length, 3);
  
  // 批量更新
  const updates = [
    { id: task1.id, updates: { completed: true } },
    { id: task2.id, updates: { text: '更新后的任务2' } }
  ];
  
  const results = taskManager.batchUpdateTasks(updates);
  Assert.equal(results.length, 2);
  Assert.true(results[0].success);
  Assert.true(results[1].success);
  
  // 验证更新结果
  const updatedTask1 = taskManager.findTaskById(task1.id);
  const updatedTask2 = taskManager.findTaskById(task2.id);
  
  Assert.true(updatedTask1.completed);
  Assert.equal(updatedTask2.text, '更新后的任务2');
});

testRunner.test('TaskManager: 搜索任务', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  taskManager.addTask('买苹果');
  taskManager.addTask('买香蕉');
  taskManager.addTask('写代码');
  
  const searchResults = taskManager.searchTasks('买');
  Assert.equal(searchResults.length, 2);
  
  const exactResults = taskManager.searchTasks('买苹果', { exactMatch: true });
  Assert.equal(exactResults.length, 1);
  Assert.equal(exactResults[0].text, '买苹果');
});

testRunner.test('TaskManager: 数据导出和导入', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  // 添加测试数据
  const task1 = taskManager.addTask('任务1');
  const task2 = taskManager.addTask('任务2');
  taskManager.toggleTask(task2.id); // 标记为完成
  
  // 导出数据
  const exportData = taskManager.exportData();
  Assert.isObject(exportData);
  Assert.hasProperty(exportData, 'tasks');
  Assert.equal(exportData.tasks.length, 2);
  
  // 清理数据
  setupTestEnvironment();
  
  // 创建新的管理器并导入数据
  const newTaskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  const importResult = newTaskManager.importData(exportData);
  Assert.true(importResult.success);
  Assert.equal(newTaskManager.tasks.length, 2);
  
  // 验证导入的数据
  const importedTask1 = newTaskManager.tasks.find(t => t.text === '任务1');
  const importedTask2 = newTaskManager.tasks.find(t => t.text === '任务2');
  
  Assert.isObject(importedTask1);
  Assert.isObject(importedTask2);
  Assert.false(importedTask1.completed);
  Assert.true(importedTask2.completed);
});

testRunner.test('TaskManager: 数据完整性检查和修复', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  // 添加正常任务
  taskManager.addTask('正常任务');
  
  // 手动破坏数据
  taskManager.tasks.push({
    id: '', // 无效ID
    text: '', // 无效文本
    completed: 'invalid', // 无效状态
    createdAt: -1, // 无效时间
    completedAt: null
  });
  
  // 检查完整性
  const integrity = taskManager.validateIntegrity();
  Assert.false(integrity.valid);
  Assert.true(integrity.issues.length > 0);
  
  // 修复数据
  const repairResult = taskManager.repairIntegrity();
  Assert.true(repairResult.success);
  Assert.true(repairResult.repaired > 0);
  
  // 再次检查
  const afterRepair = taskManager.validateIntegrity();
  Assert.true(afterRepair.valid);
  Assert.equal(afterRepair.issues.length, 0);
});

// ========== 性能测试 ==========
testRunner.test('性能测试: 处理1000+任务', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  const startTime = performance.now();
  
  // 批量添加1000个任务
  console.log('开始添加1000个任务...');
  const batchSize = 100;
  for (let batch = 0; batch < 10; batch++) {
    for (let i = 0; i < batchSize; i++) {
      const taskIndex = batch * batchSize + i;
      const priority = ['low', 'medium', 'high'][taskIndex % 3];
      taskManager.addTask(`性能测试任务 ${taskIndex + 1}`, priority);
    }
    // 每批次后稍作延迟，避免阻塞
    await new Promise(resolve => setTimeout(resolve, 1));
  }
  
  const addTime = performance.now();
  console.log(`添加1000个任务耗时: ${Math.round(addTime - startTime)}ms`);
  
  // 验证数量
  Assert.equal(taskManager.getAllTasks().length, 1000);
  
  // 测试过滤性能
  const filterStart = performance.now();
  const activeTasks = taskManager.getTasksByStatus('active');
  const filterTime = performance.now() - filterStart;
  console.log(`过滤1000个任务耗时: ${Math.round(filterTime)}ms`);
  
  Assert.equal(activeTasks.length, 1000);
  
  // 测试批量完成任务
  const toggleStart = performance.now();
  for (let i = 0; i < 100; i++) {
    taskManager.toggleTask(activeTasks[i].id);
  }
  const toggleTime = performance.now() - toggleStart;
  console.log(`切换100个任务状态耗时: ${Math.round(toggleTime)}ms`);
  
  // 测试搜索性能
  const searchStart = performance.now();
  const searchResults = taskManager.searchTasks('测试');
  const searchTime = performance.now() - searchStart;
  console.log(`搜索1000个任务耗时: ${Math.round(searchTime)}ms`);
  
  Assert.equal(searchResults.length, 1000); // 所有任务都包含"测试"
  
  // 测试导出性能
  const exportStart = performance.now();
  const exportData = taskManager.exportData();
  const exportTime = performance.now() - exportStart;
  console.log(`导出1000个任务耗时: ${Math.round(exportTime)}ms`);
  
  Assert.equal(exportData.tasks.length, 1000);
  
  const totalTime = performance.now() - startTime;
  console.log(`总测试时间: ${Math.round(totalTime)}ms`);
  
  // 性能阈值检查 (可以根据需求调整)
  Assert.true(addTime - startTime < 5000, '添加1000个任务应在5秒内完成');
  Assert.true(filterTime < 100, '过滤操作应在100ms内完成');
  Assert.true(searchTime < 100, '搜索操作应在100ms内完成');
  Assert.true(exportTime < 1000, '导出操作应在1秒内完成');
});

// 支持事件触发的测试运行
document.addEventListener('runV1Tests', async () => {
  // 确保所有依赖都已加载
  if (typeof window.TodoModels === 'undefined' || 
      typeof window.TodoStorage === 'undefined' || 
      typeof window.TodoTaskManager === 'undefined') {
    console.error('v1测试依赖未加载，请确保所有模块文件都已正确引入');
    return;
  }
  
  console.log('开始v1数据层测试...');
  const success = await testRunner.run();
  
  if (success) {
    console.log('🎉 所有v1测试通过！');
  } else {
    console.log('❌ 有v1测试失败，请检查代码');
  }
  
  // 清理测试环境
  setupTestEnvironment();
});

// 运行所有测试（保持向后兼容）
document.addEventListener('DOMContentLoaded', async () => {
  // 确保所有依赖都已加载
  if (typeof window.TodoModels === 'undefined' || 
      typeof window.TodoStorage === 'undefined' || 
      typeof window.TodoTaskManager === 'undefined') {
    console.error('测试依赖未加载，请确保所有模块文件都已正确引入');
    return;
  }
  
  // 检查是否是在测试运行器环境中
  if (!document.getElementById('runTestsBtn')) {
    console.log('开始数据层测试...');
    const success = await testRunner.run();
    
    if (success) {
      console.log('🎉 所有测试通过！');
    } else {
      console.log('❌ 有测试失败，请检查代码');
    }
    
    // 清理测试环境
    setupTestEnvironment();
  }
});
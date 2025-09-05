/**
 * v2数据架构单元测试
 * 测试新增的协作功能、优先级升级和数据迁移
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
    console.log('='.repeat(60));
    console.log('开始运行v2数据架构测试');
    console.log('='.repeat(60));
    
    for (const { name, testFunc } of this.tests) {
      try {
        await testFunc();
        console.log(`✓ ${name}`);
        this.passed++;
      } catch (error) {
        console.error(`✗ ${name}: ${error.message}`);
        console.error(error.stack);
        this.failed++;
      }
    }
    
    console.log('='.repeat(60));
    console.log(`v2测试完成: ${this.passed} 通过, ${this.failed} 失败`);
    console.log('='.repeat(60));
    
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
  
  static throws(func, expectedMessage = '', message = '') {
    try {
      func();
      throw new Error(`${message || '应该抛出异常'}: 但没有抛出异常`);
    } catch (error) {
      if (expectedMessage && !error.message.includes(expectedMessage)) {
        throw new Error(`抛出的异常不匹配: 期望包含 "${expectedMessage}", 实际 "${error.message}"`);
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
  
  static includes(arr, item, message = '') {
    if (!arr.includes(item)) {
      throw new Error(`${message || '数组应该包含元素'}: ${item}`);
    }
  }
  
  static null(value, message = '') {
    if (value !== null) {
      throw new Error(`${message || '应该为 null'}: 实际 ${value}`);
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
  
  console.log('v2测试环境已清理');
}

// 创建测试实例
const testRunner = new SimpleTest();

// ========== v2 Task模型测试 ==========

testRunner.test('Task v2: 创建带协作数据的任务', () => {
  const { Task } = window.TodoModels;
  
  const collaborationData = {
    assignee: 'user123',
    collaborators: ['user456', 'user789'],
    createdBy: 'creator001',
    updatedBy: 'creator001'
  };
  
  const task = new Task('团队任务', null, 'high', collaborationData);
  
  // 检查基本属性
  Assert.equal(task.text, '团队任务');
  Assert.equal(task.priority, 'high');
  Assert.equal(task.version, '2.0');
  
  // 检查协作属性
  Assert.equal(task.assignee, 'user123');
  Assert.isArray(task.collaborators);
  Assert.lengthEqual(task.collaborators, 2);
  Assert.includes(task.collaborators, 'user456');
  Assert.includes(task.collaborators, 'user789');
  Assert.equal(task.createdBy, 'creator001');
  Assert.equal(task.updatedBy, 'creator001');
  Assert.true(task.updatedAt > 0);
});

testRunner.test('Task v2: 支持urgent优先级', () => {
  const { Task } = window.TodoModels;
  
  const task = new Task('紧急任务', null, 'urgent');
  Assert.equal(task.priority, 'urgent');
  Assert.equal(task.getPriorityWeight(), 4);
  
  // 测试所有优先级权重
  const lowTask = new Task('低优先级', null, 'low');
  const medTask = new Task('中优先级', null, 'medium');
  const highTask = new Task('高优先级', null, 'high');
  
  Assert.equal(lowTask.getPriorityWeight(), 1);
  Assert.equal(medTask.getPriorityWeight(), 2);
  Assert.equal(highTask.getPriorityWeight(), 3);
});

testRunner.test('Task v2: 协作功能 - 任务分配', () => {
  const { Task } = window.TodoModels;
  const task = new Task('测试任务');
  
  // 初始状态
  Assert.null(task.assignee);
  Assert.false(task.isAssignedTo('user123'));
  
  // 分配任务
  Assert.true(task.assignTo('user123', 'manager'));
  Assert.equal(task.assignee, 'user123');
  Assert.equal(task.updatedBy, 'manager');
  Assert.true(task.isAssignedTo('user123'));
  Assert.false(task.isAssignedTo('user456'));
  
  // 取消分配
  Assert.true(task.unassign('manager'));
  Assert.null(task.assignee);
  Assert.false(task.isAssignedTo('user123'));
});

testRunner.test('Task v2: 协作功能 - 协作者管理', () => {
  const { Task } = window.TodoModels;
  const task = new Task('协作任务');
  
  // 初始状态
  Assert.isArray(task.collaborators);
  Assert.lengthEqual(task.collaborators, 0);
  Assert.false(task.isCollaborator('user123'));
  
  // 添加协作者
  Assert.true(task.addCollaborator('user123', 'manager'));
  Assert.lengthEqual(task.collaborators, 1);
  Assert.includes(task.collaborators, 'user123');
  Assert.true(task.isCollaborator('user123'));
  
  // 重复添加应该失败
  Assert.false(task.addCollaborator('user123', 'manager'));
  Assert.lengthEqual(task.collaborators, 1);
  
  // 添加第二个协作者
  Assert.true(task.addCollaborator('user456', 'manager'));
  Assert.lengthEqual(task.collaborators, 2);
  Assert.includes(task.collaborators, 'user456');
  
  // 移除协作者
  Assert.true(task.removeCollaborator('user123', 'manager'));
  Assert.lengthEqual(task.collaborators, 1);
  Assert.false(task.isCollaborator('user123'));
  Assert.true(task.isCollaborator('user456'));
  
  // 移除不存在的协作者应该失败
  Assert.false(task.removeCollaborator('user999', 'manager'));
  Assert.lengthEqual(task.collaborators, 1);
});

testRunner.test('Task v2: 访问权限检查', () => {
  const { Task } = window.TodoModels;
  
  const collaborationData = {
    assignee: 'assignee123',
    collaborators: ['collab456'],
    createdBy: 'creator789'
  };
  
  const task = new Task('权限测试任务', null, 'medium', collaborationData);
  
  // 检查不同用户的访问权限
  Assert.true(task.hasAccess('creator789')); // 创建者
  Assert.true(task.hasAccess('assignee123')); // 分配者
  Assert.true(task.hasAccess('collab456')); // 协作者
  Assert.false(task.hasAccess('stranger999')); // 无关用户
});

testRunner.test('Task v2: 更新操作记录updatedBy和updatedAt', () => {
  const { Task } = window.TodoModels;
  const task = new Task('测试任务', null, 'medium', { createdBy: 'original' });
  
  const originalUpdatedAt = task.updatedAt;
  const originalUpdatedBy = task.updatedBy;
  
  // 等待一毫秒确保时间戳不同
  setTimeout(() => {}, 1);
  
  // 更新文本
  Assert.true(task.updateText('新文本', 'editor1'));
  Assert.equal(task.text, '新文本');
  Assert.equal(task.updatedBy, 'editor1');
  Assert.true(task.updatedAt > originalUpdatedAt);
  
  // 更新优先级
  const beforePriorityUpdate = task.updatedAt;
  setTimeout(() => {}, 1);
  
  Assert.true(task.updatePriority('high', 'editor2'));
  Assert.equal(task.priority, 'high');
  Assert.equal(task.updatedBy, 'editor2');
  Assert.true(task.updatedAt > beforePriorityUpdate);
  
  // 完成任务
  const beforeComplete = task.updatedAt;
  setTimeout(() => {}, 1);
  
  task.complete('completer');
  Assert.true(task.completed);
  Assert.equal(task.updatedBy, 'completer');
  Assert.true(task.updatedAt > beforeComplete);
});

testRunner.test('Task v2: JSON序列化包含新字段', () => {
  const { Task } = window.TodoModels;
  
  const collaborationData = {
    assignee: 'user123',
    collaborators: ['user456', 'user789'],
    createdBy: 'creator001',
    updatedBy: 'updater002'
  };
  
  const task = new Task('序列化测试', null, 'urgent', collaborationData);
  const json = task.toJSON();
  
  // 检查v2字段是否包含在JSON中
  Assert.hasProperty(json, 'version');
  Assert.equal(json.version, '2.0');
  Assert.hasProperty(json, 'assignee');
  Assert.equal(json.assignee, 'user123');
  Assert.hasProperty(json, 'collaborators');
  Assert.isArray(json.collaborators);
  Assert.lengthEqual(json.collaborators, 2);
  Assert.hasProperty(json, 'createdBy');
  Assert.equal(json.createdBy, 'creator001');
  Assert.hasProperty(json, 'updatedBy');
  Assert.equal(json.updatedBy, 'updater002');
  Assert.hasProperty(json, 'updatedAt');
  Assert.true(json.updatedAt > 0);
});

// ========== 数据迁移测试 ==========

testRunner.test('数据迁移: v1数据自动升级到v2', () => {
  const { Task } = window.TodoModels;
  
  // 模拟v1数据
  const v1Data = {
    id: 'task_v1_123',
    text: 'v1任务',
    completed: false,
    priority: 'medium',
    createdAt: Date.now() - 1000,
    completedAt: null,
    version: '1.0'
  };
  
  const task = Task.fromJSON(v1Data);
  
  // 检查基本字段保持不变
  Assert.equal(task.id, 'task_v1_123');
  Assert.equal(task.text, 'v1任务');
  Assert.false(task.completed);
  Assert.equal(task.priority, 'medium');
  
  // 检查新字段有默认值
  Assert.equal(task.version, '2.0'); // 版本自动升级
  Assert.null(task.assignee);
  Assert.isArray(task.collaborators);
  Assert.lengthEqual(task.collaborators, 0);
  Assert.equal(task.createdBy, 'legacy');
  Assert.equal(task.updatedBy, 'legacy');
  Assert.true(task.updatedAt > 0);
});

testRunner.test('数据迁移: 缺少version字段的数据视为v1', () => {
  const { Task } = window.TodoModels;
  
  // 模拟没有version字段的旧数据
  const oldData = {
    id: 'task_old_456',
    text: '旧版本任务',
    completed: true,
    priority: 'high',
    createdAt: Date.now() - 2000,
    completedAt: Date.now() - 1000
    // 没有version字段
  };
  
  const task = Task.fromJSON(oldData);
  
  // 检查迁移后的状态
  Assert.equal(task.version, '2.0');
  Assert.equal(task.createdBy, 'legacy');
  Assert.equal(task.updatedBy, 'legacy');
  Assert.isArray(task.collaborators);
  Assert.lengthEqual(task.collaborators, 0);
  Assert.null(task.assignee);
});

testRunner.test('数据迁移: v2数据保持原样', () => {
  const { Task } = window.TodoModels;
  
  // 模拟完整的v2数据
  const v2Data = {
    id: 'task_v2_789',
    text: 'v2任务',
    completed: false,
    priority: 'urgent',
    createdAt: Date.now() - 3000,
    completedAt: null,
    version: '2.0',
    assignee: 'user123',
    collaborators: ['user456'],
    createdBy: 'creator789',
    updatedBy: 'editor001',
    updatedAt: Date.now() - 1000
  };
  
  const task = Task.fromJSON(v2Data);
  
  // 检查所有字段保持原值
  Assert.equal(task.version, '2.0');
  Assert.equal(task.assignee, 'user123');
  Assert.lengthEqual(task.collaborators, 1);
  Assert.includes(task.collaborators, 'user456');
  Assert.equal(task.createdBy, 'creator789');
  Assert.equal(task.updatedBy, 'editor001');
  Assert.equal(task.updatedAt, v2Data.updatedAt);
});

// ========== 存储层v2验证测试 ==========

testRunner.test('StorageManager: v2数据验证', () => {
  const { storageManager } = window.TodoStorage;
  
  // 有效的v2任务数据
  const validV2Tasks = [
    {
      id: 'task_1',
      text: 'v2任务1',
      completed: false,
      priority: 'urgent',
      createdAt: Date.now(),
      completedAt: null,
      version: '2.0',
      assignee: 'user123',
      collaborators: ['user456', 'user789'],
      createdBy: 'creator',
      updatedBy: 'editor',
      updatedAt: Date.now()
    }
  ];
  
  Assert.true(storageManager.validateData('tasks', validV2Tasks));
});

testRunner.test('StorageManager: v2数据验证拒绝无效字段', () => {
  const { storageManager } = window.TodoStorage;
  
  // 无效的v2任务数据
  const invalidV2Tasks = [
    {
      id: 'task_1',
      text: 'v2任务1',
      completed: false,
      priority: 'urgent',
      createdAt: Date.now(),
      completedAt: null,
      version: '2.0',
      assignee: '', // 空字符串无效
      collaborators: ['user456', ''], // 包含空字符串的协作者
      createdBy: null, // null无效
      updatedBy: 123, // 非字符串无效
      updatedAt: 'invalid' // 非数字无效
    }
  ];
  
  Assert.false(storageManager.validateData('tasks', invalidV2Tasks));
});

testRunner.test('StorageManager: urgent优先级验证', () => {
  const { storageManager } = window.TodoStorage;
  
  const tasksWithUrgent = [
    {
      id: 'task_urgent',
      text: '紧急任务',
      completed: false,
      priority: 'urgent', // v2支持urgent
      createdAt: Date.now(),
      completedAt: null,
      version: '2.0',
      assignee: null,
      collaborators: [],
      createdBy: 'user',
      updatedBy: 'user',
      updatedAt: Date.now()
    }
  ];
  
  Assert.true(storageManager.validateData('tasks', tasksWithUrgent));
  
  // v1数据不应该支持urgent
  const v1WithUrgent = [
    {
      id: 'task_v1',
      text: 'v1任务',
      completed: false,
      priority: 'urgent', // v1不支持urgent
      createdAt: Date.now(),
      completedAt: null,
      version: '1.0'
    }
  ];
  
  Assert.false(storageManager.validateData('tasks', v1WithUrgent));
});

// ========== TaskManager v2功能测试 ==========

testRunner.test('TaskManager v2: 新的addTask API - 对象参数', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  const task = taskManager.addTask('协作任务', {
    priority: 'urgent',
    assignee: 'user123',
    collaborators: ['user456'],
    createdBy: 'creator789'
  });
  
  Assert.isObject(task);
  Assert.equal(task.text, '协作任务');
  Assert.equal(task.priority, 'urgent');
  Assert.equal(task.assignee, 'user123');
  Assert.lengthEqual(task.collaborators, 1);
  Assert.includes(task.collaborators, 'user456');
  Assert.equal(task.createdBy, 'creator789');
});

testRunner.test('TaskManager v2: 新的addTask API - 向后兼容', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  // 旧的调用方式仍然工作
  const task1 = taskManager.addTask('传统任务', 'high');
  Assert.equal(task1.priority, 'high');
  Assert.equal(task1.createdBy, 'anonymous');
  
  // 旧的调用方式带协作选项
  const task2 = taskManager.addTask('传统协作任务', 'medium', {
    assignee: 'user123',
    createdBy: 'creator'
  });
  Assert.equal(task2.priority, 'medium');
  Assert.equal(task2.assignee, 'user123');
  Assert.equal(task2.createdBy, 'creator');
});

testRunner.test('TaskManager v2: 任务分配管理', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  const task = taskManager.addTask('待分配任务');
  const taskId = task.id;
  
  // 分配任务
  const assigned = taskManager.assignTask(taskId, 'user123', 'manager');
  Assert.isObject(assigned);
  Assert.equal(assigned.assignee, 'user123');
  Assert.equal(assigned.updatedBy, 'manager');
  
  // 取消分配
  const unassigned = taskManager.unassignTask(taskId, 'manager');
  Assert.isObject(unassigned);
  Assert.null(unassigned.assignee);
  
  // 分配给不存在的任务应返回null
  Assert.null(taskManager.assignTask('nonexistent', 'user'));
});

testRunner.test('TaskManager v2: 协作者管理', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  const task = taskManager.addTask('协作任务');
  const taskId = task.id;
  
  // 添加协作者
  const withCollab = taskManager.addCollaboratorToTask(taskId, 'user123', 'manager');
  Assert.isObject(withCollab);
  Assert.lengthEqual(withCollab.collaborators, 1);
  Assert.includes(withCollab.collaborators, 'user123');
  
  // 再添加一个协作者
  taskManager.addCollaboratorToTask(taskId, 'user456', 'manager');
  const updated = taskManager.findTaskById(taskId);
  Assert.lengthEqual(updated.collaborators, 2);
  
  // 移除协作者
  const removed = taskManager.removeCollaboratorFromTask(taskId, 'user123', 'manager');
  Assert.lengthEqual(removed.collaborators, 1);
  Assert.false(removed.collaborators.includes('user123'));
  Assert.includes(removed.collaborators, 'user456');
});

testRunner.test('TaskManager v2: 用户任务查询', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  // 创建不同类型的任务
  const task1 = taskManager.addTask('分配给用户1', { assignee: 'user1', createdBy: 'admin' });
  const task2 = taskManager.addTask('用户1创建的任务', { createdBy: 'user1' });
  const task3 = taskManager.addTask('协作任务', { 
    collaborators: ['user1'], 
    createdBy: 'admin' 
  });
  const task4 = taskManager.addTask('无关任务', { createdBy: 'admin' });
  
  // 测试分配查询
  const assignedTasks = taskManager.getTasksAssignedTo('user1');
  Assert.lengthEqual(assignedTasks, 1);
  Assert.equal(assignedTasks[0].id, task1.id);
  
  // 测试协作查询
  const collabTasks = taskManager.getTasksWithCollaborator('user1');
  Assert.lengthEqual(collabTasks, 1);
  Assert.equal(collabTasks[0].id, task3.id);
  
  // 测试全权限查询
  const userTasks = taskManager.getTasksForUser('user1');
  Assert.lengthEqual(userTasks, 3); // 分配的、创建的、协作的
  
  const taskIds = userTasks.map(t => t.id);
  Assert.includes(taskIds, task1.id);
  Assert.includes(taskIds, task2.id);
  Assert.includes(taskIds, task3.id);
});

testRunner.test('TaskManager v2: 优先级查询和排序', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  // 创建不同优先级的任务
  taskManager.addTask('紧急任务1', 'urgent');
  taskManager.addTask('高优先级任务', 'high');
  taskManager.addTask('紧急任务2', 'urgent');
  taskManager.addTask('普通任务', 'medium');
  taskManager.addTask('低优先级任务', 'low');
  
  // 按优先级查询
  const urgentTasks = taskManager.getTasksByPriority('urgent');
  Assert.lengthEqual(urgentTasks, 2);
  urgentTasks.forEach(task => {
    Assert.equal(task.priority, 'urgent');
  });
  
  const highTasks = taskManager.getTasksByPriority('high');
  Assert.lengthEqual(highTasks, 1);
  Assert.equal(highTasks[0].priority, 'high');
  
  // 按优先级排序（降序）
  const sortedDesc = taskManager.getTasksSortedByPriority('desc');
  Assert.lengthEqual(sortedDesc, 5);
  Assert.equal(sortedDesc[0].priority, 'urgent'); // 最高优先级在前
  Assert.equal(sortedDesc[4].priority, 'low'); // 最低优先级在后
  
  // 按优先级排序（升序）
  const sortedAsc = taskManager.getTasksSortedByPriority('asc');
  Assert.lengthEqual(sortedAsc, 5);
  Assert.equal(sortedAsc[0].priority, 'low'); // 最低优先级在前
  Assert.equal(sortedAsc[4].priority, 'urgent'); // 最高优先级在后
});

// ========== 向后兼容性测试 ==========

testRunner.test('向后兼容性: v1数据在TaskManager中正常工作', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const { storageManager } = window.TodoStorage;
  
  // 模拟现有的v1数据
  const v1Tasks = [
    {
      id: 'task_v1_1',
      text: 'v1任务1',
      completed: false,
      priority: 'high',
      createdAt: Date.now() - 2000,
      completedAt: null,
      version: '1.0'
    },
    {
      id: 'task_v1_2',
      text: 'v1任务2',
      completed: true,
      priority: 'medium',
      createdAt: Date.now() - 3000,
      completedAt: Date.now() - 1000,
      version: '1.0'
    }
  ];
  
  // 预先存储v1数据
  storageManager.set('tasks', v1Tasks);
  
  // 创建TaskManager，应该自动加载并迁移数据
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  Assert.equal(taskManager.tasks.length, 2);
  
  // 检查迁移后的数据
  const migratedTasks = taskManager.getAllTasks();
  migratedTasks.forEach(task => {
    Assert.equal(task.version, '2.0'); // 版本已升级
    Assert.equal(task.createdBy, 'legacy'); // 设置了默认值
    Assert.equal(task.updatedBy, 'legacy');
    Assert.isArray(task.collaborators);
    Assert.null(task.assignee);
  });
  
  // 检查数据完整性
  const task1 = migratedTasks.find(t => t.text === 'v1任务1');
  const task2 = migratedTasks.find(t => t.text === 'v1任务2');
  
  Assert.isObject(task1);
  Assert.isObject(task2);
  Assert.false(task1.completed);
  Assert.true(task2.completed);
  Assert.equal(task1.priority, 'high');
  Assert.equal(task2.priority, 'medium');
});

testRunner.test('向后兼容性: 现有API继续工作', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  // 现有的简单API调用
  const task1 = taskManager.addTask('简单任务');
  Assert.isObject(task1);
  Assert.equal(task1.priority, 'medium');
  
  const task2 = taskManager.addTask('高优先级任务', 'high');
  Assert.equal(task2.priority, 'high');
  
  // 现有的方法仍然工作
  Assert.true(taskManager.toggleTask(task1.id).completed);
  Assert.true(taskManager.deleteTask(task2.id));
  Assert.equal(taskManager.getAllTasks().length, 1);
  
  // 统计方法仍然工作
  const stats = taskManager.getTaskStats();
  Assert.hasProperty(stats, 'active');
  Assert.hasProperty(stats, 'completed');
});

// ========== 性能测试 ==========

testRunner.test('性能测试: v2数据处理性能', async () => {
  setupTestEnvironment();
  
  const { TaskManager } = window.TodoTaskManager;
  const taskManager = new TaskManager();
  await new Promise(resolve => setTimeout(resolve, 100));
  
  const startTime = performance.now();
  
  // 创建500个v2任务（包含协作数据）
  console.log('开始创建500个v2任务...');
  for (let i = 0; i < 500; i++) {
    const priority = ['low', 'medium', 'high', 'urgent'][i % 4];
    const hasAssignee = i % 3 === 0;
    const hasCollaborators = i % 5 === 0;
    
    const options = { 
      priority,
      createdBy: 'creator'
    };
    
    if (hasAssignee) {
      options.assignee = `user${i % 10}`;
    }
    
    if (hasCollaborators) {
      options.collaborators = [`collab${i % 5}`, `collab${(i + 1) % 5}`];
    }
    
    taskManager.addTask(`v2性能测试任务 ${i + 1}`, options);
  }
  
  const addTime = performance.now() - startTime;
  console.log(`创建500个v2任务耗时: ${Math.round(addTime)}ms`);
  
  // 测试协作查询性能
  const queryStart = performance.now();
  const userTasks = taskManager.getTasksForUser('user1');
  const queryTime = performance.now() - queryStart;
  console.log(`协作查询耗时: ${Math.round(queryTime)}ms, 找到${userTasks.length}个任务`);
  
  // 测试优先级排序性能
  const sortStart = performance.now();
  const sortedTasks = taskManager.getTasksSortedByPriority();
  const sortTime = performance.now() - sortStart;
  console.log(`优先级排序耗时: ${Math.round(sortTime)}ms`);
  
  // 性能断言
  Assert.true(addTime < 3000, '创建500个v2任务应在3秒内完成');
  Assert.true(queryTime < 50, '协作查询应在50ms内完成');
  Assert.true(sortTime < 50, '优先级排序应在50ms内完成');
  Assert.equal(sortedTasks.length, 500);
  
  const totalTime = performance.now() - startTime;
  console.log(`v2性能测试总耗时: ${Math.round(totalTime)}ms`);
});

// 支持事件触发的v2测试运行
document.addEventListener('runV2Tests', async () => {
  // 确保所有依赖都已加载
  if (typeof window.TodoModels === 'undefined' || 
      typeof window.TodoStorage === 'undefined' || 
      typeof window.TodoTaskManager === 'undefined') {
    console.error('v2测试依赖未加载，请确保所有模块文件都已正确引入');
    return;
  }
  
  console.log('开始v2数据架构测试...');
  const success = await testRunner.run();
  
  if (success) {
    console.log('🎉 所有v2测试通过！数据架构升级成功！');
  } else {
    console.log('❌ 有v2测试失败，请检查数据架构升级代码');
  }
  
  // 清理测试环境
  setupTestEnvironment();
});

// 运行所有v2测试（保持向后兼容）
document.addEventListener('DOMContentLoaded', async () => {
  // 确保所有依赖都已加载
  if (typeof window.TodoModels === 'undefined' || 
      typeof window.TodoStorage === 'undefined' || 
      typeof window.TodoTaskManager === 'undefined') {
    console.error('v2测试依赖未加载，请确保所有模块文件都已正确引入');
    return;
  }
  
  // 检查是否是在测试运行器环境中，或者是否是单独运行v2测试
  if (!document.getElementById('runTestsBtn') && 
      window.location.href.includes('v2-test') || 
      document.title.includes('v2')) {
    console.log('开始v2数据架构测试...');
    const success = await testRunner.run();
    
    if (success) {
      console.log('🎉 所有v2测试通过！数据架构升级成功！');
    } else {
      console.log('❌ 有v2测试失败，请检查数据架构升级代码');
    }
    
    // 清理测试环境
    setupTestEnvironment();
  }
});
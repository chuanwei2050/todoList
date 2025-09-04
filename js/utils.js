/**
 * 工具函数模块
 * 提供通用的辅助函数和常量
 */

// ===== 常量定义 =====
const STORAGE_KEYS = {
  TASKS: 'todolist_tasks',
  APP_STATE: 'todolist_app_state'
};

const TASK_STATUS = {
  ACTIVE: 'active',
  COMPLETED: 'completed'
};

const FILTER_TYPES = {
  ALL: 'all',
  ACTIVE: 'active',
  COMPLETED: 'completed'
};

// ===== ID生成工具 =====
/**
 * 生成唯一的任务ID
 * @returns {string} UUID格式的字符串
 */
function generateTaskId() {
  return 'task_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}

// ===== 时间工具函数 =====
/**
 * 获取当前时间戳
 * @returns {number} Unix时间戳
 */
function getCurrentTimestamp() {
  return Date.now();
}

/**
 * 格式化时间显示
 * @param {number} timestamp - Unix时间戳
 * @returns {string} 格式化的时间字符串
 */
function formatDateTime(timestamp) {
  const date = new Date(timestamp);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const taskDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  
  // 判断是否为今天
  if (taskDate.getTime() === today.getTime()) {
    return `今天 ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
  }
  
  // 判断是否为昨天
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (taskDate.getTime() === yesterday.getTime()) {
    return `昨天 ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
  }
  
  // 其他日期
  return `${date.getMonth() + 1}/${date.getDate()} ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
}

// ===== 数据验证工具 =====
/**
 * 验证任务文本是否有效
 * @param {string} text - 任务文本
 * @returns {boolean} 是否有效
 */
function isValidTaskText(text) {
  return typeof text === 'string' && text.trim().length > 0 && text.trim().length <= 200;
}

/**
 * 清理任务文本
 * @param {string} text - 原始文本
 * @returns {string} 清理后的文本
 */
function sanitizeTaskText(text) {
  if (typeof text !== 'string') return '';
  return text.trim().substring(0, 200);
}

// ===== LocalStorage工具函数 =====
/**
 * 从LocalStorage获取数据
 * @param {string} key - 存储键
 * @param {*} defaultValue - 默认值
 * @returns {*} 存储的数据或默认值
 */
function getFromStorage(key, defaultValue = null) {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : defaultValue;
  } catch (error) {
    console.warn(`Failed to get data from localStorage for key: ${key}`, error);
    return defaultValue;
  }
}

/**
 * 保存数据到LocalStorage
 * @param {string} key - 存储键
 * @param {*} value - 要保存的值
 * @returns {boolean} 是否保存成功
 */
function saveToStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.warn(`Failed to save data to localStorage for key: ${key}`, error);
    return false;
  }
}

/**
 * 从LocalStorage删除数据
 * @param {string} key - 存储键
 * @returns {boolean} 是否删除成功
 */
function removeFromStorage(key) {
  try {
    localStorage.removeItem(key);
    return true;
  } catch (error) {
    console.warn(`Failed to remove data from localStorage for key: ${key}`, error);
    return false;
  }
}

/**
 * 检查LocalStorage是否可用
 * @returns {boolean} 是否可用
 */
function isStorageAvailable() {
  try {
    const testKey = '__storage_test__';
    localStorage.setItem(testKey, 'test');
    localStorage.removeItem(testKey);
    return true;
  } catch (error) {
    return false;
  }
}

// ===== DOM操作工具 =====
/**
 * 安全地获取DOM元素
 * @param {string} selector - CSS选择器
 * @returns {Element|null} DOM元素或null
 */
function $(selector) {
  return document.querySelector(selector);
}

/**
 * 获取所有匹配的DOM元素
 * @param {string} selector - CSS选择器
 * @returns {NodeList} DOM元素列表
 */
function $$(selector) {
  return document.querySelectorAll(selector);
}

/**
 * 创建DOM元素
 * @param {string} tagName - 标签名
 * @param {Object} attributes - 属性对象
 * @param {string|Element|Element[]} content - 内容
 * @returns {Element} 创建的DOM元素
 */
function createElement(tagName, attributes = {}, content = '') {
  const element = document.createElement(tagName);
  
  // 设置属性
  Object.entries(attributes).forEach(([key, value]) => {
    if (key === 'className') {
      element.className = value;
    } else if (key === 'dataset') {
      Object.entries(value).forEach(([dataKey, dataValue]) => {
        element.dataset[dataKey] = dataValue;
      });
    } else {
      element.setAttribute(key, value);
    }
  });
  
  // 设置内容
  if (typeof content === 'string') {
    element.textContent = content;
  } else if (content instanceof Element) {
    element.appendChild(content);
  } else if (Array.isArray(content)) {
    content.forEach(child => {
      if (child instanceof Element) {
        element.appendChild(child);
      }
    });
  }
  
  return element;
}

// ===== 事件处理工具 =====
/**
 * 防抖函数
 * @param {Function} func - 要防抖的函数
 * @param {number} wait - 等待时间(毫秒)
 * @returns {Function} 防抖后的函数
 */
function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func.apply(this, args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

/**
 * 节流函数
 * @param {Function} func - 要节流的函数
 * @param {number} limit - 时间限制(毫秒)
 * @returns {Function} 节流后的函数
 */
function throttle(func, limit) {
  let inThrottle;
  return function executedFunction(...args) {
    if (!inThrottle) {
      func.apply(this, args);
      inThrottle = true;
      setTimeout(() => inThrottle = false, limit);
    }
  };
}

// ===== 数组操作工具 =====
/**
 * 根据ID查找数组中的项
 * @param {Array} array - 数组
 * @param {string} id - ID
 * @returns {Object|null} 找到的项或null
 */
function findById(array, id) {
  return array.find(item => item.id === id) || null;
}

/**
 * 根据ID从数组中移除项
 * @param {Array} array - 数组
 * @param {string} id - ID
 * @returns {Array} 新数组
 */
function removeById(array, id) {
  return array.filter(item => item.id !== id);
}

/**
 * 根据ID更新数组中的项
 * @param {Array} array - 数组
 * @param {string} id - ID
 * @param {Object} updates - 更新对象
 * @returns {Array} 新数组
 */
function updateById(array, id, updates) {
  return array.map(item => 
    item.id === id ? { ...item, ...updates } : item
  );
}

// ===== 错误处理工具 =====
/**
 * 安全执行函数，捕获错误
 * @param {Function} func - 要执行的函数
 * @param {*} fallback - 错误时的备用值
 * @returns {*} 执行结果或备用值
 */
function safeExecute(func, fallback = null) {
  try {
    return func();
  } catch (error) {
    console.error('Safe execute error:', error);
    return fallback;
  }
}

/**
 * 显示用户友好的错误消息
 * @param {string} message - 错误消息
 * @param {number} duration - 显示时长(毫秒)
 */
function showErrorMessage(message, duration = 3000) {
  // 这里可以实现更复杂的错误消息显示逻辑
  // 暂时使用console.error，后续可以改为UI提示
  console.error('User Error:', message);
  
  // 可以在这里添加UI错误提示的逻辑
  // 比如显示一个临时的错误提示框
}

// ===== 导出所有工具函数和常量 =====
// 在支持ES6模块的环境中，可以使用export
// export { ... }

// 在当前的全局环境中，将函数添加到全局对象
window.TodoUtils = {
  // 常量
  STORAGE_KEYS,
  TASK_STATUS,
  FILTER_TYPES,
  
  // ID生成
  generateTaskId,
  
  // 时间工具
  getCurrentTimestamp,
  formatDateTime,
  
  // 数据验证
  isValidTaskText,
  sanitizeTaskText,
  
  // 存储工具
  getFromStorage,
  saveToStorage,
  removeFromStorage,
  isStorageAvailable,
  
  // DOM工具
  $,
  $$,
  createElement,
  
  // 事件工具
  debounce,
  throttle,
  
  // 数组工具
  findById,
  removeById,
  updateById,
  
  // 错误处理
  safeExecute,
  showErrorMessage
};
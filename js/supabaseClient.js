/**
 * Supabase客户端初始化模块
 * 负责初始化Supabase连接并提供云存储服务
 * 设计为可选依赖，不影响核心功能运行
 */

/**
 * Supabase配置管理类
 */
class SupabaseConfig {
  constructor() {
    // 默认配置 - 实际使用时应该从环境变量或配置文件读取
    this.defaultConfig = {
      url: '', // 将在运行时从环境变量读取
      anonKey: '', // 将在运行时从环境变量读取
      options: {
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false
        },
        global: {
          headers: {
            'X-Client-Info': 'todolist-vanilla-js'
          }
        }
      }
    };
    
    this.isConfigured = false;
    this.configSource = 'none';
  }
  
  /**
   * 从环境变量加载配置
   */
  loadFromEnvironment() {
    try {
      // 检查是否有内联配置（通过script标签的data属性）
      const supabaseScript = document.querySelector('script[data-supabase-url]');
      if (supabaseScript) {
        this.defaultConfig.url = supabaseScript.dataset.supabaseUrl;
        this.defaultConfig.anonKey = supabaseScript.dataset.supabaseAnonKey;
        this.configSource = 'script-data';
        this.isConfigured = true;
        return true;
      }
      
      // 检查全局配置对象
      if (window.SUPABASE_CONFIG) {
        Object.assign(this.defaultConfig, window.SUPABASE_CONFIG);
        this.configSource = 'window-config';
        this.isConfigured = true;
        return true;
      }
      
      // 尝试从localStorage读取配置（开发环境）
      const savedConfig = localStorage.getItem('supabase_config');
      if (savedConfig) {
        const config = JSON.parse(savedConfig);
        Object.assign(this.defaultConfig, config);
        this.configSource = 'localStorage';
        this.isConfigured = true;
        return true;
      }
      
      console.warn('No Supabase configuration found');\n      return false;\n    } catch (error) {\n      console.error('Failed to load Supabase configuration:', error);\n      return false;\n    }\n  }\n  \n  /**\n   * 验证配置有效性\n   */\n  validateConfig() {\n    const { url, anonKey } = this.defaultConfig;\n    \n    if (!url || !url.startsWith('https://')) {\n      throw new Error('Invalid or missing Supabase URL');\n    }\n    \n    if (!anonKey || anonKey.length < 50) {\n      throw new Error('Invalid or missing Supabase anonymous key');\n    }\n    \n    return true;\n  }\n  \n  /**\n   * 获取配置\n   */\n  getConfig() {\n    if (!this.isConfigured) {\n      throw new Error('Supabase not configured');\n    }\n    \n    return { ...this.defaultConfig };\n  }\n  \n  /**\n   * 获取配置状态\n   */\n  getStatus() {\n    return {\n      configured: this.isConfigured,\n      source: this.configSource,\n      url: this.defaultConfig.url ? this.defaultConfig.url.substring(0, 20) + '...' : 'Not set'\n    };\n  }\n}\n\n/**\n * Supabase客户端管理类\n */\nclass SupabaseClientManager {\n  constructor() {\n    this.client = null;\n    this.isInitialized = false;\n    this.initializationError = null;\n    this.config = new SupabaseConfig();\n    \n    // 连接状态跟踪\n    this.isConnected = false;\n    this.lastConnectionCheck = 0;\n    this.connectionCheckInterval = 30000; // 30秒\n    \n    // 事件监听器\n    this.eventListeners = {\n      initialized: [],\n      connectionChanged: [],\n      error: []\n    };\n  }\n  \n  /**\n   * 初始化Supabase客户端\n   */\n  async initialize() {\n    try {\n      // 检查Supabase库是否可用\n      if (typeof window.supabase === 'undefined') {\n        throw new Error('Supabase library not loaded. Please include the Supabase JS client.');\n      }\n      \n      // 加载配置\n      if (!this.config.loadFromEnvironment()) {\n        throw new Error('Supabase configuration not found');\n      }\n      \n      // 验证配置\n      this.config.validateConfig();\n      \n      // 创建客户端\n      const config = this.config.getConfig();\n      this.client = window.supabase.createClient(config.url, config.anonKey, config.options);\n      \n      // 测试连接\n      await this.testConnection();\n      \n      // 设置认证状态监听\n      this.setupAuthListener();\n      \n      this.isInitialized = true;\n      this.isConnected = true;\n      \n      console.log('Supabase client initialized successfully');\n      this.emitEvent('initialized', { client: this.client });\n      \n      // 启动连接状态监控\n      this.startConnectionMonitoring();\n      \n      return true;\n    } catch (error) {\n      this.initializationError = error;\n      console.error('Failed to initialize Supabase client:', error);\n      this.emitEvent('error', { type: 'initialization', error });\n      return false;\n    }\n  }\n  \n  /**\n   * 测试数据库连接\n   */\n  async testConnection() {\n    try {\n      // 尝试查询用户信息（这不需要特殊权限）\n      const { data, error } = await this.client.auth.getSession();\n      \n      if (error && error.status !== 401) {\n        // 401是正常的，表示用户未登录但连接正常\n        throw error;\n      }\n      \n      this.lastConnectionCheck = Date.now();\n      return true;\n    } catch (error) {\n      console.error('Supabase connection test failed:', error);\n      throw new Error(`Database connection failed: ${error.message}`);\n    }\n  }\n  \n  /**\n   * 设置认证状态监听器\n   */\n  setupAuthListener() {\n    if (!this.client) return;\n    \n    this.client.auth.onAuthStateChange((event, session) => {\n      console.log('Supabase auth state changed:', event, session?.user?.id);\n      \n      // 通知其他组件认证状态变化\n      if (window.TodoAuth && window.TodoAuth.authManager) {\n        // 可以在这里同步Supabase的认证状态到AuthManager\n        // 但目前我们让AuthManager负责Supabase认证管理\n      }\n    });\n  }\n  \n  /**\n   * 启动连接状态监控\n   */\n  startConnectionMonitoring() {\n    // 定期检查连接状态\n    setInterval(async () => {\n      try {\n        await this.testConnection();\n        \n        if (!this.isConnected) {\n          this.isConnected = true;\n          this.emitEvent('connectionChanged', { connected: true });\n        }\n      } catch (error) {\n        if (this.isConnected) {\n          this.isConnected = false;\n          this.emitEvent('connectionChanged', { connected: false, error });\n        }\n      }\n    }, this.connectionCheckInterval);\n  }\n  \n  /**\n   * 获取客户端实例\n   */\n  getClient() {\n    if (!this.isInitialized || !this.client) {\n      throw new Error('Supabase client not initialized');\n    }\n    return this.client;\n  }\n  \n  /**\n   * 检查是否可用\n   */\n  isAvailable() {\n    return this.isInitialized && this.client && this.isConnected;\n  }\n  \n  /**\n   * 获取状态信息\n   */\n  getStatus() {\n    return {\n      initialized: this.isInitialized,\n      connected: this.isConnected,\n      lastConnectionCheck: this.lastConnectionCheck,\n      config: this.config.getStatus(),\n      error: this.initializationError?.message\n    };\n  }\n  \n  /**\n   * 添加事件监听器\n   */\n  addEventListener(event, listener) {\n    if (this.eventListeners[event]) {\n      this.eventListeners[event].push(listener);\n    }\n  }\n  \n  /**\n   * 移除事件监听器\n   */\n  removeEventListener(event, listener) {\n    if (this.eventListeners[event]) {\n      const index = this.eventListeners[event].indexOf(listener);\n      if (index > -1) {\n        this.eventListeners[event].splice(index, 1);\n      }\n    }\n  }\n  \n  /**\n   * 触发事件\n   */\n  emitEvent(event, data) {\n    if (this.eventListeners[event]) {\n      this.eventListeners[event].forEach(listener => {\n        try {\n          listener(data);\n        } catch (error) {\n          console.error(`Error in Supabase event listener for ${event}:`, error);\n        }\n      });\n    }\n  }\n  \n  /**\n   * 销毁客户端\n   */\n  destroy() {\n    if (this.client) {\n      // Supabase客户端没有显式的destroy方法，但我们可以清理引用\n      this.client = null;\n    }\n    \n    this.isInitialized = false;\n    this.isConnected = false;\n    this.eventListeners = {\n      initialized: [],\n      connectionChanged: [],\n      error: []\n    };\n    \n    console.log('Supabase client destroyed');\n  }\n}\n\n// 创建全局实例\nconst supabaseClientManager = new SupabaseClientManager();\n\n// 自动初始化（如果可能的话）\n(async () => {\n  try {\n    // 等待DOM加载完成\n    if (document.readyState === 'loading') {\n      await new Promise(resolve => {\n        document.addEventListener('DOMContentLoaded', resolve);\n      });\n    }\n    \n    // 短暂延迟确保所有脚本加载完成\n    setTimeout(async () => {\n      const success = await supabaseClientManager.initialize();\n      if (success) {\n        // 将客户端暴露到全局作用域\n        window.supabaseClient = supabaseClientManager.getClient();\n        console.log('Supabase client available globally as window.supabaseClient');\n      } else {\n        console.warn('Supabase client initialization failed, cloud features will be unavailable');\n      }\n    }, 500);\n  } catch (error) {\n    console.error('Error during Supabase auto-initialization:', error);\n  }\n})();\n\n// 导出到全局命名空间\nwindow.SupabaseClient = {\n  SupabaseConfig,\n  SupabaseClientManager,\n  supabaseClientManager\n};\n\nconsole.log('Supabase client module loaded');
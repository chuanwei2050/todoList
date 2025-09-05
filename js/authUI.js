/**
 * 认证UI控制器
 * 管理认证相关的界面交互和用户体验
 */

/**
 * 认证UI控制器类
 */
class AuthUIController {
  constructor() {
    // 检查依赖
    if (typeof window.TodoAuth === 'undefined') {
      console.error('TodoAuth not available, AuthUIController will be limited');
      return;
    }
    
    if (typeof window.TodoDataMigration === 'undefined') {
      console.warn('TodoDataMigration not available, migration features will be disabled');
    }
    
    // 依赖引用
    this.authManager = window.TodoAuth.authManager;
    this.migrationManager = window.TodoDataMigration?.dataMigrationManager;
    
    // UI元素引用
    this.elements = {};
    this.currentForm = 'signIn'; // 'signIn', 'signUp', 'resetPassword'
    this.isModalOpen = false;
    
    // 验证规则
    this.validationRules = {
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
      password: /^.{6,}$/, // 至少6位
      displayName: /^.{1,50}$/ // 1-50字符
    };
    
    this.initialize();
  }
  
  /**
   * 初始化UI控制器
   */
  initialize() {
    try {
      // 获取DOM元素引用
      this.initializeElements();
      
      // 绑定事件监听器
      this.bindEventListeners();
      
      // 监听认证状态变化
      this.setupAuthStateListeners();
      
      // 初始化UI状态
      this.updateUIState();
      
      console.log('AuthUIController initialized successfully');
    } catch (error) {
      console.error('AuthUIController initialization failed:', error);
    }
  }
  
  /**
   * 获取DOM元素引用
   */
  initializeElements() {
    // 状态指示器
    this.elements.anonymousIndicator = document.getElementById('anonymousIndicator');
    this.elements.authenticatedIndicator = document.getElementById('authenticatedIndicator');
    this.elements.authPromptBtn = document.getElementById('authPromptBtn');
    this.elements.userDisplayName = document.getElementById('userDisplayName');
    this.elements.userAvatar = document.getElementById('userAvatar');
    this.elements.userMenuBtn = document.getElementById('userMenuBtn');
    this.elements.userDropdown = document.getElementById('userDropdown');
    this.elements.signOutBtn = document.getElementById('signOutBtn');
    
    // 模态对话框
    this.elements.authModal = document.getElementById('authModal');
    this.elements.authModalTitle = document.getElementById('authModalTitle');
    this.elements.closeAuthModal = document.getElementById('closeAuthModal');
    this.elements.modalOverlay = this.elements.authModal?.querySelector('.modal-overlay');
    
    // 表单
    this.elements.signInForm = document.getElementById('signInForm');
    this.elements.signUpForm = document.getElementById('signUpForm');
    this.elements.resetPasswordForm = document.getElementById('resetPasswordForm');
    
    // 表单切换
    this.elements.switchToSignUp = document.getElementById('switchToSignUp');
    this.elements.switchToSignIn = document.getElementById('switchToSignIn');
    this.elements.forgotPasswordBtn = document.getElementById('forgotPasswordBtn');
    this.elements.backToSignInBtn = document.getElementById('backToSignInBtn');
    
    // 表单输入
    this.elements.signInEmail = document.getElementById('signInEmail');
    this.elements.signInPassword = document.getElementById('signInPassword');
    this.elements.signUpEmail = document.getElementById('signUpEmail');
    this.elements.signUpDisplayName = document.getElementById('signUpDisplayName');
    this.elements.signUpPassword = document.getElementById('signUpPassword');
    this.elements.signUpPasswordConfirm = document.getElementById('signUpPasswordConfirm');
    this.elements.resetEmail = document.getElementById('resetEmail');
    
    // 按钮
    this.elements.signInSubmit = document.getElementById('signInSubmit');
    this.elements.signUpSubmit = document.getElementById('signUpSubmit');
    this.elements.resetSubmit = document.getElementById('resetSubmit');
    
    // 状态和通知
    this.elements.migrationNotice = document.getElementById('migrationNotice');
    this.elements.authStatusMessage = document.getElementById('authStatusMessage');
    this.elements.notificationContainer = document.getElementById('notificationContainer');
  }
  
  /**
   * 绑定事件监听器
   */
  bindEventListeners() {
    // 认证提示按钮
    this.elements.authPromptBtn?.addEventListener('click', () => {
      this.openAuthModal('signIn');
    });
    
    // 用户菜单
    this.elements.userMenuBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleUserDropdown();
    });
    
    // 登出按钮
    this.elements.signOutBtn?.addEventListener('click', () => {
      this.handleSignOut();
    });
    
    // 模态对话框关闭
    this.elements.closeAuthModal?.addEventListener('click', () => {
      this.closeAuthModal();
    });
    
    this.elements.modalOverlay?.addEventListener('click', () => {
      this.closeAuthModal();
    });
    
    // ESC键关闭模态框
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isModalOpen) {
        this.closeAuthModal();
      }
    });
    
    // 点击外部关闭下拉菜单
    document.addEventListener('click', () => {
      if (this.elements.userDropdown?.style.display === 'block') {
        this.elements.userDropdown.style.display = 'none';
      }
    });
    
    // 表单切换
    this.elements.switchToSignUp?.addEventListener('click', () => {
      this.switchForm('signUp');
    });
    
    this.elements.switchToSignIn?.addEventListener('click', () => {
      this.switchForm('signIn');
    });
    
    this.elements.forgotPasswordBtn?.addEventListener('click', () => {
      this.switchForm('resetPassword');
    });
    
    this.elements.backToSignInBtn?.addEventListener('click', () => {
      this.switchForm('signIn');
    });
    
    // 表单提交
    this.elements.signInForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.handleSignIn();
    });
    
    this.elements.signUpForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.handleSignUp();
    });
    
    this.elements.resetPasswordForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.handleResetPassword();
    });
    
    // 实时验证
    this.setupRealTimeValidation();
  }
  
  /**
   * 设置认证状态监听器
   */
  setupAuthStateListeners() {
    if (!this.authManager) return;
    
    // 认证状态变化
    this.authManager.addEventListener('authStateChanged', (data) => {
      this.updateUIState(data);
    });
    
    // 用户登录成功
    this.authManager.addEventListener('userSignedIn', (data) => {
      this.handleSignInSuccess(data);
    });
    
    // 用户登出
    this.authManager.addEventListener('userSignedOut', () => {
      this.handleSignOutSuccess();
    });
    
    // 认证错误
    this.authManager.addEventListener('authError', (data) => {
      this.handleAuthError(data);
    });
    
    // 迁移事件监听
    if (this.migrationManager) {
      this.migrationManager.addEventListener('migrationProgress', (data) => {
        this.handleMigrationProgress(data);
      });
      
      this.migrationManager.addEventListener('migrationCompleted', (data) => {
        this.handleMigrationCompleted(data);
      });
    }
  }
  
  /**
   * 更新UI状态
   */
  updateUIState(authData = null) {
    const user = authData?.user || this.authManager?.getCurrentUser();
    const isAuthenticated = this.authManager?.isUserAuthenticated() || false;
    
    if (isAuthenticated && user) {
      // 显示已认证状态
      this.showAuthenticatedState(user);
    } else {
      // 显示匿名状态
      this.showAnonymousState();
    }
  }
  
  /**
   * 显示已认证状态
   */
  showAuthenticatedState(user) {
    if (this.elements.anonymousIndicator) {
      this.elements.anonymousIndicator.style.display = 'none';
    }
    
    if (this.elements.authenticatedIndicator) {
      this.elements.authenticatedIndicator.style.display = 'flex';
    }
    
    // 更新用户信息
    if (this.elements.userDisplayName) {
      this.elements.userDisplayName.textContent = user.getDisplayName();
    }
    
    if (this.elements.userAvatar && user.avatarUrl) {
      this.elements.userAvatar.src = user.avatarUrl;
      this.elements.userAvatar.style.display = 'block';
    } else if (this.elements.userAvatar) {
      this.elements.userAvatar.style.display = 'none';
    }
  }
  
  /**
   * 显示匿名状态
   */
  showAnonymousState() {
    if (this.elements.anonymousIndicator) {
      this.elements.anonymousIndicator.style.display = 'flex';
    }
    
    if (this.elements.authenticatedIndicator) {
      this.elements.authenticatedIndicator.style.display = 'none';
    }
  }
  
  /**
   * 打开认证模态框
   */
  openAuthModal(formType = 'signIn') {
    if (!this.elements.authModal) return;
    
    // 检查是否有匿名数据需要迁移
    const hasAnonymousData = this.migrationManager?.hasAnonymousDataToMigrate() || false;
    if (hasAnonymousData && this.elements.migrationNotice) {
      this.elements.migrationNotice.style.display = 'flex';
    }
    
    this.elements.authModal.style.display = 'flex';
    this.isModalOpen = true;
    this.switchForm(formType);
    
    // 焦点管理
    setTimeout(() => {
      if (formType === 'signIn' && this.elements.signInEmail) {
        this.elements.signInEmail.focus();
      } else if (formType === 'signUp' && this.elements.signUpEmail) {
        this.elements.signUpEmail.focus();
      }
    }, 100);
  }
  
  /**
   * 关闭认证模态框
   */
  closeAuthModal() {
    if (!this.elements.authModal) return;
    
    this.elements.authModal.style.display = 'none';
    this.isModalOpen = false;
    
    // 重置表单
    this.resetAllForms();
    
    // 隐藏状态消息
    if (this.elements.authStatusMessage) {
      this.elements.authStatusMessage.style.display = 'none';
    }
  }
  
  /**
   * 切换表单
   */
  switchForm(formType) {
    this.currentForm = formType;
    
    // 隐藏所有表单
    const forms = [this.elements.signInForm, this.elements.signUpForm, this.elements.resetPasswordForm];
    forms.forEach(form => {
      if (form) form.style.display = 'none';
    });
    
    // 隐藏表单切换链接
    if (this.elements.switchToSignUp) this.elements.switchToSignUp.style.display = 'none';
    if (this.elements.switchToSignIn) this.elements.switchToSignIn.style.display = 'none';
    
    // 显示目标表单和相应的切换链接
    switch (formType) {
      case 'signIn':
        this.elements.authModalTitle.textContent = '用户登录';
        this.elements.signInForm.style.display = 'block';
        this.elements.switchToSignUp.style.display = 'block';
        break;
      case 'signUp':
        this.elements.authModalTitle.textContent = '用户注册';
        this.elements.signUpForm.style.display = 'block';
        this.elements.switchToSignIn.style.display = 'block';
        break;
      case 'resetPassword':
        this.elements.authModalTitle.textContent = '重置密码';
        this.elements.resetPasswordForm.style.display = 'block';
        this.elements.switchToSignIn.style.display = 'block';
        break;
    }
    
    // 清除验证错误
    this.clearValidationErrors();
  }
  
  /**
   * 处理登录
   */
  async handleSignIn() {
    if (!this.authManager) return;
    
    const email = this.elements.signInEmail.value.trim();
    const password = this.elements.signInPassword.value;
    
    // 验证输入
    if (!this.validateSignInForm(email, password)) return;
    
    // 显示加载状态
    this.setButtonLoading('signIn', true);
    
    try {
      const result = await this.authManager.signIn(email, password);
      
      // 登录成功由事件监听器处理
      console.log('Sign in successful:', result);
      
    } catch (error) {
      this.showAuthError('登录失败: ' + (error.message || '未知错误'));
      this.setButtonLoading('signIn', false);
    }
  }
  
  /**
   * 处理注册
   */
  async handleSignUp() {
    if (!this.authManager) return;
    
    const email = this.elements.signUpEmail.value.trim();
    const displayName = this.elements.signUpDisplayName.value.trim();
    const password = this.elements.signUpPassword.value;
    const passwordConfirm = this.elements.signUpPasswordConfirm.value;
    
    // 验证输入
    if (!this.validateSignUpForm(email, displayName, password, passwordConfirm)) return;
    
    // 显示加载状态
    this.setButtonLoading('signUp', true);
    
    try {
      const result = await this.authManager.signUp(email, password, {
        displayName: displayName || undefined
      });
      
      if (result.needsVerification) {
        this.showAuthMessage('注册成功！请查收邮箱验证邮件', 'info');
      } else {
        this.showAuthMessage('注册成功！', 'success');
      }
      
      // 切换到登录表单
      setTimeout(() => {
        this.switchForm('signIn');
        this.elements.signInEmail.value = email;
      }, 2000);
      
    } catch (error) {
      this.showAuthError('注册失败: ' + (error.message || '未知错误'));
    } finally {
      this.setButtonLoading('signUp', false);
    }
  }
  
  /**
   * 处理密码重置
   */
  async handleResetPassword() {
    if (!this.authManager) return;
    
    const email = this.elements.resetEmail.value.trim();
    
    if (!this.validateEmail(email)) {
      this.showFormError('resetEmail', '请输入有效的邮箱地址');
      return;
    }
    
    this.setButtonLoading('reset', true);
    
    try {
      const result = await this.authManager.resetPassword(email);
      this.showAuthMessage(result.message, 'success');
      
      setTimeout(() => {
        this.switchForm('signIn');
      }, 2000);
      
    } catch (error) {
      this.showAuthError('重置失败: ' + (error.message || '未知错误'));
    } finally {
      this.setButtonLoading('reset', false);
    }
  }
  
  /**
   * 处理登出
   */
  async handleSignOut() {
    if (!this.authManager) return;
    
    // 隐藏下拉菜单
    if (this.elements.userDropdown) {
      this.elements.userDropdown.style.display = 'none';
    }
    
    try {
      await this.authManager.signOut();
      this.showNotification('已成功登出', 'info');
    } catch (error) {
      this.showNotification('登出失败: ' + error.message, 'error');
    }
  }
  
  /**
   * 处理登录成功
   */
  async handleSignInSuccess(data) {
    this.showAuthMessage('登录成功！', 'success');
    
    // 检查是否需要数据迁移
    if (this.migrationManager?.hasAnonymousDataToMigrate()) {
      try {
        this.showAuthMessage('正在迁移本地数据...', 'info');
        
        const migrationResult = await this.migrationManager.migrateToAuthenticatedUser(
          data.user.id,
          data.user
        );
        
        if (migrationResult.success) {
          this.showAuthMessage(
            `数据迁移完成！${migrationResult.message}`, 
            'success'
          );
        }
      } catch (error) {
        console.error('Migration failed:', error);
        this.showAuthMessage('数据迁移失败，但登录成功', 'error');
      }
    }
    
    // 延迟关闭模态框
    setTimeout(() => {
      this.closeAuthModal();
    }, 1500);
  }
  
  /**
   * 处理登出成功
   */
  handleSignOutSuccess() {
    this.updateUIState();
  }
  
  /**
   * 处理认证错误
   */
  handleAuthError(data) {
    const errorMessages = {
      'Invalid login credentials': '邮箱或密码错误',
      'User already registered': '用户已存在',
      'Password should be at least 6 characters': '密码至少需要6位字符',
      'Invalid email': '邮箱格式不正确'
    };
    
    const message = errorMessages[data.error.message] || data.error.message || '认证失败';
    this.showAuthError(message);
  }
  
  /**
   * 处理迁移进度
   */
  handleMigrationProgress(data) {
    if (data.phase === 'complete') return;
    
    this.showAuthMessage(
      `${data.message} (${data.progress}%)`, 
      'info'
    );
  }
  
  /**
   * 处理迁移完成
   */
  handleMigrationCompleted(data) {
    this.showNotification(
      `数据迁移完成！成功迁移 ${data.taskCount} 个任务`, 
      'success'
    );
  }
  
  /**
   * 表单验证
   */
  validateSignInForm(email, password) {
    let isValid = true;
    
    if (!this.validateEmail(email)) {
      this.showFormError('signInEmail', '请输入有效的邮箱地址');
      isValid = false;
    }
    
    if (!password) {
      this.showFormError('signInPassword', '请输入密码');
      isValid = false;
    }
    
    return isValid;
  }
  
  validateSignUpForm(email, displayName, password, passwordConfirm) {
    let isValid = true;
    
    if (!this.validateEmail(email)) {
      this.showFormError('signUpEmail', '请输入有效的邮箱地址');
      isValid = false;
    }
    
    if (displayName && !this.validationRules.displayName.test(displayName)) {
      this.showFormError('signUpDisplayName', '显示名称长度应在1-50字符之间');
      isValid = false;
    }
    
    if (!this.validationRules.password.test(password)) {
      this.showFormError('signUpPassword', '密码至少需要6位字符');
      isValid = false;
    }
    
    if (password !== passwordConfirm) {
      this.showFormError('signUpPasswordConfirm', '两次输入的密码不一致');
      isValid = false;
    }
    
    return isValid;
  }
  
  validateEmail(email) {
    return this.validationRules.email.test(email);
  }
  
  /**
   * 设置实时验证
   */
  setupRealTimeValidation() {
    // 邮箱验证
    [this.elements.signInEmail, this.elements.signUpEmail, this.elements.resetEmail].forEach(input => {
      if (input) {
        input.addEventListener('blur', () => {
          if (input.value && !this.validateEmail(input.value)) {
            this.showFormError(input.id, '请输入有效的邮箱地址');
          } else {
            this.clearFormError(input.id);
          }
        });
      }
    });
    
    // 密码确认验证
    if (this.elements.signUpPasswordConfirm) {
      this.elements.signUpPasswordConfirm.addEventListener('blur', () => {
        const password = this.elements.signUpPassword.value;
        const confirm = this.elements.signUpPasswordConfirm.value;
        
        if (confirm && password !== confirm) {
          this.showFormError('signUpPasswordConfirm', '两次输入的密码不一致');
        } else {
          this.clearFormError('signUpPasswordConfirm');
        }
      });
    }
  }
  
  /**
   * UI辅助方法
   */
  toggleUserDropdown() {
    if (!this.elements.userDropdown) return;
    
    const isVisible = this.elements.userDropdown.style.display === 'block';
    this.elements.userDropdown.style.display = isVisible ? 'none' : 'block';
  }
  
  setButtonLoading(buttonType, loading) {
    const buttonMap = {
      signIn: this.elements.signInSubmit,
      signUp: this.elements.signUpSubmit,
      reset: this.elements.resetSubmit
    };
    
    const button = buttonMap[buttonType];
    if (!button) return;
    
    const textSpan = button.querySelector('.btn-text');
    const loadingSpan = button.querySelector('.btn-loading');
    
    if (loading) {
      button.disabled = true;
      if (textSpan) textSpan.style.display = 'none';
      if (loadingSpan) loadingSpan.style.display = 'block';
    } else {
      button.disabled = false;
      if (textSpan) textSpan.style.display = 'block';
      if (loadingSpan) loadingSpan.style.display = 'none';
    }
  }
  
  showFormError(inputId, message) {
    const errorElement = document.getElementById(inputId + 'Error');
    if (errorElement) {
      errorElement.textContent = message;
      errorElement.classList.add('show');
    }
    
    const inputElement = document.getElementById(inputId);
    if (inputElement) {
      inputElement.style.borderColor = 'var(--danger-color)';
    }
  }
  
  clearFormError(inputId) {
    const errorElement = document.getElementById(inputId + 'Error');
    if (errorElement) {
      errorElement.classList.remove('show');
    }
    
    const inputElement = document.getElementById(inputId);
    if (inputElement) {
      inputElement.style.borderColor = '';
    }
  }
  
  clearValidationErrors() {
    const errorElements = document.querySelectorAll('.form-error');
    errorElements.forEach(el => el.classList.remove('show'));
    
    const inputElements = document.querySelectorAll('.form-input');
    inputElements.forEach(el => el.style.borderColor = '');
  }
  
  showAuthMessage(message, type = 'info') {
    if (!this.elements.authStatusMessage) return;
    
    const statusIcon = this.elements.authStatusMessage.querySelector('.status-icon');
    const statusText = this.elements.authStatusMessage.querySelector('.status-text');
    
    // 设置图标
    const icons = {
      success: '✅',
      error: '❌',
      info: 'ℹ️'
    };
    
    if (statusIcon) statusIcon.textContent = icons[type] || icons.info;
    if (statusText) statusText.textContent = message;
    
    // 设置样式类
    this.elements.authStatusMessage.className = `auth-status-message ${type}`;
    this.elements.authStatusMessage.style.display = 'flex';
  }
  
  showAuthError(message) {
    this.showAuthMessage(message, 'error');
  }
  
  showNotification(message, type = 'info') {
    if (!this.elements.notificationContainer) return;
    
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.innerHTML = `
      <span class="notification-icon">${type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️'}</span>
      <span class="notification-text">${message}</span>
    `;
    
    this.elements.notificationContainer.appendChild(notification);
    
    // 自动移除
    setTimeout(() => {
      if (notification.parentNode) {
        notification.parentNode.removeChild(notification);
      }
    }, 5000);
  }
  
  resetAllForms() {
    [this.elements.signInForm, this.elements.signUpForm, this.elements.resetPasswordForm].forEach(form => {
      if (form) form.reset();
    });
    
    this.clearValidationErrors();
    
    // 重置按钮状态
    ['signIn', 'signUp', 'reset'].forEach(type => {
      this.setButtonLoading(type, false);
    });
  }
  
  /**
   * 销毁UI控制器
   */
  destroy() {
    // 清理事件监听器等资源
    console.log('AuthUIController destroyed');
  }
}

// 创建全局实例
let authUIController = null;

// DOM加载完成后初始化
document.addEventListener('DOMContentLoaded', () => {
  authUIController = new AuthUIController();
});

// 导出到全局命名空间
window.TodoAuthUI = {
  AuthUIController,
  authUIController: () => authUIController
};

console.log('AuthUI module loaded successfully');
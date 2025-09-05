/**
 * 移动端触摸交互处理模块
 * 专门处理滑动、长按、触摸反馈等移动端交互
 */

window.TouchHandler = (function() {
  'use strict';
  
  // 触摸配置常量
  const TOUCH_CONFIG = {
    // 滑动配置
    SWIPE_THRESHOLD: 40,          // 最小滑动距离
    SWIPE_VELOCITY_THRESHOLD: 0.3, // 滑动速度阈值 (px/ms)
    SWIPE_MAX_DISTANCE: 80,       // 最大滑动距离
    SWIPE_RESISTANCE: 0.8,        // 滑动阻力系数
    
    // 长按配置
    LONG_PRESS_DURATION: 500,     // 长按触发时间 (ms)
    LONG_PRESS_TOLERANCE: 10,     // 长按容差距离 (px)
    
    // 触摸反馈
    TOUCH_FEEDBACK_DURATION: 150, // 触摸反馈持续时间
    RIPPLE_DURATION: 600,         // 波纹动画持续时间
    
    // 触摸检测
    TOUCH_START_THRESHOLD: 5,     // 触摸开始检测阈值
    
    // 动画
    ANIMATION_DURATION: 300,      // 标准动画时长
    SPRING_DAMPING: 0.8          // 弹簧阻尼
  };
  
  /**
   * 触摸事件管理器
   */
  class TouchEventManager {
    constructor() {
      this.activeTouch = null;
      this.touchStartTime = 0;
      this.touchStartPosition = { x: 0, y: 0 };
      this.currentPosition = { x: 0, y: 0 };
      this.lastPosition = { x: 0, y: 0 };
      this.velocity = { x: 0, y: 0 };
      this.isActive = false;
      this.longPressTimer = null;
      this.touchType = null; // 'swipe', 'longpress', 'tap'
      
      this.setupTouchListeners();
    }
    
    /**
     * 设置全局触摸监听器
     */
    setupTouchListeners() {
      // 防止iOS Safari的橡皮筋效果
      document.addEventListener('touchmove', (e) => {
        if (e.target.closest('.task-item.swiping')) {
          e.preventDefault();
        }
      }, { passive: false });
      
      // 防止双击缩放
      let lastTouchEnd = 0;
      document.addEventListener('touchend', (e) => {
        const now = Date.now();
        if (now - lastTouchEnd <= 300) {
          e.preventDefault();
        }
        lastTouchEnd = now;
      }, false);
    }
    
    /**
     * 获取触摸点位置
     */
    getTouchPosition(touch) {
      return {
        x: touch.clientX,
        y: touch.clientY
      };
    }
    
    /**
     * 计算两点间距离
     */
    getDistance(pos1, pos2) {
      return Math.sqrt(
        Math.pow(pos2.x - pos1.x, 2) + 
        Math.pow(pos2.y - pos1.y, 2)
      );
    }
    
    /**
     * 计算速度
     */
    calculateVelocity(distance, time) {
      return time > 0 ? distance / time : 0;
    }
    
    /**
     * 判断是否为水平滑动
     */
    isHorizontalSwipe(startPos, currentPos) {
      const deltaX = Math.abs(currentPos.x - startPos.x);
      const deltaY = Math.abs(currentPos.y - startPos.y);
      return deltaX > deltaY && deltaX > TOUCH_CONFIG.TOUCH_START_THRESHOLD;
    }
    
    /**
     * 重置触摸状态
     */
    reset() {
      this.activeTouch = null;
      this.isActive = false;
      this.touchType = null;
      this.clearLongPressTimer();
      this.touchStartTime = 0;
    }
    
    /**
     * 清除长按定时器
     */
    clearLongPressTimer() {
      if (this.longPressTimer) {
        clearTimeout(this.longPressTimer);
        this.longPressTimer = null;
      }
    }
  }
  
  /**
   * 滑动手势处理器
   */
  class SwipeGestureHandler {
    constructor(element, options = {}) {
      this.element = element;
      this.options = {
        onSwipeLeft: options.onSwipeLeft || null,
        onSwipeRight: options.onSwipeRight || null,
        onSwipeStart: options.onSwipeStart || null,
        onSwipeMove: options.onSwipeMove || null,
        onSwipeEnd: options.onSwipeEnd || null,
        onSwipeCancel: options.onSwipeCancel || null,
        threshold: options.threshold || TOUCH_CONFIG.SWIPE_THRESHOLD,
        maxDistance: options.maxDistance || TOUCH_CONFIG.SWIPE_MAX_DISTANCE,
        resistance: options.resistance || TOUCH_CONFIG.SWIPE_RESISTANCE
      };
      
      this.touchManager = new TouchEventManager();
      this.currentTransform = 0;
      this.isSwipeActive = false;
      
      this.bindEvents();
    }
    
    /**
     * 绑定事件监听器
     */
    bindEvents() {
      this.element.addEventListener('touchstart', this.handleTouchStart.bind(this), { passive: false });
      this.element.addEventListener('touchmove', this.handleTouchMove.bind(this), { passive: false });
      this.element.addEventListener('touchend', this.handleTouchEnd.bind(this), { passive: false });
      this.element.addEventListener('touchcancel', this.handleTouchCancel.bind(this), { passive: false });
    }
    
    /**
     * 处理触摸开始
     */
    handleTouchStart(e) {
      if (e.touches.length !== 1) return;
      
      const touch = e.touches[0];
      this.touchManager.activeTouch = touch.identifier;
      this.touchManager.touchStartPosition = this.touchManager.getTouchPosition(touch);
      this.touchManager.currentPosition = { ...this.touchManager.touchStartPosition };
      this.touchManager.touchStartTime = Date.now();
      this.touchManager.isActive = true;
      
      // 添加触摸开始样式
      this.element.classList.add('touch-active');
      
      if (this.options.onSwipeStart) {
        this.options.onSwipeStart(e);
      }
    }
    
    /**
     * 处理触摸移动
     */
    handleTouchMove(e) {
      if (!this.touchManager.isActive) return;
      
      const touch = Array.from(e.touches).find(t => t.identifier === this.touchManager.activeTouch);
      if (!touch) return;
      
      this.touchManager.lastPosition = { ...this.touchManager.currentPosition };
      this.touchManager.currentPosition = this.touchManager.getTouchPosition(touch);
      
      // 判断是否为水平滑动
      if (!this.isSwipeActive && 
          this.touchManager.isHorizontalSwipe(this.touchManager.touchStartPosition, this.touchManager.currentPosition)) {
        this.isSwipeActive = true;
        this.element.classList.add('swiping');
        e.preventDefault(); // 防止页面滚动
      }
      
      if (this.isSwipeActive) {
        e.preventDefault();
        
        const deltaX = this.touchManager.currentPosition.x - this.touchManager.touchStartPosition.x;
        const resistedDelta = this.applyResistance(deltaX);
        
        // 限制滑动距离
        this.currentTransform = Math.max(
          -this.options.maxDistance,
          Math.min(this.options.maxDistance, resistedDelta)
        );
        
        // 应用变换
        this.applyTransform(this.currentTransform);
        
        // 更新滑动状态类
        this.updateSwipeClasses(this.currentTransform);
        
        if (this.options.onSwipeMove) {
          this.options.onSwipeMove(this.currentTransform, deltaX);
        }
      }
    }
    
    /**
     * 处理触摸结束
     */
    handleTouchEnd(e) {
      if (!this.touchManager.isActive) return;
      
      const touch = Array.from(e.changedTouches).find(t => t.identifier === this.touchManager.activeTouch);
      if (!touch) return;
      
      const endTime = Date.now();
      const duration = endTime - this.touchManager.touchStartTime;
      const deltaX = this.touchManager.currentPosition.x - this.touchManager.touchStartPosition.x;
      const velocity = this.touchManager.calculateVelocity(Math.abs(deltaX), duration);
      
      // 判断滑动操作
      const shouldTriggerSwipe = Math.abs(deltaX) > this.options.threshold || 
                                velocity > TOUCH_CONFIG.SWIPE_VELOCITY_THRESHOLD;
      
      if (this.isSwipeActive && shouldTriggerSwipe) {
        if (deltaX < 0 && this.options.onSwipeLeft) {
          this.options.onSwipeLeft(deltaX, velocity);
        } else if (deltaX > 0 && this.options.onSwipeRight) {
          this.options.onSwipeRight(deltaX, velocity);
        }
      } else {
        // 未达到阈值，重置状态
        this.resetSwipe();
      }
      
      if (this.options.onSwipeEnd) {
        this.options.onSwipeEnd(deltaX, velocity, shouldTriggerSwipe);
      }
      
      this.cleanup();
    }
    
    /**
     * 处理触摸取消
     */
    handleTouchCancel(e) {
      this.resetSwipe();
      this.cleanup();
      
      if (this.options.onSwipeCancel) {
        this.options.onSwipeCancel();
      }
    }
    
    /**
     * 应用阻力效果
     */
    applyResistance(delta) {
      const resistance = this.options.resistance;
      if (Math.abs(delta) <= this.options.threshold) {
        return delta;
      }
      
      const excess = Math.abs(delta) - this.options.threshold;
      const resistedExcess = excess * resistance;
      return delta > 0 ? this.options.threshold + resistedExcess : -this.options.threshold - resistedExcess;
    }
    
    /**
     * 应用变换
     */
    applyTransform(delta) {
      this.element.style.transform = `translateX(${delta}px)`;
    }
    
    /**
     * 更新滑动状态类
     */
    updateSwipeClasses(delta) {
      this.element.classList.remove('swipe-left', 'swipe-right');
      
      if (delta < -TOUCH_CONFIG.TOUCH_START_THRESHOLD) {
        this.element.classList.add('swipe-left');
      } else if (delta > TOUCH_CONFIG.TOUCH_START_THRESHOLD) {
        this.element.classList.add('swipe-right');
      }
    }
    
    /**
     * 重置滑动状态
     */
    resetSwipe() {
      this.element.style.transform = '';
      this.element.style.transition = `transform ${TOUCH_CONFIG.ANIMATION_DURATION}ms ease-out`;
      
      setTimeout(() => {
        this.element.style.transition = '';
      }, TOUCH_CONFIG.ANIMATION_DURATION);
    }
    
    /**
     * 清理状态
     */
    cleanup() {
      this.element.classList.remove('touch-active', 'swiping', 'swipe-left', 'swipe-right');
      this.touchManager.reset();
      this.isSwipeActive = false;
      this.currentTransform = 0;
    }
    
    /**
     * 销毁处理器
     */
    destroy() {
      this.element.removeEventListener('touchstart', this.handleTouchStart);
      this.element.removeEventListener('touchmove', this.handleTouchMove);
      this.element.removeEventListener('touchend', this.handleTouchEnd);
      this.element.removeEventListener('touchcancel', this.handleTouchCancel);
      this.cleanup();
    }
  }
  
  /**
   * 长按手势处理器
   */
  class LongPressGestureHandler {
    constructor(element, options = {}) {
      this.element = element;
      this.options = {
        onLongPress: options.onLongPress || null,
        onLongPressStart: options.onLongPressStart || null,
        onLongPressEnd: options.onLongPressEnd || null,
        duration: options.duration || TOUCH_CONFIG.LONG_PRESS_DURATION,
        tolerance: options.tolerance || TOUCH_CONFIG.LONG_PRESS_TOLERANCE
      };
      
      this.touchManager = new TouchEventManager();
      this.isLongPressActive = false;
      
      this.bindEvents();
    }
    
    /**
     * 绑定事件监听器
     */
    bindEvents() {
      this.element.addEventListener('touchstart', this.handleTouchStart.bind(this), { passive: false });
      this.element.addEventListener('touchmove', this.handleTouchMove.bind(this), { passive: false });
      this.element.addEventListener('touchend', this.handleTouchEnd.bind(this), { passive: false });
      this.element.addEventListener('touchcancel', this.handleTouchCancel.bind(this), { passive: false });
    }
    
    /**
     * 处理触摸开始
     */
    handleTouchStart(e) {
      if (e.touches.length !== 1) return;
      
      const touch = e.touches[0];
      this.touchManager.activeTouch = touch.identifier;
      this.touchManager.touchStartPosition = this.touchManager.getTouchPosition(touch);
      this.touchManager.touchStartTime = Date.now();
      this.touchManager.isActive = true;
      
      // 启动长按定时器
      this.touchManager.longPressTimer = setTimeout(() => {
        if (this.touchManager.isActive && !this.isLongPressActive) {
          this.triggerLongPress();
        }
      }, this.options.duration);
    }
    
    /**
     * 处理触摸移动
     */
    handleTouchMove(e) {
      if (!this.touchManager.isActive) return;
      
      const touch = Array.from(e.touches).find(t => t.identifier === this.touchManager.activeTouch);
      if (!touch) return;
      
      this.touchManager.currentPosition = this.touchManager.getTouchPosition(touch);
      
      // 检查是否超出容差范围
      const distance = this.touchManager.getDistance(
        this.touchManager.touchStartPosition,
        this.touchManager.currentPosition
      );
      
      if (distance > this.options.tolerance) {
        this.cancelLongPress();
      }
    }
    
    /**
     * 处理触摸结束
     */
    handleTouchEnd(e) {
      this.cleanup();
    }
    
    /**
     * 处理触摸取消
     */
    handleTouchCancel(e) {
      this.cleanup();
    }
    
    /**
     * 触发长按
     */
    triggerLongPress() {
      this.isLongPressActive = true;
      this.element.classList.add('long-press');
      
      // 触觉反馈
      this.triggerHapticFeedback('medium');
      
      if (this.options.onLongPress) {
        this.options.onLongPress();
      }
      
      if (this.options.onLongPressStart) {
        this.options.onLongPressStart();
      }
    }
    
    /**
     * 取消长按
     */
    cancelLongPress() {
      this.touchManager.clearLongPressTimer();
      if (this.isLongPressActive) {
        this.element.classList.remove('long-press');
        this.isLongPressActive = false;
        
        if (this.options.onLongPressEnd) {
          this.options.onLongPressEnd();
        }
      }
    }
    
    /**
     * 清理状态
     */
    cleanup() {
      this.cancelLongPress();
      this.touchManager.reset();
    }
    
    /**
     * 触发触觉反馈
     */
    triggerHapticFeedback(type = 'light') {
      if ('vibrate' in navigator) {
        const patterns = {
          light: [20],
          medium: [50],
          heavy: [100]
        };
        navigator.vibrate(patterns[type] || patterns.light);
      }
    }
    
    /**
     * 销毁处理器
     */
    destroy() {
      this.element.removeEventListener('touchstart', this.handleTouchStart);
      this.element.removeEventListener('touchmove', this.handleTouchMove);
      this.element.removeEventListener('touchend', this.handleTouchEnd);
      this.element.removeEventListener('touchcancel', this.handleTouchCancel);
      this.cleanup();
    }
  }
  
  /**
   * 触摸反馈处理器
   */
  class TouchFeedbackHandler {
    constructor(element, options = {}) {
      this.element = element;
      this.options = {
        feedback: options.feedback !== false, // 默认启用反馈
        haptic: options.haptic !== false,     // 默认启用触觉反馈
        visual: options.visual !== false,     // 默认启用视觉反馈
        sound: options.sound || false,        // 默认不启用声音反馈
        ripple: options.ripple !== false      // 默认启用波纹效果
      };
      
      if (this.options.feedback) {
        this.bindEvents();
      }
    }
    
    /**
     * 绑定事件监听器
     */
    bindEvents() {
      this.element.addEventListener('touchstart', this.handleTouchStart.bind(this));
      this.element.addEventListener('touchend', this.handleTouchEnd.bind(this));
      this.element.addEventListener('touchcancel', this.handleTouchCancel.bind(this));
    }
    
    /**
     * 处理触摸开始
     */
    handleTouchStart(e) {
      if (this.options.visual) {
        this.element.classList.add('touch-feedback-active');
      }
      
      if (this.options.ripple) {
        this.createRipple(e);
      }
    }
    
    /**
     * 处理触摸结束
     */
    handleTouchEnd(e) {
      if (this.options.haptic) {
        this.triggerHapticFeedback();
      }
      
      if (this.options.visual) {
        setTimeout(() => {
          this.element.classList.remove('touch-feedback-active');
        }, TOUCH_CONFIG.TOUCH_FEEDBACK_DURATION);
      }
    }
    
    /**
     * 处理触摸取消
     */
    handleTouchCancel(e) {
      this.element.classList.remove('touch-feedback-active');
    }
    
    /**
     * 创建波纹效果
     */
    createRipple(e) {
      const touch = e.touches[0];
      const rect = this.element.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height);
      const x = touch.clientX - rect.left - size / 2;
      const y = touch.clientY - rect.top - size / 2;
      
      const ripple = document.createElement('div');
      ripple.className = 'touch-ripple';
      ripple.style.cssText = `
        position: absolute;
        left: ${x}px;
        top: ${y}px;
        width: ${size}px;
        height: ${size}px;
        border-radius: 50%;
        background: rgba(255, 255, 255, 0.6);
        transform: scale(0);
        animation: ripple ${TOUCH_CONFIG.RIPPLE_DURATION}ms ease-out;
        pointer-events: none;
        z-index: 1000;
      `;
      
      this.element.style.position = 'relative';
      this.element.style.overflow = 'hidden';
      this.element.appendChild(ripple);
      
      // 移除波纹元素
      const removeRipple = () => {
        if (ripple.parentNode) {
          ripple.parentNode.removeChild(ripple);
        }
      };
      
      // 使用requestAnimationFrame优化性能
      const rippleTimeout = setTimeout(removeRipple, TOUCH_CONFIG.RIPPLE_DURATION);
      
      // 如果元素被快速销毁，立即清理
      ripple._cleanup = () => {
        clearTimeout(rippleTimeout);
        removeRipple();
      };
    }
    
    /**
     * 触发触觉反馈
     */
    triggerHapticFeedback() {
      if ('vibrate' in navigator) {
        navigator.vibrate(20);
      }
    }
    
    /**
     * 销毁处理器
     */
    destroy() {
      this.element.removeEventListener('touchstart', this.handleTouchStart);
      this.element.removeEventListener('touchend', this.handleTouchEnd);
      this.element.removeEventListener('touchcancel', this.handleTouchCancel);
      this.element.classList.remove('touch-feedback-active');
      
      // 清理所有波纹元素
      const ripples = this.element.querySelectorAll('.touch-ripple');
      ripples.forEach(ripple => {
        if (ripple._cleanup) {
          ripple._cleanup();
        } else if (ripple.parentNode) {
          ripple.parentNode.removeChild(ripple);
        }
      });
    }
  }
  
  // 添加必要的CSS动画
  const style = document.createElement('style');
  style.textContent = `
    @keyframes ripple {
      0% {
        transform: scale(0);
        opacity: 1;
      }
      100% {
        transform: scale(2);
        opacity: 0;
      }
    }
    
    .touch-feedback-active {
      transform: scale(0.95);
      transition: transform 150ms ease;
    }
    
    .touch-active {
      z-index: 10;
    }
  `;
  document.head.appendChild(style);
  
  // 导出公共API
  return {
    SwipeGestureHandler,
    LongPressGestureHandler,
    TouchFeedbackHandler,
    TouchEventManager,
    TOUCH_CONFIG
  };
})();
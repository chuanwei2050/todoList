/**
 * 无障碍访问管理器
 * 提供ARIA标签管理、键盘导航支持、屏幕阅读器优化等功能
 */

(function() {
    'use strict';

    class AccessibilityManager {
        constructor() {
            this.focusableElements = [];
            this.currentFocusIndex = -1;
            this.announceTimeout = null;
            
            this.init();
        }

        /**
         * 初始化无障碍访问功能
         */
        init() {
            this.setupKeyboardNavigation();
            this.setupARIALabels();
            this.setupLiveRegions();
            this.setupFocusManagement();
            this.setupHighContrastSupport();
        }

        /**
         * 设置键盘导航
         */
        setupKeyboardNavigation() {
            document.addEventListener('keydown', (e) => this.handleKeyboardNavigation(e));
            
            // 为所有可聚焦元素添加焦点指示器
            this.updateFocusableElements();
        }

        /**
         * 处理键盘导航
         */
        handleKeyboardNavigation(e) {
            switch (e.key) {
                case 'Tab':
                    this.handleTabNavigation(e);
                    break;
                case 'Escape':
                    this.handleEscapeKey(e);
                    break;
                case 'Enter':
                case ' ':
                    this.handleActivation(e);
                    break;
                case 'ArrowUp':
                case 'ArrowDown':
                    this.handleArrowKeys(e);
                    break;
                default:
                    break;
            }
        }

        /**
         * 处理Tab导航
         */
        handleTabNavigation(e) {
            this.updateFocusableElements();
            
            // 确保焦点在应用内循环
            const firstElement = this.focusableElements[0];
            const lastElement = this.focusableElements[this.focusableElements.length - 1];
            
            if (e.shiftKey) {
                if (document.activeElement === firstElement) {
                    e.preventDefault();
                    lastElement?.focus();
                }
            } else {
                if (document.activeElement === lastElement) {
                    e.preventDefault();
                    firstElement?.focus();
                }
            }
        }

        /**
         * 处理Escape键
         */
        handleEscapeKey(e) {
            // 关闭打开的下拉菜单或模态框
            const openDropdowns = document.querySelectorAll('.priority-dropdown.show, .filter-panel.show, .user-dropdown.show');
            openDropdowns.forEach(dropdown => {
                dropdown.classList.remove('show');
                dropdown.style.display = 'none';
            });

            const openModal = document.querySelector('.modal[style*="block"]');
            if (openModal) {
                openModal.style.display = 'none';
            }

            // 返回到主要内容区域
            const mainContent = document.querySelector('.app-main');
            if (mainContent) {
                mainContent.focus();
            }
        }

        /**
         * 处理激活键（Enter/Space）
         */
        handleActivation(e) {
            const target = e.target;
            
            // 如果是自定义按钮元素，触发点击
            if (target.role === 'button' || target.classList.contains('task-item')) {
                e.preventDefault();
                target.click();
            }
        }

        /**
         * 处理方向键导航
         */
        handleArrowKeys(e) {
            const target = e.target;
            
            // 在任务列表中使用方向键导航
            if (target.classList.contains('task-item')) {
                e.preventDefault();
                const allTasks = Array.from(document.querySelectorAll('.task-item'));
                const currentIndex = allTasks.indexOf(target);
                
                let nextIndex;
                if (e.key === 'ArrowUp') {
                    nextIndex = currentIndex > 0 ? currentIndex - 1 : allTasks.length - 1;
                } else {
                    nextIndex = currentIndex < allTasks.length - 1 ? currentIndex + 1 : 0;
                }
                
                allTasks[nextIndex]?.focus();
            }
        }

        /**
         * 更新可聚焦元素列表
         */
        updateFocusableElements() {
            const selectors = [
                'button:not([disabled])',
                'input:not([disabled])',
                'select:not([disabled])',
                'textarea:not([disabled])',
                'a[href]',
                '[tabindex]:not([tabindex="-1"])',
                'details',
                '.task-item'
            ].join(',');

            this.focusableElements = Array.from(document.querySelectorAll(selectors))
                .filter(el => {
                    const style = window.getComputedStyle(el);
                    return style.display !== 'none' && style.visibility !== 'hidden';
                });
        }

        /**
         * 设置ARIA标签
         */
        setupARIALabels() {
            this.updateTaskListARIA();
            this.setupFormLabels();
            this.setupButtonRoles();
        }

        /**
         * 更新任务列表的ARIA标签
         */
        updateTaskListARIA() {
            const activeList = document.getElementById('activeTaskList');
            const completedList = document.getElementById('completedTaskList');
            
            if (activeList) {
                activeList.setAttribute('role', 'list');
                activeList.setAttribute('aria-label', '待完成任务列表');
            }
            
            if (completedList) {
                completedList.setAttribute('role', 'list');
                completedList.setAttribute('aria-label', '已完成任务列表');
            }
        }

        /**
         * 设置表单标签
         */
        setupFormLabels() {
            const taskInput = document.getElementById('taskInput');
            if (taskInput && !taskInput.getAttribute('aria-labelledby')) {
                taskInput.setAttribute('aria-label', '输入新任务内容');
                taskInput.setAttribute('aria-describedby', 'taskInputHint');
                
                // 创建隐藏的提示文本
                if (!document.getElementById('taskInputHint')) {
                    const hint = document.createElement('div');
                    hint.id = 'taskInputHint';
                    hint.className = 'sr-only';
                    hint.textContent = '按回车键添加任务';
                    taskInput.parentNode?.appendChild(hint);
                }
            }

            const searchInput = document.getElementById('searchInput');
            if (searchInput && !searchInput.getAttribute('aria-labelledby')) {
                searchInput.setAttribute('aria-label', '搜索任务');
                searchInput.setAttribute('aria-describedby', 'searchInputHint');
                
                if (!document.getElementById('searchInputHint')) {
                    const hint = document.createElement('div');
                    hint.id = 'searchInputHint';
                    hint.className = 'sr-only';
                    hint.textContent = '输入关键词搜索任务';
                    searchInput.parentNode?.appendChild(hint);
                }
            }
        }

        /**
         * 设置按钮角色
         */
        setupButtonRoles() {
            // 为所有任务项添加按钮角色
            document.querySelectorAll('.task-item').forEach(item => {
                if (!item.getAttribute('role')) {
                    item.setAttribute('role', 'button');
                    item.setAttribute('tabindex', '0');
                }
            });
        }

        /**
         * 设置实时区域
         */
        setupLiveRegions() {
            this.createAnnouncementRegion();
            this.createStatusRegion();
        }

        /**
         * 创建公告区域
         */
        createAnnouncementRegion() {
            if (document.getElementById('ariaAnnouncements')) return;

            const announcements = document.createElement('div');
            announcements.id = 'ariaAnnouncements';
            announcements.className = 'sr-only';
            announcements.setAttribute('aria-live', 'polite');
            announcements.setAttribute('aria-atomic', 'true');
            document.body.appendChild(announcements);
        }

        /**
         * 创建状态区域
         */
        createStatusRegion() {
            if (document.getElementById('ariaStatus')) return;

            const status = document.createElement('div');
            status.id = 'ariaStatus';
            status.className = 'sr-only';
            status.setAttribute('aria-live', 'assertive');
            status.setAttribute('aria-atomic', 'true');
            document.body.appendChild(status);
        }

        /**
         * 发布公告
         */
        announce(message, priority = 'polite') {
            const regionId = priority === 'assertive' ? 'ariaStatus' : 'ariaAnnouncements';
            const region = document.getElementById(regionId);
            
            if (!region) return;

            // 清除之前的超时
            if (this.announceTimeout) {
                clearTimeout(this.announceTimeout);
            }

            // 清空区域然后添加新消息
            region.textContent = '';
            
            this.announceTimeout = setTimeout(() => {
                region.textContent = message;
                
                // 3秒后清空消息
                setTimeout(() => {
                    region.textContent = '';
                }, 3000);
            }, 100);
        }

        /**
         * 设置焦点管理
         */
        setupFocusManagement() {
            // 为任务项设置焦点样式
            document.addEventListener('focusin', (e) => {
                if (e.target.classList.contains('task-item')) {
                    e.target.classList.add('focused');
                }
            });

            document.addEventListener('focusout', (e) => {
                if (e.target.classList.contains('task-item')) {
                    e.target.classList.remove('focused');
                }
            });
        }

        /**
         * 设置高对比度支持
         */
        setupHighContrastSupport() {
            // 检测高对比度模式
            const highContrast = window.matchMedia('(prefers-contrast: high)').matches;
            
            if (highContrast) {
                document.documentElement.classList.add('high-contrast');
            }

            // 监听高对比度变化
            window.matchMedia('(prefers-contrast: high)').addEventListener('change', (e) => {
                document.documentElement.classList.toggle('high-contrast', e.matches);
            });
        }

        /**
         * 更新任务项的无障碍属性
         */
        updateTaskAccessibility(taskElement, task) {
            if (!taskElement || !task) return;

            const checkbox = taskElement.querySelector('.task-checkbox');
            const text = taskElement.querySelector('.task-text');
            
            if (checkbox) {
                checkbox.setAttribute('aria-checked', task.completed ? 'true' : 'false');
                checkbox.setAttribute('aria-label', `标记任务"${task.text}"为${task.completed ? '未完成' : '已完成'}`);
            }

            if (text) {
                text.setAttribute('aria-label', `任务: ${task.text}, 优先级: ${this.getPriorityText(task.priority)}, 状态: ${task.completed ? '已完成' : '待完成'}`);
            }

            taskElement.setAttribute('aria-describedby', `task-${task.id}-desc`);
            
            // 创建描述元素
            let desc = document.getElementById(`task-${task.id}-desc`);
            if (!desc) {
                desc = document.createElement('div');
                desc.id = `task-${task.id}-desc`;
                desc.className = 'sr-only';
                taskElement.appendChild(desc);
            }
            
            desc.textContent = `创建于 ${new Date(task.createdAt).toLocaleString()}`;
        }

        /**
         * 获取优先级文本
         */
        getPriorityText(priority) {
            const priorities = {
                urgent: '紧急',
                high: '重要',
                medium: '普通',
                low: '较低'
            };
            return priorities[priority] || '普通';
        }

        /**
         * 管理焦点陷阱（用于模态框）
         */
        trapFocus(container) {
            const focusableElements = container.querySelectorAll(
                'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
            );
            
            const firstElement = focusableElements[0];
            const lastElement = focusableElements[focusableElements.length - 1];

            const trapHandler = (e) => {
                if (e.key === 'Tab') {
                    if (e.shiftKey) {
                        if (document.activeElement === firstElement) {
                            e.preventDefault();
                            lastElement?.focus();
                        }
                    } else {
                        if (document.activeElement === lastElement) {
                            e.preventDefault();
                            firstElement?.focus();
                        }
                    }
                }
            };

            container.addEventListener('keydown', trapHandler);
            
            // 返回清理函数
            return () => {
                container.removeEventListener('keydown', trapHandler);
            };
        }

        /**
         * 为动态内容提供无障碍支持
         */
        announceTaskAction(action, taskText) {
            const messages = {
                added: `任务"${taskText}"已添加`,
                completed: `任务"${taskText}"已标记为完成`,
                uncompleted: `任务"${taskText}"已标记为未完成`,
                deleted: `任务"${taskText}"已删除`,
                updated: `任务"${taskText}"已更新`
            };
            
            this.announce(messages[action] || `任务操作完成`);
        }

        /**
         * 公共API方法
         */
        updateTaskCount(activeCount, completedCount) {
            this.announce(`当前有${activeCount}个待完成任务，${completedCount}个已完成任务`);
        }

        onThemeChange(theme) {
            const themeText = theme === 'dark' ? '深色模式' : '浅色模式';
            this.announce(`已切换到${themeText}`);
        }
    }

    // 创建全局实例
    const accessibilityManager = new AccessibilityManager();

    // 导出到全局命名空间
    window.TodoAccessibilityManager = accessibilityManager;
    window.AccessibilityManager = AccessibilityManager;

    // 添加屏幕阅读器专用CSS
    const srOnlyStyle = document.createElement('style');
    srOnlyStyle.textContent = `
        .sr-only {
            position: absolute !important;
            width: 1px !important;
            height: 1px !important;
            padding: 0 !important;
            margin: -1px !important;
            overflow: hidden !important;
            clip: rect(0, 0, 0, 0) !important;
            white-space: nowrap !important;
            border: 0 !important;
        }

        .task-item.focused {
            outline: 2px solid var(--primary-color) !important;
            outline-offset: 2px !important;
        }

        .high-contrast .task-item:hover,
        .high-contrast .task-item.focused {
            box-shadow: 0 0 0 3px var(--primary-color) !important;
        }
    `;
    document.head.appendChild(srOnlyStyle);

})();
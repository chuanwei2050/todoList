/**
 * 主题管理器 - 统一管理应用的主题切换和持久化
 * 支持深色/浅色模式，以及主题偏好存储
 */

(function() {
    'use strict';

    // 主题常量
    const THEMES = {
        LIGHT: 'light',
        DARK: 'dark',
        SYSTEM: 'system'
    };

    const STORAGE_KEY = 'todolist_theme_preference';

    class ThemeManager {
        constructor() {
            this.currentTheme = THEMES.LIGHT;
            this.systemPreference = this.getSystemPreference();
            
            // 事件监听器存储
            this.listeners = [];
            
            this.init();
        }

        /**
         * 初始化主题管理器
         */
        init() {
            this.loadThemePreference();
            this.applyTheme();
            this.setupSystemThemeListener();
            this.setupThemeToggleUI();
        }

        /**
         * 获取系统主题偏好
         */
        getSystemPreference() {
            return window.matchMedia('(prefers-color-scheme: dark)').matches 
                ? THEMES.DARK 
                : THEMES.LIGHT;
        }

        /**
         * 从存储中加载主题偏好
         */
        loadThemePreference() {
            try {
                const stored = localStorage.getItem(STORAGE_KEY);
                if (stored && Object.values(THEMES).includes(stored)) {
                    this.currentTheme = stored;
                } else {
                    this.currentTheme = THEMES.SYSTEM;
                }
            } catch (error) {
                console.warn('无法加载主题偏好，使用默认主题:', error);
                this.currentTheme = THEMES.SYSTEM;
            }
        }

        /**
         * 保存主题偏好到存储
         */
        saveThemePreference() {
            try {
                localStorage.setItem(STORAGE_KEY, this.currentTheme);
            } catch (error) {
                console.warn('无法保存主题偏好:', error);
            }
        }

        /**
         * 获取实际应用的主题（处理系统主题）
         */
        getEffectiveTheme() {
            if (this.currentTheme === THEMES.SYSTEM) {
                return this.systemPreference;
            }
            return this.currentTheme;
        }

        /**
         * 应用主题到DOM
         */
        applyTheme() {
            const effectiveTheme = this.getEffectiveTheme();
            const html = document.documentElement;
            
            // 移除旧的主题类
            html.classList.remove('theme-light', 'theme-dark');
            
            // 添加新的主题类
            html.classList.add(`theme-${effectiveTheme}`);
            
            // 更新meta theme-color
            this.updateThemeColor(effectiveTheme);
            
            // 触发主题变更事件
            this.notifyThemeChange(effectiveTheme);
        }

        /**
         * 更新页面主题色
         */
        updateThemeColor(theme) {
            const metaThemeColor = document.querySelector('meta[name="theme-color"]');
            if (metaThemeColor) {
                const color = theme === THEMES.DARK ? '#1f2937' : '#2563eb';
                metaThemeColor.setAttribute('content', color);
            }
        }

        /**
         * 切换主题
         */
        toggleTheme() {
            const themes = [THEMES.LIGHT, THEMES.DARK, THEMES.SYSTEM];
            const currentIndex = themes.indexOf(this.currentTheme);
            const nextIndex = (currentIndex + 1) % themes.length;
            
            this.setTheme(themes[nextIndex]);
        }

        /**
         * 设置特定主题
         */
        setTheme(theme) {
            if (!Object.values(THEMES).includes(theme)) {
                console.warn('无效的主题:', theme);
                return;
            }

            this.currentTheme = theme;
            this.applyTheme();
            this.saveThemePreference();
            this.updateThemeToggleUI();
        }

        /**
         * 监听系统主题变化
         */
        setupSystemThemeListener() {
            const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
            
            const handleChange = (e) => {
                this.systemPreference = e.matches ? THEMES.DARK : THEMES.LIGHT;
                
                // 如果当前使用系统主题，重新应用
                if (this.currentTheme === THEMES.SYSTEM) {
                    this.applyTheme();
                }
            };

            // 现代浏览器使用 addEventListener
            if (mediaQuery.addEventListener) {
                mediaQuery.addEventListener('change', handleChange);
            } else {
                // 兼容旧版本
                mediaQuery.addListener(handleChange);
            }
        }

        /**
         * 设置主题切换UI
         */
        setupThemeToggleUI() {
            this.createThemeToggleButton();
        }

        /**
         * 创建主题切换按钮
         */
        createThemeToggleButton() {
            // 在header中查找合适位置插入主题切换按钮
            const header = document.querySelector('.app-header .header-content');
            if (!header) return;

            // 检查是否已存在主题切换按钮
            if (document.getElementById('themeToggle')) return;

            const toggleContainer = document.createElement('div');
            toggleContainer.className = 'theme-toggle-container';
            
            const toggleButton = document.createElement('button');
            toggleButton.id = 'themeToggle';
            toggleButton.className = 'theme-toggle-btn';
            toggleButton.type = 'button';
            toggleButton.setAttribute('aria-label', '切换主题模式');
            toggleButton.setAttribute('title', '切换主题模式');
            
            const iconElement = document.createElement('span');
            iconElement.className = 'theme-icon';
            
            const textElement = document.createElement('span');
            textElement.className = 'theme-text';
            
            toggleButton.appendChild(iconElement);
            toggleButton.appendChild(textElement);
            toggleContainer.appendChild(toggleButton);
            
            // 插入到header的合适位置
            const headerMain = header.querySelector('.header-main');
            if (headerMain) {
                headerMain.appendChild(toggleContainer);
            } else {
                header.appendChild(toggleContainer);
            }
            
            // 绑定点击事件
            toggleButton.addEventListener('click', () => {
                this.toggleTheme();
            });
            
            // 初始化UI状态
            this.updateThemeToggleUI();
        }

        /**
         * 更新主题切换按钮UI
         */
        updateThemeToggleUI() {
            const toggleButton = document.getElementById('themeToggle');
            if (!toggleButton) return;

            const iconElement = toggleButton.querySelector('.theme-icon');
            const textElement = toggleButton.querySelector('.theme-text');
            if (!iconElement || !textElement) return;

            const themeInfo = this.getThemeInfo();
            iconElement.textContent = themeInfo.icon;
            textElement.textContent = themeInfo.text;
            toggleButton.setAttribute('title', `当前: ${themeInfo.text}`);
        }

        /**
         * 获取主题信息
         */
        getThemeInfo() {
            switch (this.currentTheme) {
                case THEMES.LIGHT:
                    return { icon: '☀️', text: '浅色模式' };
                case THEMES.DARK:
                    return { icon: '🌙', text: '深色模式' };
                case THEMES.SYSTEM:
                    const effectiveTheme = this.getEffectiveTheme();
                    const systemIcon = effectiveTheme === THEMES.DARK ? '🌙' : '☀️';
                    return { icon: '💻', text: `跟随系统 (${systemIcon})` };
                default:
                    return { icon: '☀️', text: '浅色模式' };
            }
        }

        /**
         * 添加主题变更监听器
         */
        addThemeChangeListener(listener) {
            if (typeof listener === 'function') {
                this.listeners.push(listener);
            }
        }

        /**
         * 移除主题变更监听器
         */
        removeThemeChangeListener(listener) {
            const index = this.listeners.indexOf(listener);
            if (index > -1) {
                this.listeners.splice(index, 1);
            }
        }

        /**
         * 通知主题变更
         */
        notifyThemeChange(theme) {
            this.listeners.forEach(listener => {
                try {
                    listener(theme, this.currentTheme);
                } catch (error) {
                    console.error('主题变更监听器错误:', error);
                }
            });
        }

        /**
         * 获取当前主题信息
         */
        getThemeState() {
            return {
                current: this.currentTheme,
                effective: this.getEffectiveTheme(),
                system: this.systemPreference
            };
        }
    }

    // 创建全局实例
    const themeManager = new ThemeManager();

    // 导出到全局命名空间
    window.TodoThemeManager = themeManager;
    
    // 为了向后兼容，也导出类
    window.ThemeManager = ThemeManager;

})();
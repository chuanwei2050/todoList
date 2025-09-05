/**
 * 搜索筛选控制器
 * 负责管理搜索筛选界面的交互和状态
 */

/**
 * 搜索筛选控制器类
 */
class SearchFilterController {
  constructor(taskManager) {
    this.taskManager = taskManager;
    this.isFilterPanelVisible = false;
    this.currentSearchFilters = this._getDefaultFilters();
    this.searchHistory = this._loadSearchHistory();
    this.debounceDelay = 300; // 搜索防抖延迟
    this.maxResultsPerPage = 50; // 虚拟滚动每页数量
    this.searchIndexCache = new Map(); // 搜索索引缓存
    this.lastSearchTime = 0; // 性能监控
    
    // 获取DOM元素
    this.elements = this._getElements();
    
    // 检查必要元素是否存在
    if (!this._validateElements()) {
      console.warn('SearchFilterController: 某些DOM元素不存在，功能可能受限');
      return;
    }
    
    // 绑定事件
    this._bindEvents();
    
    // 初始化界面
    this._initializeUI();
    
    // 设置移动端优化
    this._setupMobileOptimization();
    
    console.log('SearchFilterController initialized');
  }
  
  /**
   * 获取DOM元素
   * @returns {Object} DOM元素集合
   */
  _getElements() {
    return {
      // 搜索输入
      searchInput: document.getElementById('searchInput'),
      clearSearchBtn: document.getElementById('clearSearchBtn'),
      
      // 筛选按钮和面板
      toggleFiltersBtn: document.getElementById('toggleFiltersBtn'),
      filterPanel: document.getElementById('filterPanel'),
      
      // 筛选控件
      statusFilterInputs: document.querySelectorAll('input[name="statusFilter"]'),
      priorityFilterInputs: document.querySelectorAll('input[name="priorityFilter"]'),
      dateRangeFilter: document.getElementById('dateRangeFilter'),
      customDateRange: document.getElementById('customDateRange'),
      startDate: document.getElementById('startDate'),
      endDate: document.getElementById('endDate'),
      sortOptions: document.getElementById('sortOptions'),
      
      // 筛选操作按钮
      resetFiltersBtn: document.getElementById('resetFiltersBtn'),
      applyFiltersBtn: document.getElementById('applyFiltersBtn'),
      
      // 搜索历史
      searchHistory: document.getElementById('searchHistory'),
      historyList: document.getElementById('historyList'),
      clearHistoryBtn: document.getElementById('clearHistoryBtn'),
      
      // 快速筛选和结果
      quickFilters: document.getElementById('quickFilters'),
      searchResultsInfo: document.getElementById('searchResultsInfo'),
      resultsCount: document.getElementById('resultsCount'),
      activeFiltersDisplay: document.getElementById('activeFiltersDisplay')
    };
  }
  
  /**
   * 验证DOM元素是否存在
   * @returns {boolean} 是否所有必要元素都存在
   */
  _validateElements() {
    const requiredElements = [
      'searchInput', 'toggleFiltersBtn', 'filterPanel'
    ];
    
    return requiredElements.every(key => this.elements[key] !== null);
  }
  
  /**
   * 绑定事件监听器
   */
  _bindEvents() {
    // 搜索输入事件 - 使用防抖
    if (this.elements.searchInput) {
      this.elements.searchInput.addEventListener('input', 
        this._debounce(this._onSearchInput.bind(this), this.debounceDelay)
      );
      
      this.elements.searchInput.addEventListener('focus', this._onSearchFocus.bind(this));
      this.elements.searchInput.addEventListener('blur', this._onSearchBlur.bind(this));
      this.elements.searchInput.addEventListener('keydown', this._onSearchKeydown.bind(this));
    }
    
    // 清除搜索按钮
    if (this.elements.clearSearchBtn) {
      this.elements.clearSearchBtn.addEventListener('click', this._clearSearch.bind(this));
    }
    
    // 筛选面板切换
    if (this.elements.toggleFiltersBtn) {
      this.elements.toggleFiltersBtn.addEventListener('click', this._toggleFilterPanel.bind(this));
    }
    
    // 状态筛选
    this.elements.statusFilterInputs.forEach(input => {
      input.addEventListener('change', this._onFilterChange.bind(this));
    });
    
    // 优先级筛选
    this.elements.priorityFilterInputs.forEach(input => {
      input.addEventListener('change', this._onFilterChange.bind(this));
    });
    
    // 日期范围筛选
    if (this.elements.dateRangeFilter) {
      this.elements.dateRangeFilter.addEventListener('change', this._onDateRangeChange.bind(this));
    }
    
    // 自定义日期范围
    if (this.elements.startDate) {
      this.elements.startDate.addEventListener('change', this._onCustomDateChange.bind(this));
    }
    if (this.elements.endDate) {
      this.elements.endDate.addEventListener('change', this._onCustomDateChange.bind(this));
    }
    
    // 排序选项
    if (this.elements.sortOptions) {
      this.elements.sortOptions.addEventListener('change', this._onSortChange.bind(this));
    }
    
    // 筛选操作按钮
    if (this.elements.resetFiltersBtn) {
      this.elements.resetFiltersBtn.addEventListener('click', this._resetFilters.bind(this));
    }
    if (this.elements.applyFiltersBtn) {
      this.elements.applyFiltersBtn.addEventListener('click', this._applyFilters.bind(this));
    }
    
    // 搜索历史
    if (this.elements.clearHistoryBtn) {
      this.elements.clearHistoryBtn.addEventListener('click', this._clearSearchHistory.bind(this));
    }
    
    // 点击外部关闭筛选面板
    document.addEventListener('click', this._onDocumentClick.bind(this));
    
    // 键盘快捷键
    document.addEventListener('keydown', this._onGlobalKeydown.bind(this));
  }
  
  /**
   * 初始化UI界面
   */
  _initializeUI() {
    // 设置默认排序选项
    if (this.elements.sortOptions) {
      this.elements.sortOptions.value = this.currentSearchFilters.sortBy;
    }
    
    // 更新搜索历史显示
    this._updateSearchHistoryDisplay();
    
    // 更新快速筛选标签
    this._updateQuickFilters();
  }
  
  /**
   * 获取默认筛选条件
   * @returns {Object} 默认筛选条件
   */
  _getDefaultFilters() {
    return {
      query: '',
      statusFilter: 'all',
      priorityFilters: [],
      dateRange: null,
      assigneeFilter: null,
      collaboratorsFilter: [],
      sortBy: 'created_desc',
      caseSensitive: false,
      exactMatch: false,
      includeCompleted: true
    };
  }
  
  /**
   * 搜索输入事件处理
   * @param {Event} event - 输入事件
   */
  _onSearchInput(event) {
    const query = event.target.value.trim();
    this.currentSearchFilters.query = query;
    
    // 显示/隐藏清除按钮
    if (this.elements.clearSearchBtn) {
      this.elements.clearSearchBtn.style.display = query ? 'flex' : 'none';
    }
    
    // 如果有搜索内容，隐藏搜索历史
    if (query) {
      this._hideSearchHistory();
    }
    
    // 执行搜索
    this._performSearch();
    
    // 触发搜索事件
    this._emitSearchEvent('input');
  }
  
  /**
   * 搜索输入框获得焦点
   * @param {Event} event - 焦点事件
   */
  _onSearchFocus(event) {
    // 如果没有搜索内容，显示搜索历史
    if (!event.target.value.trim() && this.searchHistory.length > 0) {
      this._showSearchHistory();
    }
  }
  
  /**
   * 搜索输入框失去焦点
   * @param {Event} event - 失焦事件
   */
  _onSearchBlur(event) {
    // 延迟隐藏历史，以便点击历史项能正常工作
    setTimeout(() => {
      this._hideSearchHistory();
    }, 200);
  }
  
  /**
   * 搜索输入框键盘事件
   * @param {Event} event - 键盘事件
   */
  _onSearchKeydown(event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      const query = event.target.value.trim();
      if (query) {
        this._addToSearchHistory(query);
        this._performSearch();
        this._emitSearchEvent('enter');
      }
    } else if (event.key === 'Escape') {
      this._clearSearch();
    }
  }
  
  /**
   * 全局键盘快捷键处理
   * @param {Event} event - 键盘事件
   */
  _onGlobalKeydown(event) {
    // Ctrl+F / Cmd+F 聚焦搜索框
    if ((event.ctrlKey || event.metaKey) && event.key === 'f') {
      event.preventDefault();
      if (this.elements.searchInput) {
        this.elements.searchInput.focus();
        this.elements.searchInput.select();
      }
    }
    
    // Escape 清除搜索
    if (event.key === 'Escape' && this.currentSearchFilters.query) {
      this._clearSearch();
    }
  }
  
  /**
   * 清除搜索
   */
  _clearSearch() {
    if (this.elements.searchInput) {
      this.elements.searchInput.value = '';
    }
    
    if (this.elements.clearSearchBtn) {
      this.elements.clearSearchBtn.style.display = 'none';
    }
    
    this.currentSearchFilters.query = '';
    this._performSearch();
    this._emitSearchEvent('clear');
  }
  
  /**
   * 切换筛选面板显示
   */
  _toggleFilterPanel() {
    this.isFilterPanelVisible = !this.isFilterPanelVisible;
    
    if (this.elements.filterPanel) {
      this.elements.filterPanel.style.display = this.isFilterPanelVisible ? 'block' : 'none';
    }
    
    if (this.elements.toggleFiltersBtn) {
      this.elements.toggleFiltersBtn.classList.toggle('active', this.isFilterPanelVisible);
    }
    
    // 如果显示面板，隐藏其他面板
    if (this.isFilterPanelVisible) {
      this._hideSearchHistory();
      this._hideQuickFilters();
    }
  }
  
  /**
   * 筛选条件变化处理
   */
  _onFilterChange() {
    // 收集状态筛选
    const checkedStatusFilter = document.querySelector('input[name="statusFilter"]:checked');
    if (checkedStatusFilter) {
      this.currentSearchFilters.statusFilter = checkedStatusFilter.value;
    }
    
    // 收集优先级筛选
    const checkedPriorityFilters = Array.from(
      document.querySelectorAll('input[name="priorityFilter"]:checked')
    ).map(input => input.value);
    this.currentSearchFilters.priorityFilters = checkedPriorityFilters;
    
    // 实时搜索（如果启用）
    this._performSearch();
    this._emitSearchEvent('filter');
  }
  
  /**
   * 日期范围变化处理
   */
  _onDateRangeChange() {
    const value = this.elements.dateRangeFilter.value;
    
    if (value === 'custom') {
      // 显示自定义日期范围输入
      if (this.elements.customDateRange) {
        this.elements.customDateRange.style.display = 'flex';
      }
      this._updateCustomDateRange();
    } else {
      // 隐藏自定义日期范围输入
      if (this.elements.customDateRange) {
        this.elements.customDateRange.style.display = 'none';
      }
      this.currentSearchFilters.dateRange = value === 'all' ? null : value;
    }
    
    this._performSearch();
    this._emitSearchEvent('dateRange');
  }
  
  /**
   * 自定义日期范围变化处理
   */
  _onCustomDateChange() {
    this._updateCustomDateRange();
    this._performSearch();
    this._emitSearchEvent('customDate');
  }
  
  /**
   * 更新自定义日期范围
   */
  _updateCustomDateRange() {
    const startDate = this.elements.startDate?.value;
    const endDate = this.elements.endDate?.value;
    
    if (startDate || endDate) {
      this.currentSearchFilters.dateRange = {
        start: startDate ? new Date(startDate) : null,
        end: endDate ? new Date(endDate) : null
      };
    } else {
      this.currentSearchFilters.dateRange = null;
    }
  }
  
  /**
   * 排序选项变化处理
   */
  _onSortChange() {
    this.currentSearchFilters.sortBy = this.elements.sortOptions.value;
    this._performSearch();
    this._emitSearchEvent('sort');
  }
  
  /**
   * 重置所有筛选条件
   */
  _resetFilters() {
    // 重置筛选条件
    this.currentSearchFilters = this._getDefaultFilters();
    
    // 重置UI状态
    this._resetFilterUI();
    
    // 执行搜索
    this._performSearch();
    this._emitSearchEvent('reset');
  }
  
  /**
   * 重置筛选UI状态
   */
  _resetFilterUI() {
    // 重置状态筛选
    const allStatusRadio = document.querySelector('input[name="statusFilter"][value="all"]');
    if (allStatusRadio) {
      allStatusRadio.checked = true;
    }
    
    // 重置优先级筛选
    this.elements.priorityFilterInputs.forEach(input => {
      input.checked = false;
    });
    
    // 重置日期范围
    if (this.elements.dateRangeFilter) {
      this.elements.dateRangeFilter.value = 'all';
    }
    if (this.elements.customDateRange) {
      this.elements.customDateRange.style.display = 'none';
    }
    if (this.elements.startDate) {
      this.elements.startDate.value = '';
    }
    if (this.elements.endDate) {
      this.elements.endDate.value = '';
    }
    
    // 重置排序
    if (this.elements.sortOptions) {
      this.elements.sortOptions.value = 'created_desc';
    }
  }
  
  /**
   * 应用筛选（手动触发）
   */
  _applyFilters() {
    this._performSearch();
    this._toggleFilterPanel(); // 关闭筛选面板
    this._emitSearchEvent('apply');
  }
  
  /**
   * 执行搜索
   */
  _performSearch() {
    if (!this.taskManager) {
      console.warn('TaskManager not available for search');
      return;
    }
    
    try {
      const startTime = performance.now();
      
      // 性能优化：检查搜索缓存
      const cacheKey = this._generateCacheKey(this.currentSearchFilters);
      let searchResult = this.searchIndexCache.get(cacheKey);
      
      if (!searchResult) {
        // 使用TaskManager的高级搜索功能
        searchResult = this.taskManager.advancedSearchAndFilter(this.currentSearchFilters);
        
        // 缓存结果（限制缓存大小）
        if (this.searchIndexCache.size > 10) {
          const firstKey = this.searchIndexCache.keys().next().value;
          this.searchIndexCache.delete(firstKey);
        }
        this.searchIndexCache.set(cacheKey, searchResult);
      }
      
      const endTime = performance.now();
      this.lastSearchTime = endTime - startTime;
      
      // 性能监控
      if (this.lastSearchTime > 100) {
        console.warn(`Search took ${this.lastSearchTime.toFixed(2)}ms, consider optimization`);
      }
      
      // 虚拟滚动优化：如果结果太多，分页处理
      if (searchResult.tasks.length > this.maxResultsPerPage) {
        searchResult = this._paginateResults(searchResult, 1);
      }
      
      // 更新结果显示
      this._updateSearchResultsDisplay(searchResult);
      
      // 更新快速筛选标签
      this._updateQuickFilters();
      
      // 触发搜索完成事件
      this._emitSearchResultEvent(searchResult);
      
    } catch (error) {
      console.error('Search failed:', error);
      this._emitSearchErrorEvent(error);
    }
  }
  
  /**
   * 生成缓存键
   * @param {Object} filters - 筛选条件
   * @returns {string} 缓存键
   */
  _generateCacheKey(filters) {
    return JSON.stringify({
      query: filters.query,
      statusFilter: filters.statusFilter,
      priorityFilters: filters.priorityFilters.sort(),
      dateRange: filters.dateRange,
      sortBy: filters.sortBy
    });
  }
  
  /**
   * 分页处理搜索结果
   * @param {Object} searchResult - 搜索结果
   * @param {number} page - 页码
   * @returns {Object} 分页后的结果
   */
  _paginateResults(searchResult, page = 1) {
    const { tasks, stats, hasFilters, query } = searchResult;
    const startIndex = (page - 1) * this.maxResultsPerPage;
    const endIndex = startIndex + this.maxResultsPerPage;
    const paginatedTasks = tasks.slice(startIndex, endIndex);
    
    return {
      tasks: paginatedTasks,
      stats: {
        ...stats,
        displayedTasks: paginatedTasks.length,
        totalPages: Math.ceil(tasks.length / this.maxResultsPerPage),
        currentPage: page
      },
      hasFilters,
      query,
      hasMore: endIndex < tasks.length
    };
  }
  
  /**
   * 清除搜索缓存
   */
  _clearSearchCache() {
    this.searchIndexCache.clear();
  }
  
  /**
   * 移动端触摸优化
   */
  _setupMobileOptimization() {
    // 检测移动设备
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    
    if (isMobile) {
      // 调整防抖延迟（移动端输入较慢）
      this.debounceDelay = 500;
      
      // 优化触摸交互
      this._optimizeTouchInteraction();
      
      // 添加移动端特定样式类
      document.body.classList.add('mobile-device');
    }
  }
  
  /**
   * 优化触摸交互
   */
  _optimizeTouchInteraction() {
    // 增大触摸目标
    const style = document.createElement('style');
    style.textContent = `
      .mobile-device .filter-option,
      .mobile-device .history-item,
      .mobile-device .quick-filter-tag {
        min-height: 44px;
        padding: 0.75rem 1rem;
      }
      
      .mobile-device .search-input {
        font-size: 16px; /* 防止iOS缩放 */
      }
      
      .mobile-device .filter-panel {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: 1000;
        background: white;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
      }
    `;
    document.head.appendChild(style);
    
    // 添加触摸反馈
    this._addTouchFeedback();
  }
  
  /**
   * 添加触摸反馈
   */
  _addTouchFeedback() {
    const addRippleEffect = (element) => {
      element.addEventListener('touchstart', (e) => {
        const ripple = document.createElement('span');
        const rect = element.getBoundingClientRect();
        const size = Math.max(rect.width, rect.height);
        const x = e.touches[0].clientX - rect.left - size / 2;
        const y = e.touches[0].clientY - rect.top - size / 2;
        
        ripple.style.cssText = `
          position: absolute;
          width: ${size}px;
          height: ${size}px;
          left: ${x}px;
          top: ${y}px;
          background: rgba(255, 255, 255, 0.6);
          border-radius: 50%;
          transform: scale(0);
          animation: ripple 0.3s ease-out;
          pointer-events: none;
        `;
        
        element.style.position = 'relative';
        element.style.overflow = 'hidden';
        element.appendChild(ripple);
        
        setTimeout(() => {
          if (ripple.parentNode) {
            ripple.parentNode.removeChild(ripple);
          }
        }, 300);
      });
    };
    
    // 为按钮和可点击元素添加波纹效果
    const interactiveElements = document.querySelectorAll(`
      .toggle-filters-btn,
      .filter-action-btn,
      .filter-option,
      .history-item,
      .quick-filter-tag
    `);
    
    interactiveElements.forEach(addRippleEffect);
    
    // 添加CSS动画
    if (!document.querySelector('#ripple-animation')) {
      const style = document.createElement('style');
      style.id = 'ripple-animation';
      style.textContent = `
        @keyframes ripple {
          to {
            transform: scale(2);
            opacity: 0;
          }
        }
      `;
      document.head.appendChild(style);
    }
  }
  
  /**
   * 更新搜索结果显示
   * @param {Object} searchResult - 搜索结果
   */
  _updateSearchResultsDisplay(searchResult) {
    const { stats, hasFilters, query } = searchResult;
    
    // 更新结果统计
    if (this.elements.resultsCount) {
      this.elements.resultsCount.textContent = stats.matchedTasks;
    }
    
    // 更新活动筛选器显示
    if (this.elements.activeFiltersDisplay && hasFilters) {
      this.elements.activeFiltersDisplay.textContent = stats.filtersApplied.join(', ');
    }
    
    // 显示/隐藏结果信息
    if (this.elements.searchResultsInfo) {
      const shouldShow = query || hasFilters;
      this.elements.searchResultsInfo.style.display = shouldShow ? 'flex' : 'none';
    }
  }
  
  /**
   * 添加到搜索历史
   * @param {string} query - 搜索查询
   */
  _addToSearchHistory(query) {
    if (!query || query.length < 2) return;
    
    // 移除重复项
    const index = this.searchHistory.indexOf(query);
    if (index > -1) {
      this.searchHistory.splice(index, 1);
    }
    
    // 添加到开头
    this.searchHistory.unshift(query);
    
    // 限制历史数量
    if (this.searchHistory.length > 5) {
      this.searchHistory = this.searchHistory.slice(0, 5);
    }
    
    // 保存到本地存储
    this._saveSearchHistory();
    
    // 更新显示
    this._updateSearchHistoryDisplay();
  }
  
  /**
   * 清除搜索历史
   */
  _clearSearchHistory() {
    this.searchHistory = [];
    this._saveSearchHistory();
    this._updateSearchHistoryDisplay();
    this._hideSearchHistory();
  }
  
  /**
   * 显示搜索历史
   */
  _showSearchHistory() {
    if (this.searchHistory.length > 0 && this.elements.searchHistory) {
      this.elements.searchHistory.style.display = 'block';
      this._hideQuickFilters();
    }
  }
  
  /**
   * 隐藏搜索历史
   */
  _hideSearchHistory() {
    if (this.elements.searchHistory) {
      this.elements.searchHistory.style.display = 'none';
    }
  }
  
  /**
   * 显示快速筛选
   */
  _showQuickFilters() {
    if (this.elements.quickFilters) {
      this.elements.quickFilters.style.display = 'block';
      this._hideSearchHistory();
    }
  }
  
  /**
   * 隐藏快速筛选
   */
  _hideQuickFilters() {
    if (this.elements.quickFilters) {
      this.elements.quickFilters.style.display = 'none';
    }
  }
  
  /**
   * 更新搜索历史显示
   */
  _updateSearchHistoryDisplay() {
    if (!this.elements.historyList) return;
    
    this.elements.historyList.innerHTML = '';
    
    this.searchHistory.forEach(query => {
      const li = document.createElement('li');
      li.className = 'history-item';
      li.innerHTML = `
        <span class="history-text">${this._escapeHtml(query)}</span>
        <button type="button" class="history-remove" aria-label="删除">×</button>
      `;
      
      // 点击历史项执行搜索
      const textSpan = li.querySelector('.history-text');
      textSpan.addEventListener('click', () => {
        this._selectFromHistory(query);
      });
      
      // 删除历史项
      const removeBtn = li.querySelector('.history-remove');
      removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._removeFromHistory(query);
      });
      
      this.elements.historyList.appendChild(li);
    });
  }
  
  /**
   * 从历史中选择搜索项
   * @param {string} query - 搜索查询
   */
  _selectFromHistory(query) {
    if (this.elements.searchInput) {
      this.elements.searchInput.value = query;
    }
    
    this.currentSearchFilters.query = query;
    this._performSearch();
    this._hideSearchHistory();
    this._emitSearchEvent('history');
  }
  
  /**
   * 从历史中移除搜索项
   * @param {string} query - 搜索查询
   */
  _removeFromHistory(query) {
    const index = this.searchHistory.indexOf(query);
    if (index > -1) {
      this.searchHistory.splice(index, 1);
      this._saveSearchHistory();
      this._updateSearchHistoryDisplay();
    }
  }
  
  /**
   * 更新快速筛选标签
   */
  _updateQuickFilters() {
    if (!this.elements.quickFilters || !this.taskManager) return;
    
    const tagsContainer = this.elements.quickFilters.querySelector('.quick-filter-tags');
    if (!tagsContainer) return;
    
    // 清空容器
    tagsContainer.innerHTML = '';
    
    // 生成多种类型的快速筛选标签
    const quickFilters = this._generateQuickFilters();
    
    quickFilters.forEach((filter) => {
      const tag = document.createElement('span');
      tag.className = `quick-filter-tag ${filter.type}`;
      tag.innerHTML = `
        <span class="tag-icon">${filter.icon}</span>
        <span class="tag-text">${this._escapeHtml(filter.text)}</span>
        ${filter.count ? `<span class="tag-count">${filter.count}</span>` : ''}
      `;
      
      tag.addEventListener('click', () => {
        this._applyQuickFilter(filter);
      });
      
      tagsContainer.appendChild(tag);
    });
    
    // 如果有标签，显示快速筛选区域
    if (quickFilters.length > 0) {
      this._showQuickFilters();
    } else {
      this._hideQuickFilters();
    }
  }
  
  /**
   * 生成快速筛选标签
   * @returns {Array} 快速筛选标签数组
   */
  _generateQuickFilters() {
    const filters = [];
    const stats = this.taskManager.getStats();
    
    // 状态快速筛选
    if (stats.active > 0) {
      filters.push({
        type: 'status',
        icon: '⏳',
        text: '待完成',
        count: stats.active,
        filterValue: { statusFilter: 'active' }
      });
    }
    
    if (stats.completed > 0) {
      filters.push({
        type: 'status',
        icon: '✅',
        text: '已完成',
        count: stats.completed,
        filterValue: { statusFilter: 'completed' }
      });
    }
    
    // 优先级快速筛选
    const priorityStats = this._getPriorityStats();
    Object.entries(priorityStats).forEach(([priority, count]) => {
      if (count > 0) {
        const priorityInfo = this._getPriorityInfo(priority);
        filters.push({
          type: 'priority',
          icon: priorityInfo.icon,
          text: priorityInfo.label,
          count: count,
          filterValue: { priorityFilters: [priority] }
        });
      }
    });
    
    // 日期快速筛选
    const dateFilters = [
      { key: 'today', icon: '📅', text: '今天', range: 'today' },
      { key: 'week', icon: '📆', text: '本周', range: 'week' },
      { key: 'month', icon: '🗓️', text: '本月', range: 'month' }
    ];
    
    dateFilters.forEach(({ key, icon, text, range }) => {
      const count = this._getTaskCountForDateRange(range);
      if (count > 0) {
        filters.push({
          type: 'date',
          icon: icon,
          text: text,
          count: count,
          filterValue: { dateRange: range }
        });
      }
    });
    
    // 热门搜索词
    const popularTags = this.taskManager.getPopularSearchTags();
    popularTags.slice(0, 3).forEach(({ word, frequency }) => {
      filters.push({
        type: 'search',
        icon: '🔍',
        text: word,
        count: frequency,
        filterValue: { query: word }
      });
    });
    
    // 限制标签数量并按相关性排序
    return filters
      .sort((a, b) => (b.count || 0) - (a.count || 0))
      .slice(0, 8);
  }
  
  /**
   * 获取优先级统计
   * @returns {Object} 优先级统计
   */
  _getPriorityStats() {
    const stats = { urgent: 0, high: 0, medium: 0, low: 0 };
    
    this.taskManager.getAllTasks().forEach(task => {
      if (stats.hasOwnProperty(task.priority)) {
        stats[task.priority]++;
      }
    });
    
    return stats;
  }
  
  /**
   * 获取优先级信息
   * @param {string} priority - 优先级
   * @returns {Object} 优先级信息
   */
  _getPriorityInfo(priority) {
    const priorityMap = {
      urgent: { label: '紧急', icon: '🚨' },
      high: { label: '重要', icon: '🔴' },
      medium: { label: '普通', icon: '🟡' },
      low: { label: '较低', icon: '🟢' }
    };
    return priorityMap[priority] || { label: priority, icon: '⚪' };
  }
  
  /**
   * 获取指定日期范围的任务数量
   * @param {string} range - 日期范围
   * @returns {number} 任务数量
   */
  _getTaskCountForDateRange(range) {
    const testFilter = { dateRange: range, statusFilter: 'all' };
    const result = this.taskManager.advancedSearchAndFilter(testFilter);
    return result.stats.matchedTasks;
  }
  
  /**
   * 应用快速筛选
   * @param {Object} filter - 筛选条件
   */
  _applyQuickFilter(filter) {
    // 重置当前筛选条件
    this.currentSearchFilters = { ...this._getDefaultFilters(), ...filter.filterValue };
    
    // 更新UI状态
    this._updateUIFromFilters();
    
    // 执行搜索
    this._performSearch();
    
    // 记录快速筛选使用
    this._emitSearchEvent('quickFilter', filter);
  }
  
  /**
   * 根据筛选条件更新UI状态
   */
  _updateUIFromFilters() {
    const { query, statusFilter, priorityFilters, dateRange, sortBy } = this.currentSearchFilters;
    
    // 更新搜索输入框
    if (this.elements.searchInput) {
      this.elements.searchInput.value = query || '';
      if (this.elements.clearSearchBtn) {
        this.elements.clearSearchBtn.style.display = query ? 'flex' : 'none';
      }
    }
    
    // 更新状态筛选
    const statusRadio = document.querySelector(`input[name="statusFilter"][value="${statusFilter}"]`);
    if (statusRadio) {
      statusRadio.checked = true;
    }
    
    // 更新优先级筛选
    this.elements.priorityFilterInputs.forEach(input => {
      input.checked = priorityFilters.includes(input.value);
    });
    
    // 更新日期范围
    if (this.elements.dateRangeFilter && typeof dateRange === 'string') {
      this.elements.dateRangeFilter.value = dateRange || 'all';
    }
    
    // 更新排序
    if (this.elements.sortOptions) {
      this.elements.sortOptions.value = sortBy;
    }
  }
  
  /**
   * 选择快速筛选标签
   * @param {string} tag - 标签文本
   */
  _selectQuickFilter(tag) {
    if (this.elements.searchInput) {
      this.elements.searchInput.value = tag;
    }
    
    this.currentSearchFilters.query = tag;
    this._performSearch();
    this._hideQuickFilters();
    this._emitSearchEvent('quickFilter');
  }
  
  /**
   * 文档点击事件处理（关闭面板）
   * @param {Event} event - 点击事件
   */
  _onDocumentClick(event) {
    // 检查是否点击在搜索筛选区域外
    const searchFilterSection = event.target.closest('.search-filter-section');
    
    if (!searchFilterSection) {
      this._hideSearchHistory();
      this._hideQuickFilters();
      
      if (this.isFilterPanelVisible) {
        this._toggleFilterPanel();
      }
    }
  }
  
  /**
   * 加载搜索历史
   * @returns {Array} 搜索历史数组
   */
  _loadSearchHistory() {
    try {
      const history = localStorage.getItem('todo_search_history');
      return history ? JSON.parse(history) : [];
    } catch (error) {
      console.warn('Failed to load search history:', error);
      return [];
    }
  }
  
  /**
   * 保存搜索历史
   */
  _saveSearchHistory() {
    try {
      localStorage.setItem('todo_search_history', JSON.stringify(this.searchHistory));
    } catch (error) {
      console.warn('Failed to save search history:', error);
    }
  }
  
  /**
   * 防抖函数
   * @param {Function} func - 要防抖的函数
   * @param {number} delay - 延迟时间（毫秒）
   * @returns {Function} 防抖后的函数
   */
  _debounce(func, delay) {
    let timeoutId;
    return function (...args) {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => func.apply(this, args), delay);
    };
  }
  
  /**
   * HTML转义
   * @param {string} text - 要转义的文本
   * @returns {string} 转义后的文本
   */
  _escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
  
  /**
   * 触发搜索事件
   * @param {string} type - 事件类型
   */
  _emitSearchEvent(type) {
    const event = new CustomEvent('todoSearch', {
      detail: {
        type,
        filters: { ...this.currentSearchFilters }
      }
    });
    document.dispatchEvent(event);
  }
  
  /**
   * 触发搜索结果事件
   * @param {Object} searchResult - 搜索结果
   */
  _emitSearchResultEvent(searchResult) {
    const event = new CustomEvent('todoSearchResult', {
      detail: searchResult
    });
    document.dispatchEvent(event);
  }
  
  /**
   * 触发搜索错误事件
   * @param {Error} error - 错误对象
   */
  _emitSearchErrorEvent(error) {
    const event = new CustomEvent('todoSearchError', {
      detail: { error }
    });
    document.dispatchEvent(event);
  }
  
  /**
   * 获取当前搜索筛选条件
   * @returns {Object} 当前筛选条件
   */
  getCurrentFilters() {
    return { ...this.currentSearchFilters };
  }
  
  /**
   * 设置搜索筛选条件
   * @param {Object} filters - 筛选条件
   */
  setFilters(filters) {
    this.currentSearchFilters = { ...this.currentSearchFilters, ...filters };
    this._performSearch();
  }
  
  /**
   * 清除所有筛选条件
   */
  clearAllFilters() {
    this._clearSearch();
    this._resetFilters();
  }
  
  /**
   * 销毁控制器
   */
  destroy() {
    // 清理事件监听器
    document.removeEventListener('click', this._onDocumentClick);
    document.removeEventListener('keydown', this._onGlobalKeydown);
    
    // 清理其他资源
    this.taskManager = null;
    this.elements = {};
    this.searchHistory = [];
    
    console.log('SearchFilterController destroyed');
  }
}

// 导出到全局对象
window.SearchFilterController = SearchFilterController;
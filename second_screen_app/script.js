// 食品效期監控 - 第二螢幕 JavaScript

class FoodExpiryMonitor {
    constructor() {
        this.apiBaseUrl = localStorage.getItem('apiBaseUrl') || 'http://192.168.4.1:5001';
        this.refreshInterval = parseInt(localStorage.getItem('refreshInterval')) || 30;
        this.currentTab = 'expiring';
        this.refreshTimer = null;
        this.isConnected = false;
        
        this.init();
    }
    
    init() {
        this.setupEventListeners();
        this.loadSettings();
        this.startAutoRefresh();
        this.loadData();
    }
    
    setupEventListeners() {
        // 標籤切換
        document.querySelectorAll('.tab-button').forEach(button => {
            button.addEventListener('click', (e) => {
                this.switchTab(e.target.dataset.tab);
            });
        });
        
        // 設定相關
        document.getElementById('toggleSettings').addEventListener('click', this.toggleSettings);
        document.getElementById('saveSettings').addEventListener('click', () => this.saveSettings());
        document.getElementById('testConnection').addEventListener('click', () => this.testConnection());
        
        // 模態框
        document.getElementById('modalClose').addEventListener('click', this.closeModal);
        document.getElementById('foodModal').addEventListener('click', (e) => {
            if (e.target.id === 'foodModal') this.closeModal();
        });
        
        // 鍵盤事件
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') this.closeModal();
        });
    }
    
    loadSettings() {
        document.getElementById('apiBaseUrl').value = this.apiBaseUrl;
        document.getElementById('refreshInterval').value = this.refreshInterval;
    }
    
    saveSettings() {
        const newApiUrl = document.getElementById('apiBaseUrl').value.trim();
        const newInterval = parseInt(document.getElementById('refreshInterval').value);
        
        if (!newApiUrl) {
            this.showNotification('請輸入有效的 API 地址', 'error');
            return;
        }
        
        if (newInterval < 10 || newInterval > 300) {
            this.showNotification('刷新間隔必須在 10-300 秒之間', 'error');
            return;
        }
        
        this.apiBaseUrl = newApiUrl;
        this.refreshInterval = newInterval;
        
        localStorage.setItem('apiBaseUrl', this.apiBaseUrl);
        localStorage.setItem('refreshInterval', this.refreshInterval);
        
        this.showNotification('設定已儲存', 'success');
        this.restartAutoRefresh();
    }
    
    async testConnection() {
        const testButton = document.getElementById('testConnection');
        const originalText = testButton.innerHTML;
        
        testButton.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 測試中...';
        testButton.disabled = true;
        
        try {
            const response = await fetch(`${this.apiBaseUrl}/api/health`);
            if (response.ok) {
                const data = await response.json();
                this.showNotification('連接測試成功！', 'success');
                this.updateConnectionStatus(true);
            } else {
                throw new Error(`HTTP ${response.status}`);
            }
        } catch (error) {
            this.showNotification(`連接測試失敗: ${error.message}`, 'error');
            this.updateConnectionStatus(false);
        } finally {
            testButton.innerHTML = originalText;
            testButton.disabled = false;
        }
    }
    
    toggleSettings() {
        const content = document.getElementById('settingsContent');
        const toggle = document.getElementById('toggleSettings');
        
        content.classList.toggle('open');
        toggle.classList.toggle('open');
    }
    
    switchTab(tabName) {
        // 更新按鈕狀態
        document.querySelectorAll('.tab-button').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
        
        // 更新內容顯示
        document.querySelectorAll('.tab-content').forEach(content => {
            content.classList.remove('active');
        });
        document.getElementById(tabName).classList.add('active');
        
        this.currentTab = tabName;
        this.loadTabData(tabName);
    }
    
    async loadData() {
        await Promise.all([
            this.loadDashboardStats(),
            this.loadTabData(this.currentTab)
        ]);
    }
    
    async loadDashboardStats() {
        try {
            const response = await fetch(`${this.apiBaseUrl}/api/dashboard/stats`);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            
            const stats = await response.json();
            
            document.getElementById('totalCount').textContent = stats.total_food_count || 0;
            document.getElementById('expiringCount').textContent = stats.expiring_soon_count || 0;
            document.getElementById('expiredCount').textContent = stats.expired_count || 0;
            
            this.updateConnectionStatus(true);
        } catch (error) {
            console.error('載入統計數據失敗:', error);
            this.updateConnectionStatus(false);
            this.showError('無法載入統計數據');
        }
    }
    
    async loadTabData(tabName) {
        const listElement = document.getElementById(`${tabName}List`);
        const refreshTimeElement = document.getElementById(`refreshTime${tabName === 'expiring' ? '' : tabName.charAt(0).toUpperCase() + tabName.slice(1)}`);
        
        // 顯示載入狀態
        listElement.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i> 載入中...</div>';
        
        try {
            let endpoint;
            switch (tabName) {
                case 'expiring':
                    endpoint = '/api/food/expiring';
                    break;
                case 'expired':
                    endpoint = '/api/food/expired';
                    break;
                case 'all':
                    endpoint = '/api/food/all';
                    break;
                default:
                    throw new Error('未知的標籤');
            }
            
            const response = await fetch(`${this.apiBaseUrl}${endpoint}`);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            
            const foods = await response.json();
            
            if (Array.isArray(foods) && foods.length > 0) {
                listElement.innerHTML = foods.map(food => this.createFoodItemHTML(food)).join('');
                
                // 添加點擊事件
                listElement.querySelectorAll('.food-item').forEach(item => {
                    item.addEventListener('click', () => {
                        const foodId = item.dataset.foodId;
                        const food = foods.find(f => f.id == foodId);
                        if (food) this.showFoodDetail(food);
                    });
                });
            } else {
                listElement.innerHTML = this.createEmptyStateHTML(tabName);
            }
            
            // 更新刷新時間
            refreshTimeElement.textContent = `最後更新: ${new Date().toLocaleTimeString()}`;
            
            this.updateConnectionStatus(true);
        } catch (error) {
            console.error(`載入${tabName}數據失敗:`, error);
            listElement.innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-triangle"></i><p>載入失敗: ${error.message}</p></div>`;
            this.updateConnectionStatus(false);
        }
    }
    
    createFoodItemHTML(food) {
        const statusClass = this.getStatusClass(food.status);
        const statusText = this.getStatusText(food.status);
        const daysText = this.getDaysText(food.days_remaining);
        
        return `
            <div class="food-item ${statusClass}" data-food-id="${food.id}">
                <div class="food-header">
                    <div>
                        <div class="food-name">${this.escapeHtml(food.name)}</div>
                        <div class="food-category">${this.escapeHtml(food.category)}</div>
                    </div>
                    <div class="status-badge ${statusClass}">${statusText}</div>
                </div>
                <div class="food-details">
                    <div class="food-detail">
                        <i class="fas fa-calendar-alt"></i>
                        到期日: ${food.expiry_date || '未知'}
                    </div>
                    <div class="food-detail">
                        <i class="fas fa-clock"></i>
                        ${daysText}
                    </div>
                    <div class="food-detail">
                        <i class="fas fa-boxes"></i>
                        數量: ${food.quantity} ${food.unit}
                    </div>
                    ${food.barcode ? `
                    <div class="food-detail">
                        <i class="fas fa-barcode"></i>
                        條碼: ${food.barcode}
                    </div>
                    ` : ''}
                </div>
            </div>
        `;
    }
    
    createEmptyStateHTML(tabName) {
        const messages = {
            expiring: { icon: 'clock', text: '目前沒有即將到期的食品' },
            expired: { icon: 'check-circle', text: '太好了！沒有過期的食品' },
            all: { icon: 'box-open', text: '尚未添加任何食品' }
        };
        
        const message = messages[tabName] || messages.all;
        
        return `
            <div class="empty-state">
                <i class="fas fa-${message.icon}"></i>
                <p>${message.text}</p>
            </div>
        `;
    }
    
    showFoodDetail(food) {
        const modal = document.getElementById('foodModal');
        const modalTitle = document.getElementById('modalTitle');
        const modalBody = document.getElementById('modalBody');
        
        modalTitle.textContent = food.name;
        
        const statusClass = this.getStatusClass(food.status);
        const statusText = this.getStatusText(food.status);
        const daysText = this.getDaysText(food.days_remaining);
        
        modalBody.innerHTML = `
            <div class="food-detail-modal">
                <div class="detail-row">
                    <strong>狀態:</strong>
                    <span class="status-badge ${statusClass}">${statusText}</span>
                </div>
                <div class="detail-row">
                    <strong>類別:</strong>
                    <span>${this.escapeHtml(food.category)}</span>
                </div>
                <div class="detail-row">
                    <strong>到期日:</strong>
                    <span>${food.expiry_date || '未知'}</span>
                </div>
                <div class="detail-row">
                    <strong>剩餘時間:</strong>
                    <span>${daysText}</span>
                </div>
                <div class="detail-row">
                    <strong>數量:</strong>
                    <span>${food.quantity} ${food.unit}</span>
                </div>
                ${food.barcode ? `
                <div class="detail-row">
                    <strong>條碼:</strong>
                    <span>${food.barcode}</span>
                </div>
                ` : ''}
                ${food.batch_number ? `
                <div class="detail-row">
                    <strong>批號:</strong>
                    <span>${food.batch_number}</span>
                </div>
                ` : ''}
                ${food.notes ? `
                <div class="detail-row">
                    <strong>備註:</strong>
                    <span>${this.escapeHtml(food.notes)}</span>
                </div>
                ` : ''}
            </div>
        `;
        
        modal.classList.add('show');
    }
    
    closeModal() {
        document.getElementById('foodModal').classList.remove('show');
    }
    
    getStatusClass(status) {
        switch (status) {
            case '已過期': return 'expired';
            case '即將到期': return 'expiring';
            case '注意': return 'expiring';
            default: return 'normal';
        }
    }
    
    getStatusText(status) {
        return status || '正常';
    }
    
    getDaysText(days) {
        if (days === null || days === undefined) return '未知';
        if (days < 0) return `已過期 ${Math.abs(days)} 天`;
        if (days === 0) return '今天到期';
        if (days === 1) return '明天到期';
        return `還有 ${days} 天`;
    }
    
    updateConnectionStatus(connected) {
        const statusElement = document.getElementById('connectionStatus');
        this.isConnected = connected;
        
        if (connected) {
            statusElement.className = 'connection-status connected';
            statusElement.innerHTML = '<i class="fas fa-wifi"></i> 已連接';
        } else {
            statusElement.className = 'connection-status disconnected';
            statusElement.innerHTML = '<i class="fas fa-wifi"></i> 連接失敗';
        }
    }
    
    showNotification(message, type = 'info') {
        // 創建通知元素
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.innerHTML = `
            <i class="fas fa-${type === 'success' ? 'check' : type === 'error' ? 'times' : 'info'}"></i>
            ${message}
        `;
        
        // 添加樣式
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 15px 20px;
            border-radius: 8px;
            color: white;
            font-weight: 500;
            z-index: 2000;
            transform: translateX(100%);
            transition: transform 0.3s ease;
            background: ${type === 'success' ? '#2ecc71' : type === 'error' ? '#e74c3c' : '#3498db'};
        `;
        
        document.body.appendChild(notification);
        
        // 顯示動畫
        setTimeout(() => {
            notification.style.transform = 'translateX(0)';
        }, 100);
        
        // 自動移除
        setTimeout(() => {
            notification.style.transform = 'translateX(100%)';
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.parentNode.removeChild(notification);
                }
            }, 300);
        }, 3000);
    }
    
    showError(message) {
        console.error(message);
        // 可以在這裡添加錯誤顯示邏輯
    }
    
    startAutoRefresh() {
        this.stopAutoRefresh();
        this.refreshTimer = setInterval(() => {
            this.loadData();
        }, this.refreshInterval * 1000);
    }
    
    stopAutoRefresh() {
        if (this.refreshTimer) {
            clearInterval(this.refreshTimer);
            this.refreshTimer = null;
        }
    }
    
    restartAutoRefresh() {
        this.startAutoRefresh();
    }
    
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// 添加模態框樣式
const modalStyles = `
    .detail-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 10px 0;
        border-bottom: 1px solid #ecf0f1;
    }
    
    .detail-row:last-child {
        border-bottom: none;
    }
    
    .detail-row strong {
        color: #2c3e50;
        min-width: 80px;
    }
    
    .food-detail-modal .status-badge {
        position: static;
        margin: 0;
    }
`;

// 添加樣式到頁面
const styleSheet = document.createElement('style');
styleSheet.textContent = modalStyles;
document.head.appendChild(styleSheet);

// 初始化應用
document.addEventListener('DOMContentLoaded', () => {
    new FoodExpiryMonitor();
});

// 處理頁面可見性變化
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
        // 頁面變為可見時重新載入數據
        if (window.foodMonitor) {
            window.foodMonitor.loadData();
        }
    }
});

// 將實例保存到全域變數以便調試
window.addEventListener('load', () => {
    if (!window.foodMonitor) {
        window.foodMonitor = new FoodExpiryMonitor();
    }
});


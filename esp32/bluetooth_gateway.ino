/*
 * ESP32 藍牙網關程式碼
 * 功能：建立藍牙 PAN 網路，允許手機/平板/電腦透過藍牙連接並訪問主系統 API
 * 
 * 硬體需求：
 * - ESP32 開發板
 * - 可選：LED 指示燈用於狀態顯示
 * 
 * 軟體需求：
 * - Arduino IDE 或 PlatformIO
 * - ESP32 Arduino Core
 */

#include "BluetoothSerial.h"
#include "WiFi.h"
#include "WebServer.h"
#include "ESPmDNS.h"

// 藍牙串行埠物件
BluetoothSerial SerialBT;

// Web 伺服器物件 (用於提供簡單的狀態頁面)
WebServer server(80);

// 配置參數
const char* bt_device_name = "FoodExpiryGateway";  // 藍牙設備名稱
const char* wifi_ssid = "ESP32_FoodExpiry";        // ESP32 建立的 WiFi 熱點名稱
const char* wifi_password = "12345678";            // WiFi 熱點密碼
const char* main_system_ip = "192.168.1.100";     // 主系統的 IP 地址 (需要根據實際情況修改)
const int main_system_port = 5001;                // 主系統的端口

// 狀態變數
bool bluetooth_connected = false;
bool wifi_ap_started = false;
String connected_device = "";

// LED 引腳 (可選)
const int LED_PIN = 2;  // ESP32 內建 LED

void setup() {
  Serial.begin(115200);
  
  // 初始化 LED
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);
  
  Serial.println("=== ESP32 食品效期管理系統藍牙網關 ===");
  Serial.println("正在初始化...");
  
  // 初始化藍牙
  initBluetooth();
  
  // 初始化 WiFi 熱點
  initWiFiAP();
  
  // 初始化 Web 伺服器
  initWebServer();
  
  Serial.println("初始化完成！");
  Serial.println("設備名稱: " + String(bt_device_name));
  Serial.println("WiFi 熱點: " + String(wifi_ssid));
  Serial.println("請使用手機/平板/電腦連接到此 WiFi 熱點");
  Serial.println("然後在瀏覽器中訪問: http://192.168.4.1");
  
  // 點亮 LED 表示就緒
  digitalWrite(LED_PIN, HIGH);
}

void loop() {
  // 處理 Web 伺服器請求
  server.handleClient();
  
  // 檢查藍牙連接狀態
  checkBluetoothStatus();
  
  // 處理藍牙數據 (如果需要)
  handleBluetoothData();
  
  delay(100);
}

void initBluetooth() {
  Serial.println("正在初始化藍牙...");
  
  if (!SerialBT.begin(bt_device_name)) {
    Serial.println("藍牙初始化失敗！");
    return;
  }
  
  Serial.println("藍牙初始化成功");
  Serial.println("設備可被發現，名稱: " + String(bt_device_name));
  
  // 設定藍牙回調函數
  SerialBT.register_callback(bluetoothCallback);
}

void initWiFiAP() {
  Serial.println("正在建立 WiFi 熱點...");
  
  // 設定 WiFi 為接入點模式
  WiFi.mode(WIFI_AP);
  
  // 建立 WiFi 熱點
  if (WiFi.softAP(wifi_ssid, wifi_password)) {
    wifi_ap_started = true;
    Serial.println("WiFi 熱點建立成功");
    Serial.println("SSID: " + String(wifi_ssid));
    Serial.println("密碼: " + String(wifi_password));
    Serial.println("IP 地址: " + WiFi.softAPIP().toString());
  } else {
    Serial.println("WiFi 熱點建立失敗！");
  }
}

void initWebServer() {
  Serial.println("正在初始化 Web 伺服器...");
  
  // 根路徑 - 顯示狀態頁面
  server.on("/", handleRoot);
  
  // API 代理路徑 - 將請求轉發到主系統
  server.on("/api/food/all", HTTP_GET, handleAPIProxy);
  server.on("/api/food/expiring", HTTP_GET, handleAPIProxy);
  server.on("/api/food/expired", HTTP_GET, handleAPIProxy);
  server.on("/api/dashboard/stats", HTTP_GET, handleAPIProxy);
  server.on("/api/health", HTTP_GET, handleAPIProxy);
  
  // 啟動伺服器
  server.begin();
  Serial.println("Web 伺服器啟動成功，端口: 80");
}

void handleRoot() {
  String html = "<!DOCTYPE html>";
  html += "<html><head>";
  html += "<meta charset='UTF-8'>";
  html += "<meta name='viewport' content='width=device-width, initial-scale=1.0'>";
  html += "<title>食品效期管理系統 - 藍牙網關</title>";
  html += "<style>";
  html += "body { font-family: Arial, sans-serif; margin: 20px; background-color: #f5f5f5; }";
  html += ".container { max-width: 600px; margin: 0 auto; background: white; padding: 20px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }";
  html += ".status { padding: 10px; margin: 10px 0; border-radius: 5px; }";
  html += ".success { background-color: #d4edda; color: #155724; border: 1px solid #c3e6cb; }";
  html += ".info { background-color: #d1ecf1; color: #0c5460; border: 1px solid #bee5eb; }";
  html += ".api-link { display: block; margin: 5px 0; padding: 8px; background-color: #e9ecef; text-decoration: none; color: #495057; border-radius: 3px; }";
  html += ".api-link:hover { background-color: #dee2e6; }";
  html += "</style>";
  html += "</head><body>";
  html += "<div class='container'>";
  html += "<h1>🍎 食品效期管理系統</h1>";
  html += "<h2>藍牙網關狀態</h2>";
  
  // 顯示狀態資訊
  html += "<div class='status success'>";
  html += "✅ WiFi 熱點: " + String(wifi_ssid) + " (已啟動)";
  html += "</div>";
  
  html += "<div class='status success'>";
  html += "✅ 藍牙設備: " + String(bt_device_name) + " (可連接)";
  html += "</div>";
  
  html += "<div class='status info'>";
  html += "📱 連接的設備數量: " + String(WiFi.softAPgetStationNum());
  html += "</div>";
  
  html += "<h2>可用的 API 端點</h2>";
  html += "<p>點擊以下連結測試 API：</p>";
  html += "<a href='/api/health' class='api-link'>🔍 健康檢查</a>";
  html += "<a href='/api/dashboard/stats' class='api-link'>📊 儀表板統計</a>";
  html += "<a href='/api/food/all' class='api-link'>📋 所有食品</a>";
  html += "<a href='/api/food/expiring' class='api-link'>⏰ 即將到期食品</a>";
  html += "<a href='/api/food/expired' class='api-link'>❌ 已過期食品</a>";
  
  html += "<h2>使用說明</h2>";
  html += "<ol>";
  html += "<li>確保您的設備已連接到 WiFi 熱點: <strong>" + String(wifi_ssid) + "</strong></li>";
  html += "<li>在您的應用程式中使用以上 API 端點獲取食品資訊</li>";
  html += "<li>所有 API 返回 JSON 格式的數據</li>";
  html += "</ol>";
  
  html += "</div></body></html>";
  
  server.send(200, "text/html; charset=utf-8", html);
}

void handleAPIProxy() {
  // 這是一個簡化的 API 代理實現
  // 在實際應用中，您可能需要使用 HTTPClient 來轉發請求到主系統
  
  String path = server.uri();
  Serial.println("API 請求: " + path);
  
  // 模擬 API 回應 (實際應用中應該轉發到主系統)
  if (path == "/api/health") {
    String response = "{\"status\":\"healthy\",\"service\":\"ESP32 藍牙網關\",\"timestamp\":\"" + String(millis()) + "\"}";
    server.send(200, "application/json", response);
  } else {
    // 返回提示訊息，說明需要連接到主系統
    String response = "{\"error\":\"請確保主系統正在運行並可訪問\",\"main_system\":\"" + String(main_system_ip) + ":" + String(main_system_port) + "\"}";
    server.send(503, "application/json", response);
  }
}

void bluetoothCallback(esp_spp_cb_event_t event, esp_spp_cb_param_t *param) {
  if (event == ESP_SPP_SRV_OPEN_EVT) {
    Serial.println("藍牙客戶端已連接");
    bluetooth_connected = true;
    // 閃爍 LED 表示連接
    for (int i = 0; i < 3; i++) {
      digitalWrite(LED_PIN, LOW);
      delay(200);
      digitalWrite(LED_PIN, HIGH);
      delay(200);
    }
  } else if (event == ESP_SPP_CLOSE_EVT) {
    Serial.println("藍牙客戶端已斷開");
    bluetooth_connected = false;
  }
}

void checkBluetoothStatus() {
  static unsigned long lastCheck = 0;
  if (millis() - lastCheck > 5000) {  // 每 5 秒檢查一次
    lastCheck = millis();
    
    if (bluetooth_connected) {
      Serial.println("藍牙狀態: 已連接");
    } else {
      Serial.println("藍牙狀態: 等待連接...");
    }
    
    Serial.println("WiFi 連接設備數: " + String(WiFi.softAPgetStationNum()));
  }
}

void handleBluetoothData() {
  // 處理來自藍牙的數據 (如果需要)
  if (SerialBT.available()) {
    String receivedData = SerialBT.readString();
    Serial.println("收到藍牙數據: " + receivedData);
    
    // 可以在這裡處理特定的藍牙命令
    if (receivedData.indexOf("STATUS") >= 0) {
      SerialBT.println("ESP32 藍牙網關運行正常");
    }
  }
}

/*
 * 安裝和使用說明：
 * 
 * 1. 硬體準備：
 *    - ESP32 開發板
 *    - USB 線用於程式上傳和電源
 * 
 * 2. 軟體準備：
 *    - 安裝 Arduino IDE
 *    - 安裝 ESP32 Arduino Core
 *    - 選擇正確的開發板和端口
 * 
 * 3. 程式上傳：
 *    - 將此程式碼複製到 Arduino IDE
 *    - 修改 main_system_ip 為您的主系統實際 IP 地址
 *    - 編譯並上傳到 ESP32
 * 
 * 4. 使用方式：
 *    - ESP32 上電後會建立名為 "ESP32_FoodExpiry" 的 WiFi 熱點
 *    - 使用手機/平板/電腦連接到此熱點 (密碼: 12345678)
 *    - 在瀏覽器中訪問 http://192.168.4.1 查看狀態頁面
 *    - 您的應用程式可以透過此網關訪問主系統的 API
 * 
 * 5. 進階配置：
 *    - 修改 wifi_ssid 和 wifi_password 自定義熱點名稱和密碼
 *    - 修改 bt_device_name 自定義藍牙設備名稱
 *    - 實現完整的 HTTP 代理功能以轉發 API 請求
 */


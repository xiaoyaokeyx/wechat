const http = require('http');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// 配置项
const CONFIG = {
  port: 3000,
  scriptPath: './remote-script.sh', // 远程脚本路径
  logPath: './server-logs.txt' // 日志文件路径
};

// 确保日志目录存在
function ensureLogDir() {
  const logDir = path.dirname(CONFIG.logPath);
  if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
  }
}

// 记录日志
function log(message) {
  const timestamp = new Date().toISOString();
  const logEntry = `[${timestamp}] ${message}\n`;
  console.log(logEntry);
  fs.appendFileSync(CONFIG.logPath, logEntry);
}

// 执行脚本
function executeScript(params) {
  try {
    // 提取参数
    const { param1, param2, param3 } = params;
    
    // 构建命令，确保参数被正确转义
    // 使用JSON.stringify确保参数中的特殊字符被正确处理
    const safeParam1 = JSON.stringify(param1 || '').replace(/^"|"$/g, '');
    const safeParam2 = JSON.stringify(param2 || '').replace(/^"|"$/g, '');
    const safeParam3 = JSON.stringify(param3 || '').replace(/^"|"$/g, '');
    
    const command = `sh ${CONFIG.scriptPath} ${safeParam1} ${safeParam2} ${safeParam3}`;
    log(`执行命令: ${command}`);
    
    // 执行命令
    const output = execSync(command, { encoding: 'utf8' });
    log(`脚本执行成功: ${output}`);
    return {
      success: true,
      output: output
    };
  } catch (error) {
    log(`脚本执行失败: ${error.message}`);
    return {
      success: false,
      error: error.message
    };
  }
}

// 创建服务器
function createServer() {
  ensureLogDir();
  
  const server = http.createServer((req, res) => {
    if (req.method === 'GET') {
      // 处理GET请求
      const urlParams = new URL(req.url, `http://${req.headers.host}`).searchParams;
      const params = {
        param1: urlParams.get('param1'),
        param2: urlParams.get('param2'),
        param3: urlParams.get('param3')
      };
      
      log(`收到GET请求: ${JSON.stringify(params)}`);
      const result = executeScript(params);
      
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result));
    } else if (req.method === 'POST') {
      // 处理POST请求
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      
      req.on('end', () => {
        try {
          const params = JSON.parse(body);
          log(`收到POST请求: ${JSON.stringify(params)}`);
          const result = executeScript(params);
          
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(result));
        } catch (error) {
          log(`解析POST数据失败: ${error.message}`);
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            success: false,
            error: '无效的JSON数据'
          }));
        }
      });
    } else {
      // 不支持的请求方法
      res.writeHead(405, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: false,
        error: '不支持的请求方法'
      }));
    }
  });
  
  // 启动服务器
  server.listen(CONFIG.port, () => {
    log(`服务器运行在 http://localhost:${CONFIG.port}`);
  });

  // 处理服务器错误
  server.on('error', (error) => {
    log(`服务器错误: ${error.message}`);
  });
}

// 启动服务器
createServer();
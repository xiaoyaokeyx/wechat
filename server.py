import http.server
import socketserver
import json
import urllib.parse
import time
import threading
import logging
import requests
import os
import socket
import ssl
from datetime import datetime

# 配置项
CONFIG = {
    'port': 11111,
    'log_path': './server-logs.txt',  # 日志文件路径
    'timeout': 10,  # 请求超时时间（秒）
    'use_ssl': True,  # 启用SSL，使用HTTPS
    'ssl_cert': './ssl/fullchain1.pem',  # 使用完整证书链
    'ssl_key': './ssl/privkey1.pem'  # 使用私钥
}

# 配置日志
logging.basicConfig(
    level=logging.INFO,
    format='[%(asctime)s] %(message)s',
    datefmt='%Y-%m-%d %H:%M:%S',
    handlers=[
        logging.FileHandler(CONFIG['log_path']),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

# 任务跟踪字典
active_tasks = {}

# 访问网址任务
def visit_url_task(task_id, url, period, times):
    """
    按照指定的周期和次数访问指定的网址
    :param task_id: 任务唯一标识
    :param url: 要访问的网址
    :param period: 访问周期（秒）
    :param times: 访问次数
    """
    if not url.startswith('http'):
        url = f'http://{url}'
        logger.warning(f'网址缺少协议前缀，自动补全为: {url}')

    # 初始化任务状态
    active_tasks[task_id] = {
        'status': 'running',
        'url': url,
        'period': period,
        'total_times': times,
        'completed_times': 0,
        'success_count': 0,
        'fail_count': 0,
        'start_time': datetime.now().isoformat()
    }

    success_count = 0
    fail_count = 0

    for i in range(times):
        try:
            logger.info(f'任务 {task_id}: 第 {i+1}/{times} 次访问: {url}')
            response = requests.get(url, timeout=CONFIG['timeout'])
            response.raise_for_status()  # 如果状态码不是200，抛出异常
            success_count += 1
            logger.info(f'任务 {task_id}: 访问成功: {url}, 状态码: {response.status_code}')
        except Exception as e:
            fail_count += 1
            logger.error(f'任务 {task_id}: 访问失败: {url}, 错误: {str(e)}')

        # 更新任务状态
        active_tasks[task_id].update({
            'completed_times': i + 1,
            'success_count': success_count,
            'fail_count': fail_count
        })

        # 如果不是最后一次，等待指定周期
        if i < times - 1:
            logger.info(f'任务 {task_id}: 等待 {period} 秒后进行下一次访问')
            time.sleep(period)

    # 完成任务
    active_tasks[task_id]['status'] = 'completed'
    active_tasks[task_id]['end_time'] = datetime.now().isoformat()

    logger.info(f'任务 {task_id} 已完成: 成功 {success_count} 次, 失败 {fail_count} 次, 共 {times} 次')

    # 可以选择保留已完成任务的记录，或者在一段时间后清理
    return {
        'success': success_count,
        'fail': fail_count,
        'total': times
    }

# 自定义请求处理器
class RequestHandler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        """处理GET请求"""
        # 解析URL参数
        parsed_url = urllib.parse.urlparse(self.path)
        params = dict(urllib.parse.parse_qsl(parsed_url.query))
        
        # 检查是否是查询任务状态的请求
        if parsed_url.path == '/status' and 'task_id' in params:
            self.handle_status_request(params['task_id'])
            return

        logger.info(f'收到GET请求: {params}')
        result = self.process_request(params)

        # 发送响应
        self.send_response(200)
        self.send_header('Content-type', 'application/json')
        self.end_headers()
        self.wfile.write(json.dumps(result).encode())

    def do_POST(self):
        """处理POST请求"""
        # 读取请求体
        content_length = int(self.headers['Content-Length'])
        post_data = self.rfile.read(content_length).decode()

        try:
            params = json.loads(post_data)
            logger.info(f'收到POST请求: {params}')
            result = self.process_request(params)
        except json.JSONDecodeError:
            logger.error('解析POST数据失败: 无效的JSON格式')
            result = {
                'success': False,
                'error': '无效的JSON数据'
            }

        # 发送响应
        self.send_response(200)
        self.send_header('Content-type', 'application/json')
        self.end_headers()
        self.wfile.write(json.dumps(result).encode())

    def process_request(self, params):
        """处理请求参数并执行访问任务"""
        # 验证参数
        required_params = ['url', 'period', 'times']
        for param in required_params:
            if param not in params:
                logger.error(f'缺少必填参数: {param}')
                return {
                    'success': False,
                    'error': f'缺少必填参数: {param}'
                }

        # 提取参数
        url = params['url']

        try:
            period = int(params['period'])
            times = int(params['times'])

            # 参数校验
            if period <= 0:
                return {
                    'success': False,
                    'error': '访问周期必须大于0'
                }
            if times <= 0:
                return {
                    'success': False,
                    'error': '访问次数必须大于0'
                }

            # 生成唯一任务ID
            task_id = f"task_{datetime.now().strftime('%Y%m%d%H%M%S%f')}_{threading.get_ident()}"
            
            # 创建线程执行访问任务
            logger.info(f'开始执行访问任务: 任务ID={task_id}, 网址={url}, 周期={period}秒, 次数={times}')
            thread = threading.Thread(
                target=visit_url_task,
                args=(task_id, url, period, times)
            )
            thread.daemon = True
            thread.start()

            return {
                'success': True,
                'message': f'访问任务已启动: 将按 {period} 秒周期访问 {url} {times} 次',
                'task_id': task_id
            }
        except ValueError:
            logger.error('参数格式错误: 周期和次数必须是整数')
            return {
                'success': False,
                'error': '周期和次数必须是整数'
            }
        
    def handle_status_request(self, task_id):
        """处理任务状态查询请求"""
        logger.info(f'收到任务状态查询请求: task_id={task_id}')
        
        # 检查任务是否存在
        if task_id in active_tasks:
            task_status = active_tasks[task_id]
            result = {
                'success': True,
                'task_id': task_id,
                'status': task_status['status'],
                'url': task_status['url'],
                'period': task_status['period'],
                'total_times': task_status['total_times'],
                'completed_times': task_status['completed_times'],
                'success_count': task_status['success_count'],
                'fail_count': task_status['fail_count']
            }
        else:
            result = {
                'success': False,
                'error': f'任务 {task_id} 不存在'
            }
        
        # 发送响应
        self.send_response(200)
        self.send_header('Content-type', 'application/json')
        self.end_headers()
        self.wfile.write(json.dumps(result).encode())

    def log_message(self, format, *args):
        """覆盖日志方法，使用我们自己的logger"""
        logger.info(f'{self.client_address[0]} - - [{self.log_date_time_string()}] {format % args}')

# 创建支持IPv6的服务器类
class ThreadedIPv6TCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    address_family = socket.AF_INET6  # 使用IPv6协议族
    allow_reuse_address = True  # 允许地址复用

# 创建服务器
def create_server():
    try:
        # 确保日志目录存在
        log_dir = os.path.dirname(CONFIG['log_path'])
        if log_dir and not os.path.exists(log_dir):
            os.makedirs(log_dir, exist_ok=True)

        # 创建支持IPv6的服务器
        with ThreadedIPv6TCPServer(('::', CONFIG['port']), RequestHandler) as httpd:
            # 配置SSL/TLS
            if CONFIG['use_ssl']:
                # 检查SSL证书和密钥文件是否存在
                if os.path.exists(CONFIG['ssl_cert']) and os.path.exists(CONFIG['ssl_key']):
                    # 创建SSL上下文
                    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
                    # 设置TLS版本为TLS 1.2
                    context.minimum_version = ssl.TLSVersion.TLSv1_2
                    context.maximum_version = ssl.TLSVersion.TLSv1_2
                    try:
                        context.load_cert_chain(certfile=CONFIG['ssl_cert'], keyfile=CONFIG['ssl_key'])
                        # 包装服务器socket
                        httpd.socket = context.wrap_socket(httpd.socket, server_side=True)
                        logger.info(f'服务器已配置SSL，运行在HTTPS IPv6地址上，端口: {CONFIG["port"]}')
                        logger.info(f'访问地址: https://[::1]:{CONFIG["port"]}')
                    except Exception as e:
                        logger.error(f'SSL配置失败: {str(e)}')
                        logger.info('回退到HTTP模式')
                        logger.info(f'服务器运行在HTTP IPv6地址上，端口: {CONFIG["port"]}')
                        logger.info(f'访问地址: http://[::1]:{CONFIG["port"]}')
                else:
                    logger.warning(f'未找到SSL证书或密钥文件，回退到HTTP模式')
                    logger.info(f'服务器运行在HTTP IPv6地址上，端口: {CONFIG["port"]}')
                    logger.info(f'访问地址: http://[::1]:{CONFIG["port"]}')
            else:
                logger.info(f'服务器运行在HTTP IPv6地址上，端口: {CONFIG["port"]}')
                logger.info(f'访问地址: http://[::1]:{CONFIG["port"]}')
            
            httpd.serve_forever()
    except Exception as e:
        logger.error(f'服务器启动失败: {str(e)}')

# 启动服务器
if __name__ == '__main__':
    create_server()
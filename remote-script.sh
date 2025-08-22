#!/bin/bash

# 远程执行脚本示例
# 该脚本接收三个参数并执行相应操作

# 参数1
param1=$1
# 参数2
param2=$2
# 参数3
param3=$3

# 打印参数信息
echo "接收到的参数："
echo "参数1: $param1"
echo "参数2: $param2"
echo "参数3: $param3"

# 这里可以添加实际要执行的命令
# 例如，可以根据参数执行不同的操作
if [ -n "$param1" ]; then
  echo "执行与参数1相关的操作: $param1"
fi

if [ -n "$param2" ]; then
  echo "执行与参数2相关的操作: $param2"
fi

if [ -n "$param3" ]; then
  echo "执行与参数3相关的操作: $param3"
fi

# 返回成功信息
echo "脚本执行完成"
exit 0
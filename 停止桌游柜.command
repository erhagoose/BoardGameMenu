#!/bin/zsh
label=local.haotian.boardgamemenu
if launchctl list "$label" >/dev/null 2>&1; then
  launchctl remove "$label" && echo "已停止桌游柜，所有藏库数据保持不变。"
else
  echo "后台桌游柜未运行。如果是手动启动，请在对应的终端按 Ctrl+C。"
fi

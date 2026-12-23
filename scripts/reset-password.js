import { DatabaseSync } from 'node:sqlite'
import { createInterface } from 'node:readline/promises'
import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
const file = resolve(process.env.DATA_DIR || 'data', 'shelf.sqlite')
if (!existsSync(file)) throw Error('未找到半日闲数据库')
const rl = createInterface({ input: process.stdin, output: process.stdout })
const answer = await rl.question('请先停止半日闲。输入 RESET 清除管理员密码，保留桌游资料和评分\n')
rl.close()
if (answer === 'RESET') {
  const db = new DatabaseSync(file)
  db.prepare("DELETE FROM settings WHERE key='pass'").run()
  db.close()
  console.log('密码已重置，重新启动后请在 localhost 设置新密码。')
}

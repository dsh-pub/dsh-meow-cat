# dsh-meow-cat

每当 DeepSeek Harness Web 界面里的一轮对话结束，一只小猫 🐈 就会跑过窗口底部，带着"喵~"气泡和一声猫叫。喵声是运行时实时合成的——没有音频资源、没有外部 URL、零依赖——整个插件就是两个纯 JavaScript 文件加一行 bundle patch。

## 安装

```bash
npx dshpub add dsh-pub/dsh-meow-cat --profile web
```

该命令会固定当前公开 commit、校验 bundle 契约，并转发给原生的 `dsh plugin --profile web add …`。安装后重启 `dsh web` 进程；下次打开页面时小猫加载，当前这轮对话结束时它第一次跑出来。

## 工作原理

- **Node 半端**(`lib/index.js`):在 host 面监听 `agent/status` 事件(`idle` 即一轮对话结束),把完成轮数通过 `GET /plugins/dsh-meow-cat/status` 提供给浏览器。
- **浏览器半端**(`lib/client.js`):轮询该端点,计数每增加一次,就在点击穿透的固定图层上跑一段纯 CSS 小猫动画,并播放合成的喵声。
- **喵声合成**:在内存里生成 16-bit 单声道 WAV——520→760→430 Hz 的"mi-aa-ou"音高轮廓,带中段颤音和鼻音泛音列——以 base64 data URI 播放。

## 配置

开箱即用。如需实时调整,在浏览器控制台写入 JSON 覆盖项(每次轮询都会重读):

```js
localStorage.setItem("dsh-meow-cat.config", JSON.stringify({
  enabled: true,   // 总开关
  pollMs: 1500,    // 轮询间隔,最小 250
  volume: 1.0,     // 音量 0~1
  debug: false,    // 控制台诊断日志
}))
```

## 已知限制

- 浏览器在页面发生用户手势前会拦截有声播放:刚刷新页面后的第一声喵可能是静音(随便发一条消息即可解锁)。
- 计数器是 `dsh web` 进程级、host 面的:进程里**任意**会话结束一轮对话都会触发小猫,服务重启后计数归零。
- 收录徽章在收录 commit 部署前会显示 `not listed`。

## 许可证

MIT —— 见 [LICENSE](./LICENSE)。

# BlueDream 桌宠

BlueDream 博客的 Windows 桌宠。安装后可从桌面快捷方式和开始菜单启动，角色会在主显示器任务栏上方活动。

## 操作

- 右下角液态玻璃按钮依次切换 NAVI、MIKU、POD、利姆鲁、OFF、ALL。右键按钮或系统托盘图标可直接选角色，也可以置顶、全息表演和退出。
- 点击桌宠可触发台词和表情。拖起一个角色放到另一个上方可以叠叠乐。连点利姆鲁两次可在两种形态间切换。连续点击其他角色四次可触发全息彩蛋。
- 启动 Windows 版网易云音乐后，角色按钮旁会出现「歌词」。打开开关并把网易云收进系统托盘，播放时歌词会出现在桌宠旁边。暂停、退出网易云或还原其窗口都会收起歌词。
- 右下角播放图标可暂停或继续网易云，选歌在网易云客户端完成。歌词助手仅在打开歌词功能后运行，使用网易云曲目识别和歌词接口。首次对齐进度可能需要十几秒。个别曲目没有时间轴歌词，或客户端版本不兼容时，桌宠仍可正常使用。关掉开关即可停止歌词助手。

## 设置与剪贴板

- 右下角齿轮打开设置，可开关 Windows 登录时自启，并选择角色是否参加全员模式。隐藏的角色也会从快捷切换列表移除。「删除」会从角色列表移除角色，可在「获取宠物」重新下载仍在目录里发布的角色。
- 设置中的「关于」可打开作者 GitHub 主页和桌宠项目。发布桌宠仓库后，可在 `package.json` 的 `repository.url` 配置在线项目地址。
- 设置中的「获取宠物」读取博客的 `/pets/catalog.json`。当前公用目录可从博客的 GitHub 仓库下载；发布新版目录和像素图后，在这里刷新即可看到新角色或更新。
- 右键点击桌宠直接打开剪贴板仓库。文字可以拖入接受文本拖放的应用；文件可以拖进资源管理器或支持文件拖放的应用。也可以用「复制」恢复一条记录。文件保留原路径，重新使用时按复制处理。
- 仓库保留桌宠运行期间最近五条文字或文件记录。记录保存在当前 Windows 用户数据目录，经 Windows 账户加密。

## 发布新宠物

在博客的 `public/pets/` 放入 PNG 精灵图，并给 `catalog.json` 增加记录。每项包含角色 `id`、`name`、递增的整数 `version`、`layout`、PNG 的 `file` 文件名及 `sha256`。原有角色保持原来的 ID 和版式。

| 版式 | PNG 尺寸 | 帧说明 |
| --- | --- | --- |
| `humanoid` | 352 × 32 | 11 列 32 × 32，沿用博客 Navi 的帧顺序 |
| `hover` | 96 × 24 | 4 列 24 × 24，沿用博客 POD 的帧顺序 |
| `dual` | 352 × 64 | 11 列 32 × 32，两行对应两种形态 |

博客部署后，Windows 客户端刷新目录即可下载。桌宠验证 SHA-256、图像类型和精灵图尺寸后才安装。

## 构建

在 Windows x64 上准备 Node.js 24、Python 3.13、Windows 10/11 SDK 的 WinRT 元数据，以及 Windows 自带的 .NET Framework 4.8。安装依赖和打包命令如下。

```powershell
npm ci
py -3.13 -m venv .build-venv
.\.build-venv\Scripts\python.exe -m pip install -r native\requirements.txt
npm run dist
```

安装包位于 `dist/BlueDream-Pet-Setup-1.0.0-x64.exe`。`npm run check` 检查 TypeScript 与 Electron 主进程脚本，`npm run build:lyrics` 可单独构建歌词助手。

像素素材和角色逻辑来自 BlueDream 博客的 `4201039` 版本。实时歌词使用 [netease-lyric-api](https://github.com/maker114/netease-lyric-api)，许可证随歌词助手附带。

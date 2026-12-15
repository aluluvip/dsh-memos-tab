# dsh-memos-panel

在 DSH 左侧边栏的 **Memos** 面板里浏览、搜索、新建和编辑 memos（usememos）笔记。

> 非官方插件，与 Memos 项目无隶属或背书关系。

## 安装

```sh
dsh plugin --profile web add github:aluluvip/dsh-memos-tab
```

安装后重启 dsh web 或按界面提示启用插件。`web` 换成你的 profile 名称。

## 配置

打开 **设置 → Memos**，填写服务器地址和访问令牌（在 memos 网页端
「设置 → Access Tokens」创建），点「保存并测试」。

## 功能

- 左侧边栏「插件」下方提供 **Memos** 入口，打开主面板：列表、搜索（`#标签`
  可搜标签）、加载更多。
- 右侧边栏保留 **Memos** 标签页，可从右侧边栏引导页的 Memos 卡片打开。
- 新建、编辑、删除笔记；支持私密 / 受保护 / 公开可见性与置顶。可见性只在
  卡片右上角显示一个单色图标（私密锁、受保护双人、公开地球），悬停可看文字。
  置顶笔记在右上角该图标前多一个书签图标，点击它即取消置顶（无需进入编辑），
  取消后该图标自动隐藏。
- 笔记内容按 Markdown 渲染：标题、列表、代码块、引用、粗体/斜体、链接、
  分隔线、行内代码、**图片**；列表摘要为 Markdown 格式。点击列表中的笔记
  直接进入编辑页（纯文本 Markdown 编辑，无预览页签），保存后可回到列表查看渲染。
- 面板列表直接按原格式渲染笔记，单个块最高约 180px，超出部分折叠并提供
  「展开全文 / 收起」按钮；同一时间只展开一条，点卡片其他位置照常进入编辑。
- 连接信息在 **设置 → Memos** 中填写，支持保存并测试连接；面板内不再放置
  设置入口。
- 令牌只保存在本机 Host：优先写入 DSH 凭据库记录
  `dsh-memos-panel/connection`；未配置时会只读回退读取现有
  `dsh-memos` 插件的 `~/.dsh/dsh-memos.json`，无需重新填写。

## 使用

1. 在 DSH 插件管理页安装本目录（或通过插件管理器添加本地插件目录）。
2. 点击左侧边栏 **插件** 下方的 **Memos** 入口打开主面板；也可以在右侧边栏
   引导页点击 **Memos** 卡片，作为标签页打开。
3. 如果之前配置过只读 `dsh-memos` 插件，面板会直接复用它的服务器地址和令牌；
   否则打开 **设置 → Memos**，填写服务器地址与访问令牌（在 memos 网页端
   「设置 → Access Tokens」创建），点「保存并测试」。

## 说明

- 通过 memos v1 API（`/api/v1/...`）调用，已在 memos **0.31.0** 上验证；
  编辑操作需要该令牌具备 memos 账户相应权限。
- memos v0.31 的创建接口会忽略 `pinned`，插件会在创建后额外发送一次置顶
  更新；如果这一步失败，面板会提示「已保存，但置顶失败」。
- `SPACE` 可见性依赖 memos 的「空间」；本面板只允许保留已有 `SPACE` 笔记的
  可见性，不支持新建 `SPACE` 笔记。
- 所有网络请求都由本机 Host 发起，浏览器不会拿到完整令牌。
- 图片无需点开预览即可直接显示：外链图片（`![](https://…)`）由浏览器直连；
  上传到 memos 的附件（`![](/file/attachments/…)` 以及笔记自带的图片附件）
  走本机 Host 的 `/api/dsh-memos-panel/attachment/…` 代理，**令牌不会进入页面**。
  只读图片，其他类型附件不渲染；加载失败时回退为说明文字加原始链接。
- 删除需要先点「删除」，再在出现的操作中点击「确认删除」。
- 未保存的编辑内容不会在关闭页面后保留；返回列表时会提示放弃未保存修改。
- 面板与 agent 工具共用同一份连接配置，agent 无需自己翻配置文件或手写
  curl：
  - 读：`memos_search`（多关键词一次查，彼此为「或」）、`memos_get`、
    `memos_list`、`memos_status`
  - 写：`memos_create`、`memos_update`、`memos_delete`
  - `memos_get` 默认返回纯文本正文以省 token，需要原始 Markdown 时传
    `raw: true`。
  - `memos_search` / `memos_list` 只返回 id、日期和一行标题，**不返回正文**；
    这样一次列举不会把大量私密内容（密钥、密码）灌进模型上下文，读正文必须
    显式用 `memos_get`。
  - `memos_delete` 必须显式传 `confirm: true`；不带时只返回待删内容预览，
    不会删除。
- Markdown 渲染是插件自带的轻量实现（不依赖第三方库），不支持表格、脚注、
  数学公式和 HTML 内联。

## 图标与商标

界面中的 Memos 标识来自 Memos 官方品牌资源
（https://usememos.com/brand，`mark-small.svg`），仅用于标识本插件对接的是
Memos，不表示 Memos 官方出品或背书。Memos 的名称和标识相关权利归其权利人
所有；公开发布时请遵循官方品牌指南并保留本说明。

「公开」「受保护」可见性和置顶标记使用的 earth、users、bookmark，以及搜索框的
search 图标取自 lucide（https://lucide.dev，ISC 许可），原始路径未作修改。

市场图标（`assets/icon-180.png`）由两部分合成：Memos 官方 `mark-small.svg`
与 DeepSeek 鲸鱼标识（取自 DSH 自带 `FishLogo` 的公开路径）。仅用于标识本插件
同时对接 Memos 与运行在 DeepSeek Harness 上，不表示双方官方出品或背书。

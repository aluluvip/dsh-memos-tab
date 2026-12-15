<div align="center">

![Memos 笔记面板](assets/icon-180.png)

# Memos 笔记面板

**在 DeepSeek Harness 里浏览、搜索、编辑自托管的 Memos 笔记，并把读写能力交给 agent。**

非官方插件，与 Memos 项目无隶属或背书关系。

</div>

## 安装

```sh
dsh plugin --profile web add github:aluluvip/dsh-memos-tab
```

安装后启用插件（`web` 换成你的 profile 名称）。

## 配置

打开 **设置 → Memos**，填写服务器地址和访问令牌（在 memos 网页端「设置 → Access Tokens」创建），点「保存并测试」。

令牌保存在本机 DSH 凭据库（`dsh-memos-tab/connection`），浏览器只见掩码；若已装只读的 `dsh-memos` 插件，会自动只读回退到它的 `~/.dsh/dsh-memos.json`，无需重新填写。

## 面板功能

- **入口**：左侧栏「插件」下的 Memos 入口（可在设置里关闭），以及右侧栏的 Memos 标签页。
- **浏览**：按时间倒序、置顶优先；支持关键词和 `#标签` 搜索、分页加载更多。
- **笔记卡片**：列表按原格式渲染笔记，超出高度折叠为「展开全文 / 收起」。
- **Markdown**：标题、列表、代码块（带一键复制）、引用、粗体/斜体、链接、分隔线、行内代码、图片。
- **编辑**：卡片右上角的铅笔按钮进入编辑页；新建可指定「所属空间」。
- **空间**：显示笔记所属空间的图标和名称（来自 memos 空间设置）。
- **位置**：显示笔记的定位地址，点击在高德地图中打开。
- **链接备忘录**：引用关系显示为「引用 / 被引用」条目，点击进入只读预览页（可在预览页切换到编辑）。
- **可见性**：私密 / 受保护 / 公开 / 空间，以图标显示；置顶笔记的书签图标为蓝色。

## Agent 工具

面板与 agent 共用同一份连接配置，agent 无需自己找配置或手写 curl：

| 类型 | 工具 |
|---|---|
| 读 | `memos_search`、`memos_get`、`memos_list`、`memos_status` |
| 写 | `memos_create`、`memos_update`、`memos_delete` |

- `memos_search` / `memos_list` 只返回 id、日期和一行标题，**不返回正文**——避免把私密内容（密钥、密码）灌进模型上下文；读正文须显式用 `memos_get`。
- `memos_get` 默认返回纯文本省 token，需要原始 Markdown 时传 `raw: true`。
- `memos_search` 支持多个关键词一次查询，彼此为「或」。
- `memos_delete` 必须显式传 `confirm: true`，否则只返回待删预览。

## 技术说明

- 通过 memos v1 API（`/api/v1/...`）调用，已在 memos **0.31.0** 上验证。
- 所有网络请求由本机 Host 发起，令牌不进入浏览器；附件图片走 Host 代理，不渲染非图片附件。
- 删除需二次确认；未保存的编辑内容不会保留，返回列表会提示。
- Markdown 渲染为插件自带轻量实现（无第三方依赖），不支持表格、脚注、数学公式和 HTML 内联。
- `SPACE` 可见性依赖 memos 的「空间」：可保留已有 `SPACE` 笔记的可见性，不支持新建 `SPACE` 笔记。

## 图标与商标

- 界面中的 Memos 标识取自 [Memos 官方品牌资源](https://usememos.com/brand)（`mark-small.svg`），仅用于标识对接关系，不代表官方出品或背书。
- earth、users、bookmark、search、link、map-pin 等图标取自 [lucide](https://lucide.dev)（ISC 许可），空间图标数据取自 memos 前端（ISC 许可）。
- 顶部项目图标为参考 Memos 标识与 DeepSeek 鲸鱼标识自制的组合图，不代表双方官方出品或背书。

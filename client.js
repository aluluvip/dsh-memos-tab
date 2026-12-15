window.__ModuleLoader__.load({
  id: 'dsh-memos-tab',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useRef, useState, useSyncExternalStore } = React

    const PANEL_ID = 'memos'
    const SETTINGS_ID = 'memos-panel'
    const TAB_ID = 'dsh-memos-tab'
    const TAB_KIND = 'memos-panel'
    const NS = 'memosPanel'
    const API_BASE = '/api/dsh-memos-tab'
    const VIS_OPTIONS = ['PRIVATE', 'PROTECTED', 'PUBLIC', 'SPACE']
    // One neutral ink for every visibility, so the card's top-right marker
    // reads as a quiet status glyph rather than a coloured badge.
    const VIS_META = {
      private: { key: 'private', color: 'var(--dsw-alias-label-secondary)' },
      protected: { key: 'protected', color: 'var(--dsw-alias-label-secondary)' },
      public: { key: 'public', color: 'var(--dsw-alias-label-secondary)' },
      space: { key: 'space', color: 'var(--dsw-alias-label-secondary)' },
    }

    function createRevisionStore() {
      let version = 0
      const listeners = new Set()
      return {
        getSnapshot: () => version,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        bump: () => {
          version += 1
          for (const listener of listeners) listener()
        },
      }
    }

    const configRevision = createRevisionStore()

    /**
     * Whether the left-sidebar Memos entry is shown. Persisted in localStorage
     * so the choice survives reloads; the sidebar slot is registered only while
     * this is on, which removes the entry entirely rather than leaving a blank.
     */
    const SIDEBAR_ENTRY_KEY = 'dsh-memos-tab.sidebarEntry'
    function createSidebarEntryStore() {
      let shown = true
      try {
        const raw = localStorage.getItem(SIDEBAR_ENTRY_KEY)
        if (raw !== null) shown = raw !== '0' && raw !== 'false'
      } catch { /* storage unavailable: keep the default */ }
      const listeners = new Set()
      return {
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        getSnapshot: () => shown,
        set(value) {
          shown = Boolean(value)
          try { localStorage.setItem(SIDEBAR_ENTRY_KEY, shown ? '1' : '0') } catch { /* ignore */ }
          for (const listener of listeners) listener()
        },
      }
    }
    const sidebarEntryStore = createSidebarEntryStore()

    const DICT_ZH = {
      'title': 'Memos',
      'guide.title': 'Memos',
      'guide.description': '浏览、搜索、新建和编辑 memos 笔记',
      'settings': '设置',
      'back': '返回',
      'searchPlaceholder': '搜索内容或 #标签',
      'refresh': '刷新',
      'new': '新建笔记',
      'loading': '加载中…',
      'loadMore': '加载更多',
      'noMemos': '还没有笔记，点「新建」开始写吧。',
      'noResults': '没有找到匹配的笔记。',
      'retry': '重试',
      'editTitle': '编辑笔记',
      'newTitle': '新建笔记',
      'save': '保存',
      'saving': '保存中…',
      'saved': '已保存',
      'deleted': '已删除',
      'delete': '删除',
      'deleteConfirm': '确认删除',
      'cancel': '取消',
      'content': '内容',
      'contentPlaceholder': '写点什么…',
      'markdownHint': '支持 Markdown：标题、列表、代码块、引用、链接。',
      'copyCode': '复制代码',
      'copied': '已复制',
      'openInMap': '在高德地图中查看',
      'openLinkedMemo': '打开引用的笔记',
      'linkedMemo': '查看关联笔记',
      'linkedMemoUnavailable': '关联笔记不可用（缺少笔记 id）',
      'previewTitle': '笔记预览',
      'previewUnavailable': '笔记不可用',
      'edit': '编辑',
      'reference': '引用',
      'referenced': '被引用',
      'emptyMemo': '（空笔记）',
      'emptyContent': '内容不能为空。',
      'visibility': '可见性',
      'visibility.private': '私密',
      'visibility.protected': '受保护',
      'visibility.public': '公开',
      'visibility.space': '空间',
      'space': '所属空间',
      'spaceDefault': '默认（无空间）',
      'pinned': '置顶',
      'unsaved': '未保存',
      'savedHidden': '已保存，但被当前搜索过滤隐藏。',
      'pinFailed': '已保存，但置顶失败。',
      'expand': '展开全文',
      'collapse': '收起',
      'dismiss': '关闭提示',
      'unpin': '取消置顶',
      'unpinned': '已取消置顶',
      'updatedAt': '最近更新',
      'configTitle': 'memos 连接设置',
      'groupDisplay': '显示',
      'sidebarEntry': '在左侧栏显示 Memos 入口',
      'sidebarEntryHint': '关闭后左侧栏不再显示 Memos 入口；设置页和右侧栏标签页不受影响。',
      'serverUrl': '服务器地址',
      'serverUrlPlaceholder': 'https://memos.example.com',
      'accessToken': '访问令牌',
      'tokenKeep': '留空保持不变',
      'tokenPlaceholder': 'memos_pat_…',
      'currentToken': '当前令牌：',
      'configHint': '令牌保存在本机 DSH 凭据库中，由 Host 代为请求 memos；浏览器只拿到掩码。留空访问令牌会保留已保存的令牌。',
      'tokenHint': '访问令牌在 memos 网页端「设置 → Access Tokens」创建。',
      'legacyNote': '当前正在使用现有 dsh-memos 插件的凭据；在此保存后会写入本插件的 DSH 凭据记录。',
      'saveAndTest': '保存并测试',
      'configTestFailed': '连接失败',
      'discardConfirm': '放弃未保存的修改？',
      'notConfigured': '尚未配置 memos 连接。',
      'notConfiguredHint': '请打开 设置 → Memos，填写服务器地址和访问令牌。',
    }

    const DICT_EN = {
      'title': 'Memos',
      'guide.title': 'Memos',
      'guide.description': 'Browse, search, create, and edit memos notes',
      'settings': 'Settings',
      'back': 'Back',
      'searchPlaceholder': 'Search content or #tag',
      'refresh': 'Refresh',
      'new': 'New note',
      'loading': 'Loading…',
      'loadMore': 'Load more',
      'noMemos': 'No memos yet. Click New to write one.',
      'noResults': 'No matching memos.',
      'retry': 'Retry',
      'editTitle': 'Edit memo',
      'newTitle': 'New memo',
      'save': 'Save',
      'saving': 'Saving…',
      'saved': 'Saved',
      'deleted': 'Deleted',
      'delete': 'Delete',
      'deleteConfirm': 'Confirm delete',
      'cancel': 'Cancel',
      'content': 'Content',
      'contentPlaceholder': 'Write something…',
      'markdownHint': 'Markdown supported: headings, lists, code blocks, quotes, links.',
      'copyCode': 'Copy code',
      'copied': 'Copied',
      'openInMap': 'Open in Amap',
      'openLinkedMemo': 'Open the linked memo',
      'linkedMemo': 'View linked memo',
      'linkedMemoUnavailable': 'Linked memo unavailable (missing id)',
      'previewTitle': 'Memo preview',
      'previewUnavailable': 'Memo unavailable',
      'edit': 'Edit',
      'reference': 'Reference',
      'referenced': 'Referenced by',
      'emptyMemo': '(empty memo)',
      'emptyContent': 'Content cannot be empty.',
      'visibility': 'Visibility',
      'visibility.private': 'Private',
      'visibility.protected': 'Protected',
      'visibility.public': 'Public',
      'visibility.space': 'Space',
      'space': 'Space',
      'spaceDefault': 'Default (no space)',
      'pinned': 'Pinned',
      'unsaved': 'Unsaved',
      'savedHidden': 'Saved, but hidden by the current search filter.',
      'pinFailed': 'Saved, but pinning failed.',
      'expand': 'Show all',
      'collapse': 'Show less',
      'dismiss': 'Dismiss',
      'unpin': 'Unpin',
      'unpinned': 'Unpinned',
      'updatedAt': 'Updated',
      'configTitle': 'memos connection',
      'groupDisplay': 'Display',
      'sidebarEntry': 'Show Memos in the left sidebar',
      'sidebarEntryHint': 'When off, the left-sidebar Memos entry is hidden; Settings and the right-sidebar tab are unaffected.',
      'serverUrl': 'Server URL',
      'serverUrlPlaceholder': 'https://memos.example.com',
      'accessToken': 'Access token',
      'tokenKeep': 'Leave blank to keep',
      'tokenPlaceholder': 'memos_pat_…',
      'currentToken': 'Current token: ',
      'configHint': 'The token stays in this machine\'s DSH credential store; the Host calls memos for you and the browser only sees a mask. Leave the token blank to keep the saved one.',
      'tokenHint': 'Create a token in memos under Settings → Access Tokens.',
      'legacyNote': 'Currently using the existing dsh-memos plugin credentials; saving here writes this plugin\'s DSH credential record.',
      'saveAndTest': 'Save and test',
      'configTestFailed': 'Connection failed',
      'discardConfirm': 'Discard unsaved changes?',
      'notConfigured': 'memos is not configured yet.',
      'notConfiguredHint': 'Open Settings → Memos to enter the server URL and access token.',
    }

    const STYLES = `
.dmp-root{display:flex;flex-direction:column;height:100%;min-height:0;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.45;box-sizing:border-box}
.dmp-root *{box-sizing:border-box}
.dmp-toolbar{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);flex:0 0 auto}
.dmp-title-row{display:flex;align-items:center;gap:8px;min-height:28px}
.dmp-title{margin:0;font-size:14px;font-weight:600;flex:1 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dmp-search-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
/* The search box is one bordered field with the glyph in normal flow, the same
   arrangement as the host's SearchField: no absolute offset to misalign. */
.dmp-search-field{display:flex;align-items:center;gap:6px;flex:1 1 120px;min-width:0;height:30px;padding:0 8px;border-radius:6px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base)}
.dmp-search-field:focus-within{border-color:var(--dsw-alias-state-business-primary)}
.dmp-search-icon{flex:none;display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;line-height:0;color:var(--dsw-alias-label-tertiary);pointer-events:none}
.dmp-input{flex:1 1 120px;min-width:0;height:30px;padding:0 8px;border-radius:6px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;outline:none}
/* The input keeps its own line box; a 2px top nudge puts the CJK placeholder's
   optical centre level with the glyph, which flex centring alone leaves high. */
.dmp-search-field .dmp-input{flex:1 1 auto;height:28px;width:0;padding:2px 0 0;border:0;border-radius:0;background:transparent}
.dmp-search-field .dmp-input:focus{outline:none;border-color:transparent}
.dmp-input::placeholder{color:var(--dsw-alias-label-tertiary);opacity:1}
/* Focus is a border-colour change only: no thick outer ring on the searching field. */
.dmp-input:focus{border-color:var(--dsw-alias-state-business-primary);outline:none}
.dmp-field .dmp-input{flex:0 0 auto;width:100%}
.dmp-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:30px;padding:0 10px;border-radius:6px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer;white-space:nowrap}
.dmp-btn:hover{background:var(--dsw-alias-bg-layer-2)}
.dmp-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.dmp-btn:disabled{opacity:.55;cursor:default}
.dmp-btn-primary{background:var(--dsw-alias-button-primary-fill,var(--dsw-alias-brand-primary));border-color:var(--dsw-alias-button-primary-fill,var(--dsw-alias-brand-primary));color:var(--dsw-alias-label-primary-foreground,var(--dsw-alias-bg-base))}
.dmp-btn-primary:hover{background:var(--dsw-alias-button-primary-fill,var(--dsw-alias-brand-primary));opacity:.88}
/* The new-note action is the panel's one focal control, so it takes the theme's
   blue instead of the ink-coloured generic primary: brand-primary is near-black
   in light mode and would not read as an action. label-primary-foreground is
   white over blue in light mode and dark ink over blue in dark mode, which
   reads better on the lighter dark-mode blue than white did. */
.dmp-btn-new{background:var(--dsw-alias-state-business-primary);border-color:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-label-primary-foreground)}
.dmp-btn-new:hover{background:color-mix(in srgb, var(--dsw-alias-state-business-primary) 88%, var(--dsw-alias-label-primary));border-color:color-mix(in srgb, var(--dsw-alias-state-business-primary) 88%, var(--dsw-alias-label-primary));opacity:1}
.dmp-btn-icon{gap:5px}
.dmp-btn-back{background:transparent;border-color:transparent;color:var(--dsw-alias-link);padding-left:6px}
.dmp-btn-back:hover{background:var(--dsw-alias-bg-layer-2)}
.dmp-btn-back:disabled{opacity:.55;cursor:default}
.dmp-btn-ghost{background:transparent;border-color:transparent}
.dmp-btn-ghost:hover{background:var(--dsw-alias-bg-layer-2)}
.dmp-btn-danger{background:transparent;border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}
.dmp-btn-danger:hover{background:var(--dsw-alias-bg-layer-2)}
.dmp-notice{display:flex;align-items:flex-start;gap:8px;margin:8px 12px 0;padding:7px 10px;border:1px solid;border-radius:6px;font-size:12px;background:var(--dsw-alias-bg-layer-1);word-break:break-word;flex:0 0 auto}
.dmp-notice-text{flex:1 1 auto;min-width:0}
.dmp-notice-close{flex:0 0 auto;width:20px;height:20px;padding:0;border:0;border-radius:4px;background:transparent;color:inherit;font:inherit;font-size:15px;line-height:1;cursor:pointer;opacity:.7}
.dmp-notice-close:hover{opacity:1;background:var(--dsw-alias-bg-layer-2)}
.dmp-notice-close:focus-visible{outline:2px solid currentColor;outline-offset:1px}
.dmp-notice-success{color:var(--dsw-alias-state-success-primary);border-color:var(--dsw-alias-state-success-primary)}
.dmp-notice-error{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary)}
.dmp-body{flex:1 1 auto;min-height:0;overflow:auto;padding:8px 12px 12px;display:flex;flex-direction:column;gap:8px}
/* Match the host's own file cards (deliverables / changed files): a soft grey
   raised surface about rgb(244,244,244) on a near-white page. Dark mode needs
   the light-ink mix instead, since the host greys there are much darker. */
.dmp-item{position:relative;display:flex;flex-direction:column;gap:6px;width:100%;padding:10px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:color-mix(in srgb, var(--dsw-alias-label-primary) 4.5%, var(--dsw-alias-bg-base));color:inherit;font:inherit;text-align:left;cursor:pointer;box-sizing:border-box}
.dmp-item:hover{background:color-mix(in srgb, var(--dsw-alias-label-primary) 9%, var(--dsw-alias-bg-base));border-color:var(--dsw-alias-border-l3)}
body[data-ds-dark-theme] .dmp-item{background:color-mix(in srgb, var(--dsw-alias-label-primary) 10%, var(--dsw-alias-bg-base));border-color:var(--dsw-alias-border-l3)}
body[data-ds-dark-theme] .dmp-item:hover{background:color-mix(in srgb, var(--dsw-alias-label-primary) 16%, var(--dsw-alias-bg-base));border-color:var(--dsw-alias-border-l4)}
/* Light theme: memo cards are pure white against the warm paper panel.
   The dark rules above carry a body[data-ds-dark-theme] prefix, so they keep
   winning in dark mode despite appearing earlier. */
.dmp-item{background:oklch(100% 0 0)}
.dmp-item:hover{background:oklch(100% 0 0);border-color:var(--dsw-alias-border-l3)}
.dmp-item:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
/* Keep the date clear of the absolutely positioned top-right corner controls. */
.dmp-item-meta{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:11.5px;color:var(--dsw-alias-label-secondary);padding-right:54px}
.dmp-item-date{white-space:nowrap}
.dmp-space-tag{display:inline-flex;align-items:center;gap:3px;padding:0 6px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:18px;white-space:nowrap;max-width:180px;overflow:hidden;text-overflow:ellipsis}
.dmp-space-tag svg{flex:none}
.dmp-badge{display:inline-flex;align-items:center;box-sizing:border-box;height:18px;padding:0 7px;border-radius:999px;corner-shape:round;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);font-size:11px;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.dmp-item-main{display:flex;flex-direction:column;gap:6px;min-width:0}
.dmp-item-body{display:block;min-width:0}
.dmp-location{display:flex;align-items:center;gap:5px;margin-top:8px;color:var(--dsw-alias-label-secondary);font-size:12px;text-decoration:none;opacity:.75}
a.dmp-location:hover{color:var(--dsw-alias-link);opacity:1;text-decoration:underline}
.dmp-location-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dmp-refs{display:flex;flex-direction:column;gap:4px;margin-top:8px}
.dmp-ref{display:flex;align-items:center;gap:6px;width:100%;padding:5px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;text-align:left;cursor:pointer}
.dmp-ref:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.dmp-ref:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.dmp-ref-title{min-width:0;flex:1 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dmp-ref-label{flex:none;font-size:11px;color:var(--dsw-alias-label-tertiary)}
.dmp-clamp{display:flex;flex-direction:column;gap:2px;min-width:0}
.dmp-clamp-body{overflow:hidden;min-width:0}
.dmp-item-expanded .dmp-clamp-body{overflow:visible}
.dmp-clamp-toggle{align-self:center;height:24px;padding:0 10px;margin-top:4px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:transparent;color:var(--dsw-alias-link);font:inherit;font-size:12px;cursor:pointer}
.dmp-clamp-toggle:hover{background:var(--dsw-alias-bg-layer-2)}
.dmp-clamp-toggle:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.dmp-item .dmp-md{font-size:13px}
.dmp-item .dmp-md-heading{font-size:13.5px;margin:8px 0 4px}
.dmp-item .dmp-md-h1,.dmp-item .dmp-md-h2{font-size:14px}
.dmp-item .dmp-md-pre pre{max-height:none}
.dmp-item .dmp-md-img{max-height:240px;object-fit:contain}
.dmp-tags{display:flex;flex-wrap:wrap;align-items:flex-start;gap:6px}
/* Capsule tags matching the memos web app: blue ink on a blue tint inside a
   blue hairline, with fully round left and right caps.
   The brand-primary token is near-black in light mode and near-white in dark
   mode (it is the product ink, not an accent), so the accent uses the theme's
   link blue, which stays blue in both modes.
   Two things are needed for round caps. The radius is far larger than the box
   so the browser clamps it to half the shorter side at any rendered height,
   and corner-shape round undoes the theme's global superellipse curvature,
   which otherwise squares a capsule's ends off. The theme's own stylesheet
   states this pairing rule for every uncapped radius. */
.dmp-tag{display:inline-flex;align-items:center;flex:0 0 auto;box-sizing:border-box;height:20px;padding:0 9px;border:1px solid var(--dsw-alias-link);border-radius:999px;corner-shape:round;background:color-mix(in srgb, var(--dsw-alias-link) 10%, transparent);color:var(--dsw-alias-link);font-size:11px;line-height:18px;white-space:nowrap}
.dmp-center{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:32px 16px;color:var(--dsw-alias-label-secondary);text-align:center;font-size:12.5px}
.dmp-error-text{color:var(--dsw-alias-state-error-primary);word-break:break-word}
.dmp-footer{display:flex;justify-content:center;padding:10px 0 4px;flex:0 0 auto}
.dmp-field{display:flex;flex-direction:column;gap:4px;font-size:12.5px;color:var(--dsw-alias-label-primary)}
.dmp-field-inline{flex-direction:row;align-items:center;gap:8px}
.dmp-label{font-size:12px;color:var(--dsw-alias-label-secondary)}
.dmp-textarea{width:100%;min-height:200px;resize:vertical;padding:8px;border-radius:6px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;line-height:1.5;outline:none}
/* Focus matches the search field: border colour only, no outer ring. */
.dmp-textarea:focus{border-color:var(--dsw-alias-state-business-primary);outline:none}
.dmp-editor{flex:1 1 auto;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:10px;padding:12px}
.dmp-preview-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:11.5px;color:var(--dsw-alias-label-secondary)}
.dmp-preview-body{display:flex;flex-direction:column;gap:6px;padding-top:2px}
.dmp-row{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.dmp-select{height:30px;padding:0 8px;border-radius:6px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;outline:none}
.dmp-select:focus{border-color:var(--dsw-alias-brand-primary);outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.dmp-check{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer}
.dmp-check input{accent-color:var(--dsw-alias-brand-primary)}
.dmp-editor-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding-top:2px}
.dmp-hint{font-size:11.5px;color:var(--dsw-alias-label-secondary);line-height:1.5;word-break:break-word;padding:6px 2px 0}
.dmp-vis{display:inline-flex;align-items:center;justify-content:center;line-height:0}
.dmp-corner{position:absolute;top:8px;right:10px;display:inline-flex;align-items:center;gap:6px;line-height:0;cursor:default}
.dmp-pin-btn{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.dmp-pin-btn-active{color:var(--dsw-alias-state-business-primary)}
.dmp-pin-btn-active:hover{color:var(--dsw-alias-state-business-primary)}
.dmp-pin-btn:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.dmp-pin-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.dmp-pin-btn:disabled{opacity:.55;cursor:default}
.dmp-vis-select-wrap{position:relative;display:inline-flex;align-items:center}
.dmp-vis-select-icon{position:absolute;left:8px;display:inline-flex;pointer-events:none}
.dmp-vis-select{padding-left:30px}
/* Custom visibility dropdown: native <option> cannot render icons. */
.dmp-vis-menu{position:relative;display:inline-flex}
.dmp-vis-trigger{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 8px;border-radius:6px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer}
.dmp-vis-trigger:hover{background:var(--dsw-alias-bg-layer-1)}
.dmp-vis-trigger:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.dmp-vis-pop{position:absolute;top:calc(100% + 4px);left:0;z-index:20;min-width:120px;padding:4px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);box-shadow:0 8px 24px rgba(0,0,0,.18)}
.dmp-vis-opt{display:flex;align-items:center;gap:8px;width:100%;padding:6px 8px;border:0;border-radius:5px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;text-align:left;cursor:pointer}
.dmp-vis-opt:hover,.dmp-vis-opt[data-active='true']{background:var(--dsw-alias-bg-layer-2)}
.dmp-vis-opt[data-selected='true']{color:var(--dsw-alias-state-business-primary)}
.dmp-tab-title{display:inline-flex;align-items:center;gap:6px;min-width:0}
.dmp-tab-title-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dmp-md{font-size:13px;line-height:1.6;color:var(--dsw-alias-label-primary);word-break:break-word}
.dmp-md-clamp{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}
.dmp-md-clamp .dmp-md-heading{font-size:13px;margin:0;font-weight:600}
.dmp-md-clamp .dmp-md-pre pre{max-height:64px}
.dmp-md>:first-child{margin-top:0}
.dmp-md>:last-child{margin-bottom:0}
.dmp-md-p{margin:0 0 8px}
.dmp-md-heading{margin:14px 0 6px;font-weight:600;line-height:1.35}
.dmp-md-h1{font-size:18px}
.dmp-md-h2{font-size:16px}
.dmp-md-h3{font-size:14.5px}
.dmp-md-h4,.dmp-md-h5,.dmp-md-h6{font-size:13.5px}
.dmp-md-list{margin:0 0 8px;padding-left:20px}
.dmp-md-list li{margin:2px 0}
.dmp-md-quote{margin:0 0 8px;padding:2px 0 2px 10px;border-left:3px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary)}
.dmp-md-hr{border:none;border-top:1px solid var(--dsw-alias-border-l1);margin:12px 0}
.dmp-md-pre{position:relative;margin:0 0 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);overflow:hidden}
.dmp-md-copy{position:absolute;top:6px;right:6px;z-index:2;display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);cursor:pointer;opacity:0;transition:opacity .12s}
.dmp-md-pre:hover .dmp-md-copy,.dmp-md-copy:focus-visible,.dmp-md-copy[data-copied='true']{opacity:1}
.dmp-md-copy:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2)}
.dmp-md-copy[data-copied='true']{color:var(--dsw-alias-state-success-primary)}
.dmp-md-copy:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
/* Light theme: code blocks use a soft off-white greenish tint (#fafbf8).
   Dark mode keeps the host's layer colour via a scoped override below. */
.dmp-md-pre{background:oklch(98.65% 0.0041 121.56)}
body[data-ds-dark-theme] .dmp-md-pre{background:var(--dsw-alias-bg-layer-1)}
.dmp-md-lang{padding:4px 10px;font-size:11px;color:var(--dsw-alias-label-secondary);border-bottom:1px solid var(--dsw-alias-border-l1);font-family:var(--ds-font-family-code,monospace)}
.dmp-md-pre pre{margin:0;padding:10px;overflow:auto;background:transparent}
.dmp-md-pre code{font-family:var(--ds-font-family-code,monospace);font-size:calc(12px + var(--dsh-code-font-delta,0px));line-height:1.55;white-space:pre}
.dmp-md code{font-family:var(--ds-font-family-code,monospace);font-size:calc(12px + var(--dsh-code-font-delta,0px));padding:1px 4px;border-radius:4px;background:var(--dsw-alias-bg-layer-2)}
.dmp-md pre code{padding:0;background:transparent}
.dmp-md a{color:var(--dsw-alias-link);text-decoration:none}
.dmp-md a:hover{text-decoration:underline}
.dmp-md strong{font-weight:600}
.dmp-md-empty{color:var(--dsw-alias-label-secondary)}
.dmp-md-img-wrap{display:block;margin:8px 0}
.dmp-md-img{display:block;max-width:100%;height:auto;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1)}
.dmp-md-img-fallback{display:flex;flex-direction:column;gap:4px;margin:8px 0;padding:8px 10px;border:1px dashed var(--dsw-alias-border-l2);border-radius:8px;font-size:12px;color:var(--dsw-alias-label-secondary);word-break:break-all}
.dmp-md-img-fallback a{color:var(--dsw-alias-link)}
.dmp-md-imgs{display:flex;flex-direction:column;gap:8px;margin-top:12px}
.dmp-md-imgs .dmp-md-img-wrap{margin:0}
.dmp-md-file{display:flex;align-items:center;gap:8px;width:100%;margin:8px 0;padding:8px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;text-align:left;cursor:pointer}
.dmp-md-file:hover{border-color:var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-2)}
.dmp-md-file-icon{flex:none;display:inline-flex;color:var(--dsw-alias-label-secondary)}
.dmp-md-file-name{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dmp-md-file-size{flex:none;font-size:11px;color:var(--dsw-alias-label-secondary)}
.dmp-page{padding-top:28px;background:var(--dsw-alias-bg-base)}
html[data-platform='darwin'] .dmp-page{padding-top:calc(28px + var(--dsh-frame-top-clearance,0px))}
.dmp-page .dmp-toolbar{width:100%;max-width:960px;margin:0 auto;padding:0 clamp(24px,4vw,48px) 14px;gap:12px}
.dmp-page .dmp-title{font-size:20px;line-height:28px;font-weight:500}
.dmp-page .dmp-body{width:100%;max-width:960px;margin:0 auto;padding:12px clamp(24px,4vw,48px) 48px}
.dmp-page .dmp-footer{width:100%;max-width:960px;margin:0 auto;padding:14px 0 6px}
.dmp-page .dmp-notice{width:calc(100% - 48px);max-width:912px;margin:8px auto 0}
/* Light theme: the whole Memos panel sits on a warm paper background.
   Dark theme keeps the host-provided base background. */
.dmp-root,.dmp-page{background:oklch(98.18% .0054 95.0986)}
body[data-ds-dark-theme] .dmp-root,
body[data-ds-dark-theme] .dmp-page{background:var(--dsw-alias-bg-base)}
.dmp-settings{display:flex;flex-direction:column;max-width:640px;padding:8px 4px 24px;color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.5}
.dmp-set-group{margin-bottom:22px}
.dmp-set-group-title{font-size:11px;font-weight:600;color:var(--dsw-alias-label-tertiary);padding:0 2px 6px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.dmp-set-group-desc{font-size:11.5px;color:var(--dsw-alias-label-secondary);line-height:1.55;padding:8px 2px 0}
.dmp-set-row{display:flex;align-items:flex-start;gap:16px;padding:12px 2px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.dmp-set-row-main{flex:1 1 auto;min-width:0}
.dmp-set-row-title{font-size:13px;font-weight:600;margin:0 0 2px}
.dmp-set-row-desc{font-size:11.5px;color:var(--dsw-alias-label-secondary);line-height:1.55}
.dmp-set-row-control{flex:none;display:flex;align-items:center;min-height:24px}
.dmp-set-stack{display:flex;flex-direction:column;gap:8px;padding:12px 2px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.dmp-set-stack .dmp-input{width:100%}
/* iOS-style switch matching the host's own settings toggles. */
.dmp-switch{position:relative;display:inline-flex;width:40px;height:22px;flex:none;padding:0;border:0;border-radius:999px;background:var(--dsw-alias-border-l3);cursor:pointer;transition:background .15s}
.dmp-switch[data-on='true']{background:var(--dsw-alias-state-business-primary)}
.dmp-switch::after{content:'';position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.2);transition:transform .15s}
.dmp-switch[data-on='true']::after{transform:translateX(18px)}
.dmp-switch:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dmp-settings-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:12px 2px 0}
.dmp-settings-feedback{font-size:12px;line-height:1.5;word-break:break-word;padding:8px 2px 0}
.dmp-settings-feedback[data-tone='error']{color:var(--dsw-alias-state-error-primary)}
.dmp-settings-feedback[data-tone='success']{color:var(--dsw-alias-state-success-primary)}
`

    function errorText(error) {
      if (error && typeof error.message === 'string') return error.message
      return String(error)
    }

    async function request(path, options) {
      const init = { method: options?.method || 'GET' }
      if (options?.body !== undefined) {
        init.headers = { 'Content-Type': 'application/json' }
        init.body = JSON.stringify(options.body)
      }
      let response
      try {
        response = await fetch(API_BASE + path, init)
      } catch (error) {
        throw new Error('Request failed: ' + errorText(error))
      }
      const text = await response.text()
      let data = null
      try {
        data = text ? JSON.parse(text) : null
      } catch {
        data = null
      }
      if (!response.ok) {
        const message = (data && (data.error || data.message)) || ('HTTP ' + response.status)
        const error = new Error(message)
        error.status = response.status
        throw error
      }
      return data
    }

    const api = {
      getConfig: () => request('/config'),
      setConfig: (body) => request('/config', { method: 'POST', body }),
      test: () => request('/test', { method: 'POST' }),
      list: (params) => {
        const query = new URLSearchParams()
        if (params.query) query.set('query', params.query)
        if (params.limit) query.set('limit', String(params.limit))
        if (params.pageToken) query.set('pageToken', params.pageToken)
        const suffix = query.toString()
        return request('/memos' + (suffix ? '?' + suffix : ''))
      },
      get: (id) => request('/memos/' + encodeURIComponent(id)),
      spaces: () => request('/spaces'),
      create: (body) => request('/memos', { method: 'POST', body }),
      update: (id, body) => request('/memos/' + encodeURIComponent(id), { method: 'PATCH', body }),
      remove: (id) => request('/memos/' + encodeURIComponent(id), { method: 'DELETE' }),
    }

    function formatDate(value) {
      if (!value) return ''
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return String(value)
      const pad = (n) => String(n).padStart(2, '0')
      return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) +
        ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
    }

    function matchesQuery(memo, query) {
      if (!query) return true
      if (query.startsWith('#') && query.slice(1).trim()) {
        const tag = query.slice(1).trim().replace(/^#+/, '')
        return Array.isArray(memo?.tags) && memo.tags.some((value) => String(value) === tag)
      }
      return typeof memo?.content === 'string' && memo.content.includes(query)
    }

    /**
     * Order rows the way the list request does: pinned first, then newest.
     * The local re-order keeps a freshly unpinned row from lingering above
     * pinned notes until the next server refresh arrives.
     * @param items - memo rows.
     * @returns a new array in display order.
     */
    function sortMemos(items) {
      return [...items].sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1
        const left = String(a.createTime || '')
        const right = String(b.createTime || '')
        if (left === right) return 0
        return left < right ? 1 : -1
      })
    }

    function visibilityMeta(value) {
      const key = String(value || 'PRIVATE').toLowerCase()
      return VIS_META[key] || VIS_META.private
    }

    const INLINE_PATTERN = /!\[([^\]]*)\]\(([^)\s]+)\)|`([^`\n]+)`|\*\*([^*\n]+)\*\*|__([^_\n]+)__|\*([^*\n]+)\*|_([^_\n]+)_|~~([^~\n]+)~~|\[([^\]\n]+)\]\((https?:\/\/[^)\s]+|mailto:[^)\s]+)\)|(https?:\/\/[^\s<>()[\]`]+)/g

    /** Inline markdown (images, code, bold, italic, strike, links) as React nodes. */
    function renderInline(text, keyBase) {
      const nodes = []
      const source = String(text || '')
      let last = 0
      let index = 0
      INLINE_PATTERN.lastIndex = 0
      let match = INLINE_PATTERN.exec(source)
      while (match !== null) {
        if (match.index > last) nodes.push(source.slice(last, match.index))
        const key = keyBase + '-i' + index
        index += 1
        if (match[1] !== undefined && match[2] !== undefined) {
          nodes.push(h(MarkdownImage, { key, src: match[2], alt: match[1] }))
        } else if (match[3] !== undefined) nodes.push(h('code', { key }, match[3]))
        else if (match[4] !== undefined) nodes.push(h('strong', { key }, match[4]))
        else if (match[5] !== undefined) nodes.push(h('strong', { key }, match[5]))
        else if (match[6] !== undefined) nodes.push(h('em', { key }, match[6]))
        else if (match[7] !== undefined) nodes.push(h('em', { key }, match[7]))
        else if (match[8] !== undefined) nodes.push(h('del', { key }, match[8]))
        else if (match[9] !== undefined && match[10] !== undefined) {
          nodes.push(h('a', { key, href: match[10], target: '_blank', rel: 'noreferrer noopener' }, match[9]))
        } else if (match[11] !== undefined) {
          nodes.push(h('a', { key, href: match[11], target: '_blank', rel: 'noreferrer noopener' }, match[11]))
        }
        last = match.index + match[0].length
        match = INLINE_PATTERN.exec(source)
      }
      if (last < source.length) nodes.push(source.slice(last))
      // memos writes plain-text lines with single newlines (never a blank
      // line), and its own editor renders them as line breaks. Standard
      // Markdown would join them with a space, so honour the authored breaks.
      return breakOnNewlines(nodes)
    }

    /**
     * Split text runs at authored newlines into real line breaks.
     * Splitting only plain strings keeps inline elements untouched.
     * @param nodes - inline nodes from the Markdown pass.
     * @returns nodes with `\n` replaced by break elements between text runs.
     */
    function breakOnNewlines(nodes) {
      const out = []
      let index = 0
      for (const node of nodes) {
        if (typeof node !== 'string' || node.indexOf('\n') === -1) {
          out.push(node)
          continue
        }
        const parts = node.split('\n')
        parts.forEach((part, partIndex) => {
          if (partIndex > 0) {
            index += 1
            out.push(h('br', { key: 'br' + index }))
          }
          if (part !== '') out.push(part)
        })
      }
      return out
    }

    const LIST_ITEM_PATTERN = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/
    const FENCE_PATTERN = /^(```|~~~)\s*([\w+#.-]*)\s*$/
    const IMAGE_PATTERN = /^!\[([^\]]*)\]\(([^)\s]+)\)\s*$/
    const INLINE_IMAGE_PATTERN = /!\[([^\]]*)\]\(([^)\s]+)\)/

    /** Split a memo body into block-level markdown pieces. */
    function parseMarkdownBlocks(source) {
      const lines = String(source || '').replace(/\r\n?/g, '\n').split('\n')
      const blocks = []
      let index = 0
      while (index < lines.length) {
        const line = lines[index]
        const fence = FENCE_PATTERN.exec(line)
        if (fence !== null) {
          const marker = fence[1]
          const close = new RegExp('^' + marker + '\\s*$')
          index += 1
          const code = []
          while (index < lines.length && close.test(lines[index]) === false) {
            code.push(lines[index])
            index += 1
          }
          if (index < lines.length) index += 1
          blocks.push({ type: 'code', lang: fence[2] || '', text: code.join('\n') })
          continue
        }
        if (line.trim() === '') {
          index += 1
          continue
        }
        // A line that is only an image becomes an image block of its own.
        const standaloneImage = IMAGE_PATTERN.exec(line.trim())
        if (standaloneImage !== null) {
          blocks.push({ type: 'image', alt: standaloneImage[1], src: standaloneImage[2] })
          index += 1
          continue
        }
        const heading = /^(#{1,6})\s+(.*)$/.exec(line)
        if (heading !== null) {
          blocks.push({ type: 'heading', level: heading[1].length, text: heading[2] })
          index += 1
          continue
        }
        if (/^\s*(?:-\s*){3,}$/.test(line) || /^\s*(?:\*\s*){3,}$/.test(line) || /^\s*(?:_\s*){3,}$/.test(line)) {
          blocks.push({ type: 'hr' })
          index += 1
          continue
        }
        if (/^\s*>/.test(line)) {
          const quoted = []
          while (index < lines.length && /^\s*>/.test(lines[index])) {
            quoted.push(lines[index].replace(/^\s*>\s?/, ''))
            index += 1
          }
          blocks.push({ type: 'quote', items: parseMarkdownBlocks(quoted.join('\n')) })
          continue
        }
        if (LIST_ITEM_PATTERN.test(line)) {
          const ordered = /^\s*\d+[.)]\s+/.test(line)
          const items = []
          while (index < lines.length) {
            const item = LIST_ITEM_PATTERN.exec(lines[index])
            if (item === null) break
            let text = item[3]
            index += 1
            while (
              index < lines.length &&
              lines[index].trim() !== '' &&
              /^\s{2,}/.test(lines[index]) &&
              LIST_ITEM_PATTERN.test(lines[index]) === false
            ) {
              text += '\n' + lines[index].trim()
              index += 1
            }
            items.push(text)
          }
          blocks.push({ type: 'list', ordered, items })
          continue
        }
        const paragraph = []
        while (index < lines.length) {
          const current = lines[index]
          if (current.trim() === '') break
          if (FENCE_PATTERN.test(current)) break
          if (/^(#{1,6})\s+/.test(current)) break
          if (/^\s*>/.test(current)) break
          if (LIST_ITEM_PATTERN.test(current)) break
          paragraph.push(current)
          index += 1
        }
        if (paragraph.length === 0) {
          paragraph.push(line)
          index += 1
        }
        blocks.push({ type: 'paragraph', text: paragraph.join('\n') })
      }
      return blocks
    }

    /** Render one block list to React nodes. */
    /** A code block with an icon-only copy button in its top-right corner. */
    function CodeBlock(props) {
      const [copied, setCopied] = useState(false)
      const timerRef = useRef(null)
      useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current) }, [])

      async function copy() {
        const text = String(props.text || '')
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text)
          } else {
            const ta = document.createElement('textarea')
            ta.value = text
            ta.style.position = 'fixed'
            ta.style.opacity = '0'
            document.body.appendChild(ta)
            ta.select()
            document.execCommand('copy')
            ta.remove()
          }
          setCopied(true)
          if (timerRef.current) clearTimeout(timerRef.current)
          timerRef.current = setTimeout(() => setCopied(false), 1600)
        } catch { /* clipboard denied: leave the button unchanged */ }
      }

      return h('div', { className: 'dmp-md-pre' },
        h('button', {
          type: 'button',
          className: 'dmp-md-copy',
          title: copied ? props.copiedLabel : props.copyLabel,
          'aria-label': props.copyLabel,
          'data-copied': copied ? 'true' : 'false',
          onClick: copy,
        }, copied ? h(CheckIcon, { size: 14 }) : h(CopyIcon, { size: 14 })),
        props.lang ? h('div', { className: 'dmp-md-lang' }, props.lang) : null,
        h('pre', null, h('code', null, props.text))
      )
    }

    function renderBlocks(blocks, keyBase, labels) {
      return blocks.map((block, index) => {
        const key = keyBase + '-b' + index
        if (block.type === 'image') {
          return h(MarkdownImage, { key, src: block.src, alt: block.alt })
        }
        if (block.type === 'code') {
          return h(CodeBlock, {
            key,
            text: block.text,
            lang: block.lang,
            copyLabel: labels?.copyLabel || 'Copy',
            copiedLabel: labels?.copiedLabel || 'Copied',
          })
        }
        if (block.type === 'heading') {
          const level = Math.min(6, Math.max(1, block.level))
          return h('h' + level, { key, className: 'dmp-md-heading dmp-md-h' + level },
            ...renderInline(block.text, key))
        }
        if (block.type === 'hr') return h('hr', { key, className: 'dmp-md-hr' })
        if (block.type === 'quote') {
          return h('blockquote', { key, className: 'dmp-md-quote' }, ...renderBlocks(block.items, key, labels))
        }
        if (block.type === 'list') {
          const tag = block.ordered ? 'ol' : 'ul'
          return h(tag, { key, className: 'dmp-md-list' },
            block.items.map((item, itemIndex) => h('li', { key: key + '-l' + itemIndex },
              ...renderInline(item, key + '-l' + itemIndex))))
        }
        return h('p', { key, className: 'dmp-md-p' }, ...renderInline(block.text, key))
      })
    }

    /**
     * Turn an authored image destination into a URL the page can load.
     * memos writes its own uploads as `/file/attachments/<id>[/<name>]`; those
     * need the PAT, so they are routed through this plugin's Host proxy.
     * @param value - the Markdown destination.
     * @returns a page-loadable URL, or undefined for a form never rendered.
     */
    function resolveImageSource(value) {
      const raw = String(value || '').trim()
      if (!raw) return undefined
      if (/^https?:\/\//i.test(raw)) return raw
      if (/^data:image\//i.test(raw)) return raw
      // Already a Host proxy URL (built by AttachmentStrip); keep its query.
      if (/^\/?api\/dsh-memos-tab\/attachment\//i.test(raw)) return raw
      const attachment = /^\/?file\/(attachments\/[\w-]+)(?:\/[^/?#]*)?/.exec(raw)
      if (attachment !== null) {
        return '/api/dsh-memos-tab/attachment/' + encodeURIComponent(attachment[1])
      }
      return undefined
    }

    /**
     * One inline image, with the host's own loading and failure presentation.
     * A broken source falls back to its alt text and a plain link, never an
     * error box inside the note.
     */
    function MarkdownImage(props) {
      const [broken, setBroken] = useState(false)
      const alt = props.alt || ''
      const src = resolveImageSource(props.src)
      if (!src) {
        return h('span', { className: 'dmp-md-img-fallback' }, alt || props.src || '图片')
      }
      if (broken) {
        return h('div', { className: 'dmp-md-img-fallback' },
          h('span', null, alt || '图片'),
          h('a', { href: src, target: '_blank', rel: 'noreferrer noopener' }, props.src))
      }
      return h('span', { className: 'dmp-md-img-wrap' },
        h('img', {
          className: 'dmp-md-img',
          src,
          alt,
          loading: 'lazy',
          decoding: 'async',
          onError: () => setBroken(true),
        })
      )
    }

    /**
     * Attachments on the memo rather than in its text: images render inline,
     * other files become a download card.
     * The browser loads them through this plugin's Host route, so the token
     * never reaches the page. Renders nothing when the memo has none.
     */
    function AttachmentStrip(props) {
      const items = Array.isArray(props.attachments) ? props.attachments : []
      if (items.length === 0) return null
      // An image inserted into the note body is also stored as a memo
      // attachment. Skip those here so it is not shown twice; the body already
      // renders it. Collect the ids the body references.
      const inline = new Set()
      const text = String(props.text || '')
      const pattern = /\/file\/(attachments\/[\w-]+)/g
      let match
      while ((match = pattern.exec(text)) !== null) inline.add(match[1])
      const visible = items.filter((item) => {
        const name = String(item?.name || '')
        return !inline.has(name)
      })
      if (visible.length === 0) return null
      return h('div', { className: 'dmp-md-imgs' },
        visible.map((item, index) => {
          const name = String(item?.name || '')
          if (!name) return null
          const filename = String(item?.filename || '')
          const type = String(item?.type || '')
          const key = (props.keyBase || 'att') + '-' + name
          const src = '/api/dsh-memos-tab/attachment/' + encodeURIComponent(name)
            + (filename ? '?filename=' + encodeURIComponent(filename) : '')
          if (type.startsWith('image/')) {
            return h(MarkdownImage, { key, src, alt: filename || '图片' })
          }
          const size = formatSize(item?.size)
          return h('button', {
            key,
            type: 'button',
            className: 'dmp-md-file',
            title: filename || name,
            onClick: (event) => {
              event.preventDefault()
              event.stopPropagation()
              void downloadAttachment(src, filename || name)
            },
          },
            h('span', { className: 'dmp-md-file-icon' }, h(FileIcon, { size: 14 })),
            h('span', { className: 'dmp-md-file-name' }, filename || name),
            size ? h('span', { className: 'dmp-md-file-size' }, size) : null
          )
        })
      )
    }

    /** One memo body rendered as markdown. */
    function MarkdownBody(props) {
      const text = String(props.text || '')
      if (text.trim() === '') {
        return h('div', { className: 'dmp-md dmp-md-empty' + (props.clamp ? ' dmp-md-clamp' : '') },
          props.placeholder || '')
      }
      return h('div', { className: 'dmp-md' + (props.clamp ? ' dmp-md-clamp' : '') },
        ...renderBlocks(parseMarkdownBlocks(text), props.keyBase || 'md', {
          copyLabel: props.copyLabel,
          copiedLabel: props.copiedLabel,
        }))
    }

    /** How tall a collapsed memo block may grow before it clips. */
    const CLAMP_HEIGHT = 180

    /**
     * A memo body that renders in its authored Markdown layout and clips past
     * a fixed height, with a toggle to reveal the rest.
     *
     * Kept outside list rows so the whole card stays clickable: the toggle
     * handles its own click and stops propagation.
     * @param props.text - memo body in Markdown.
     * @param props.keyBase - React key prefix for the rendered blocks.
     * @param props.attachmentCount - image attachments shown after the text.
     * @param props.onToggleOpen - called when this block starts expanding, so
     *   the list can close any other expanded row.
     * @param props.expanded - whether this block is currently expanded.
     * @param props.expandLabel - label while collapsed.
     * @param props.collapseLabel - label while expanded.
     */
    function ClampedMarkdown(props) {
      const bodyRef = useRef(null)
      const [overflowing, setOverflowing] = useState(false)

      // Measure after every content change: the toggle only appears when the
      // rendered body actually exceeds the collapsed height.
      useEffect(() => {
        const node = bodyRef.current
        if (node === null) return
        const measure = () => {
          setOverflowing(node.scrollHeight > CLAMP_HEIGHT + 4)
        }
        measure()
        if (typeof ResizeObserver === 'undefined') return
        const observer = new ResizeObserver(measure)
        observer.observe(node)
        return () => observer.disconnect()
      }, [props.text, props.attachmentCount])

      const showToggle = overflowing || props.expanded
      // The body clips to a fixed height; the toggle is a sibling control the
      // caller renders, so neither nests inside the row's open action.
      return h('div', { className: 'dmp-clamp' },
        h('div', {
          ref: bodyRef,
          className: 'dmp-clamp-body',
          style: props.expanded ? undefined : { maxHeight: CLAMP_HEIGHT + 'px' },
        }, props.children),
        showToggle
          ? h('button', {
              type: 'button',
              className: 'dmp-clamp-toggle',
              'aria-expanded': props.expanded === true,
              onClick: (event) => {
                event.stopPropagation()
                props.onToggleOpen?.(!props.expanded)
              },
            }, props.expanded ? props.collapseLabel : props.expandLabel)
          : null
      )
    }

    function VisibilityIcon(props) {
      const kind = props && props.kind ? props.kind : 'private'
      const size = props && typeof props.size === 'number' ? props.size : 14
      const common = {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        style: { display: 'inline-block', flex: '0 0 auto' },
      }
      if (kind === 'protected') {
        return h('svg', common,
          // lucide "users" (ISC), used verbatim for the protected glyph.
          h('path', { d: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' }),
          h('path', { d: 'M16 3.128a4 4 0 0 1 0 7.744' }),
          h('path', { d: 'M22 21v-2a4 4 0 0 0-3-3.87' }),
          h('circle', { cx: '9', cy: '7', r: '4' })
        )
      }
      if (kind === 'public') {
        return h('svg', common,
          // lucide "earth" (ISC), used verbatim for the public visibility glyph.
          h('path', { d: 'M21.54 15H17a2 2 0 0 0-2 2v4.54' }),
          h('path', { d: 'M7 3.34V5a3 3 0 0 0 3 3a2 2 0 0 1 2 2c0 1.1.9 2 2 2a2 2 0 0 0 2-2c0-1.1.9-2 2-2h3.17' }),
          h('path', { d: 'M11 21.95V18a2 2 0 0 0-2-2a2 2 0 0 1-2-2v-1a2 2 0 0 0-2-2H2.05' }),
          h('circle', { cx: '12', cy: '12', r: '10' })
        )
      }
      if (kind === 'space') {
        return h('svg', common,
          h('rect', { x: '4', y: '4.5', width: '16', height: '15', rx: '2.5' }),
          h('circle', { cx: '12', cy: '10', r: '2.2' }),
          h('path', { d: 'M8.5 16c0-1.8 1.5-3 3.5-3s3.5 1.2 3.5 3' })
        )
      }
      return h('svg', common,
        h('rect', { x: '5', y: '10', width: '14', height: '10', rx: '2' }),
        h('path', { d: 'M8 10V7a4 4 0 0 1 8 0v3' })
      )
    }

    function VisibilityBadge(props) {
      const meta = visibilityMeta(props.visibility)
      const label = props.t('visibility.' + meta.key)
      return h('span', {
        className: 'dmp-vis',
        style: { color: meta.color },
        title: label,
        'aria-label': label,
        role: 'img',
      },
        h(VisibilityIcon, { kind: meta.key, size: 14 })
      )
    }

    function MemosIcon(props) {
      const size = props && typeof props.size === 'number' ? props.size : 16
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 512 512',
        fill: 'currentColor',
        className: props && props.className ? props.className : undefined,
        'aria-hidden': true,
        style: { display: 'inline-block', flex: '0 0 auto' },
      },
        h('g', { transform: 'translate(3.189 13.356) scale(1.522148 1.409396)' },
          h('path', {
            fill: 'currentColor',
            fillRule: 'evenodd',
            d: 'M126 35 C142 26 162 27 178 35 C195 44 204 63 204 84 C205 102 197 116 197 130 C199 141 212 150 223 165 C242 187 250 221 248 247 Q247 261 240 264 C233 251 232 238 230 225 C227 196 217 173 202 154 C189 141 184 133 189 116 C194 103 196 89 193 78 C184 89 174 100 160 103 Q156 104 152 100 C145 122 133 145 130 167 C144 185 161 195 177 220 C198 248 207 278 201 300 Q198 310 191 311 C187 286 183 266 173 242 C163 219 145 202 129 188 L128 225 Q128 233 120 237 Q115 240 113 245 C114 261 120 279 125 294 Q126 303 119 297 C111 285 108 273 104 261 C96 278 97 299 104 318 Q106 326 99 323 C82 304 79 278 89 255 C97 243 107 231 119 225 C113 207 114 185 118 166 C125 142 136 119 145 95 Q147 87 139 82 L111 67 C104 78 94 85 88 89 Q84 91 87 85 C93 72 102 57 113 49 Q115 43 120 43 Q124 44 118 51 L115 56 L141 69 C145 58 146 46 151 40 Q156 37 156 45 C156 59 151 76 152 87 Q154 95 164 92 C178 87 188 76 188 69 C184 51 172 40 155 37 Q140 34 126 39 Q119 41 126 35 Z M161 139 C158 149 151 159 149 166 Q147 172 153 169 C160 166 168 160 168 155 Q168 148 164 141 Q162 136 161 139 Z M196 164 C190 179 187 194 183 205 Q182 210 186 216 C198 236 204 257 207 280 Q208 287 213 284 C225 258 216 232 205 212 Q201 206 201 198 C203 184 204 173 202 165 Q200 159 196 164 Z',
          })
        )
      )
    }

    /** A left-pointing arrow for the back control. */
    function BackIcon(props) {
      const size = props && typeof props.size === 'number' ? props.size : 14
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 16 16',
        fill: 'none',
        className: props && props.className ? props.className : undefined,
        'aria-hidden': true,
        style: { display: 'inline-block', flex: '0 0 auto' },
      },
        h('path', {
          d: 'M10 3.5 5.5 8 10 12.5',
          stroke: 'currentColor',
          strokeWidth: '1.6',
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        })
      )
    }

    /** lucide "plus" (ISC), for the primary new-note action. */
    function PlusIcon(props) {
      const size = props && typeof props.size === 'number' ? props.size : 14
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 16 16',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.6,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        style: { display: 'inline-block', flex: '0 0 auto' },
      },
        h('path', { d: 'M8 3v10M3 8h10' })
      )
    }

    /** A circular refresh arrow, drawn to match the icon set's stroke weight. */
    function RefreshIcon(props) {
      const size = props && typeof props.size === 'number' ? props.size : 14
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 16 16',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.6,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        style: { display: 'inline-block', flex: '0 0 auto' },
      },
        h('path', { d: 'M13.2 8a5.2 5.2 0 1 1-1.6-3.75' }),
        h('path', { d: 'M13.4 2.4v2.7h-2.7' })
      )
    }

    /** lucide "search" (ISC): balanced circle plus a 45-degree handle. */
    function SearchIcon(props) {
      const size = props && typeof props.size === 'number' ? props.size : 14
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        style: { display: 'inline-block', flex: '0 0 auto' },
      },
        h('circle', { cx: 11, cy: 11, r: 8 }),
        h('path', { d: 'm21 21-4.34-4.34' })
      )
    }

    /** lucide "bookmark" (ISC), the pinned marker. */
    function PinIcon(props) {
      const size = props && typeof props.size === 'number' ? props.size : 12
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        style: { display: 'inline-block', flex: '0 0 auto' },
      },
        h('path', { d: 'M17 3a2 2 0 0 1 2 2v15a1 1 0 0 1-1.496.868l-4.512-2.578a2 2 0 0 0-1.984 0l-4.512 2.578A1 1 0 0 1 5 20V5a2 2 0 0 1 2-2z' })
      )
    }

    /** lucide "pencil" (ISC), the edit affordance on a memo card. */
    function EditIcon(props) {
      const size = props && typeof props.size === 'number' ? props.size : 14
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        style: { display: 'inline-block', flex: '0 0 auto' },
      },
        h('path', { d: 'M12 20h9' }),
        h('path', { d: 'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z' })
      )
    }

    /** lucide "link" (ISC), for linked-memo references. */
    function LinkIcon(props) {
      const size = props && typeof props.size === 'number' ? props.size : 13
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        style: { display: 'inline-block', flex: '0 0 auto' },
      },
        h('path', { d: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71' }),
        h('path', { d: 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71' })
      )
    }

    /** lucide "corner-up-left" (ISC), for incoming references (被引用). */
    function RepliedIcon(props) {
      const size = props && typeof props.size === 'number' ? props.size : 13
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        style: { display: 'inline-block', flex: '0 0 auto' },
      },
        h('polyline', { points: '9 14 4 9 9 4' }),
        h('path', { d: 'M20 20v-7a4 4 0 0 0-4-4H4' })
      )
    }

    /** lucide "map-pin" (ISC), the location glyph memos uses. */
    function MapPinIcon(props) {
      const size = props && typeof props.size === 'number' ? props.size : 14
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        style: { display: 'inline-block', flex: '0 0 auto' },
      },
        h('path', { d: 'M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0' }),
        h('circle', { cx: '12', cy: '10', r: '3' })
      )
    }

    /** lucide "file" (ISC), the generic attachment glyph. */
    function FileIcon(props) {
      const size = props && typeof props.size === 'number' ? props.size : 14
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        style: { display: 'inline-block', flex: '0 0 auto' },
      },
        h('path', { d: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z' }),
        h('path', { d: 'M14 2v6h6' })
      )
    }

    /** lucide "copy" (ISC), for the code-block copy button. */
    function CopyIcon(props) {
      const size = props && typeof props.size === 'number' ? props.size : 14
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        style: { display: 'inline-block', flex: '0 0 auto' },
      },
        h('rect', { x: '9', y: '9', width: '13', height: '13', rx: '2' }),
        h('path', { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' })
      )
    }

    /** lucide "check" (ISC), shown briefly after a successful copy. */
    function CheckIcon(props) {
      const size = props && typeof props.size === 'number' ? props.size : 14
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 2,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        style: { display: 'inline-block', flex: '0 0 auto' },
      },
        h('path', { d: 'M20 6 9 17l-5-5' })
      )
    }

    /**
     * Render a lucide icon from its element nodes (as returned by /spaces).
     * nodes: [[tag, attrs], ...] with geometry attributes only.
     */
    function LucideNodeIcon(props) {
      const nodes = Array.isArray(props.nodes) ? props.nodes : []
      const size = props.size || 14
      if (nodes.length === 0) return null
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        style: { display: 'inline-block', flex: '0 0 auto' },
      }, ...nodes.map(([tag, attrs], index) => h(tag, { key: index, ...attrs })))
    }

    /** Human-readable size for an attachment, e.g. "103.3 KB". */
    function formatSize(value) {
      const n = Number(value)
      if (!Number.isFinite(n) || n <= 0) return ''
      if (n < 1024) return n + ' B'
      if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB'
      return (n / (1024 * 1024)).toFixed(1) + ' MB'
    }

    /**
     * Download an attachment via fetch + blob. DSH intercepts plain <a href>
     * clicks and hands relative paths to its document previewer, which shows a
     * "file not found" page. A blob URL avoids that interception entirely.
     */
    async function downloadAttachment(src, filename) {
      try {
        const response = await fetch(src)
        if (!response.ok) throw new Error('HTTP ' + response.status)
        const blob = await response.blob()
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = filename || 'attachment'
        document.body.appendChild(a)
        a.click()
        a.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      } catch (error) {
        window.alert('下载附件失败：' + (error instanceof Error ? error.message : String(error)))
      }
    }

    return {
      inject: ['slots', 'locale', 'sidebarRightTabs'],
      apply(ctx) {
        const t = ctx.locale.bind(NS)

        ctx.effect(() => ctx.locale.register(NS, 'zh', DICT_ZH), 'dsh-memos-tab: locale zh')
        ctx.effect(() => ctx.locale.register(NS, 'zh-CN', DICT_ZH), 'dsh-memos-tab: locale zh-CN')
        ctx.effect(() => ctx.locale.register(NS, 'en', DICT_EN), 'dsh-memos-tab: locale en')

        function MemosPanel(props) {
          const variant = props && props.variant === 'sidebar' ? 'sidebar' : 'main'
          const rootClass = variant === 'sidebar' ? 'dmp-root' : 'dmp-root dmp-page'
          const [, bumpLocale] = useState(0)
          const [view, setView] = useState('loading')
          const [config, setConfig] = useState(null)
          const [memos, setMemos] = useState([])
          const [spaces, setSpaces] = useState([])
          const [nextPageToken, setNextPageToken] = useState('')
          const [listLoading, setListLoading] = useState(false)
          const [listError, setListError] = useState('')
          const [queryInput, setQueryInput] = useState('')
          const [activeQuery, setActiveQuery] = useState('')
          const [editing, setEditing] = useState(null)
          const [preview, setPreview] = useState(null)
          const [previewLoading, setPreviewLoading] = useState(false)
          const [original, setOriginal] = useState(null)
          const [editorLoading, setEditorLoading] = useState(false)
          const [saving, setSaving] = useState(false)
          const [confirmDelete, setConfirmDelete] = useState(false)
          const [notice, setNotice] = useState(null)
          const [expandedId, setExpandedId] = useState(null)
          const [visOpen, setVisOpen] = useState(false)
          const [spaceOpen, setSpaceOpen] = useState(false)
          const noticeNonce = useRef(0)

          /**
           * Show a transient notice. Success notices clear themselves; errors
           * stay until the user acts, because they describe a failed action.
           * @param next - the notice to show, or null to clear.
           */
          function showNotice(next) {
            noticeNonce.current += 1
            setNotice(next)
          }

          // A success notice is a receipt, not a state: retire it on its own.
          useEffect(() => {
            if (notice === null || notice.tone !== 'success') return
            const nonce = noticeNonce.current
            const timer = setTimeout(() => {
              if (nonce === noticeNonce.current) setNotice(null)
            }, 3000)
            return () => clearTimeout(timer)
          }, [notice])
          const revision = useSyncExternalStore(configRevision.subscribe, configRevision.getSnapshot)
          const seenRevision = useRef(revision)
          const listRequestId = useRef(0)
          const editorRequestId = useRef(0)
          const busyRef = useRef(false)

          useEffect(() => ctx.locale.subscribe(() => bumpLocale((value) => value + 1)), [])

          useEffect(() => {
            let alive = true
            ;(async () => {
              try {
                const next = await api.getConfig()
                if (!alive) return
                setConfig(next)
                if (next?.configured) {
                  setView('list')
                  // Spaces are best-effort: a failure must not block the list.
                  api.spaces().then((data) => {
                    if (alive) setSpaces(Array.isArray(data?.spaces) ? data.spaces : [])
                  }).catch(() => { if (alive) setSpaces([]) })
                  await loadList('', true)
                } else {
                  setView('unconfigured')
                }
              } catch (error) {
                if (!alive) return
                setNotice({ tone: 'error', text: errorText(error) })
                setView('unconfigured')
              }
            })()
            return () => { alive = false }
          }, [])

          useEffect(() => {
            if (revision === seenRevision.current) return
            seenRevision.current = revision
            let alive = true
            ;(async () => {
              try {
                const next = await api.getConfig()
                if (!alive) return
                setConfig(next)
                if (next?.configured) {
                  setView((current) => current === 'unconfigured' ? 'list' : current)
                  api.spaces().then((data) => {
                    if (alive) setSpaces(Array.isArray(data?.spaces) ? data.spaces : [])
                  }).catch(() => { if (alive) setSpaces([]) })
                  await loadList(activeQuery, true)
                } else {
                  setView('unconfigured')
                }
              } catch (error) {
                if (!alive) return
                setNotice({ tone: 'error', text: errorText(error) })
              }
            })()
            return () => { alive = false }
          }, [revision])

          async function loadList(query, reset) {
            listRequestId.current += 1
            const requestId = listRequestId.current
            setListLoading(true)
            setListError('')
            if (reset) setActiveQuery(query)
            try {
              const params = { query, limit: 30 }
              if (!reset && nextPageToken) params.pageToken = nextPageToken
              const data = await api.list(params)
              if (requestId !== listRequestId.current) return
              const incoming = Array.isArray(data?.memos) ? data.memos : []
              if (reset) {
                setMemos(sortMemos(incoming))
              } else {
                setMemos((previous) => {
                  const seen = new Set(previous.map((memo) => memo.id))
                  return sortMemos(previous.concat(incoming.filter((memo) => !seen.has(memo.id))))
                })
              }
              setNextPageToken(typeof data?.nextPageToken === 'string' ? data.nextPageToken : '')
            } catch (error) {
              if (requestId === listRequestId.current) setListError(errorText(error))
            } finally {
              if (requestId === listRequestId.current) setListLoading(false)
            }
          }

          function submitSearch() {
            void loadList(queryInput.trim(), true)
          }

          function refreshList() {
            void loadList(queryInput.trim(), true)
          }

          function loadMore() {
            void loadList(activeQuery, false)
          }

          function beginBusy() {
            if (busyRef.current) return false
            busyRef.current = true
            setSaving(true)
            return true
          }

          function endBusy() {
            busyRef.current = false
            setSaving(false)
          }

          function clearSuccessNotice() {
            if (notice !== null && notice.tone === 'success') showNotice(null)
          }

          /**
           * Clear the pinned flag on one listed memo without opening it.
           * The row updates in place, so the pin glyph disappears as soon as
           * the server accepts the change.
           * @param memo - the listed memo to unpin.
           */
          async function unpinMemo(memo) {
            if (!memo || !memo.id || !memo.pinned) return
            if (!beginBusy()) return
            try {
              await api.update(memo.id, { pinned: false })
              setMemos((previous) => sortMemos(previous.map((item) => (
                item.id === memo.id ? { ...item, pinned: false } : item
              ))))
              showNotice({ tone: 'success', text: t('unpinned') })
            } catch (error) {
              setNotice({ tone: 'error', text: errorText(error) })
            } finally {
              endBusy()
            }
          }

          async function openMemo(id) {
            const requestId = ++editorRequestId.current
            setNotice(null)
            setConfirmDelete(false)
            setVisOpen(false)
            setSpaceOpen(false)
            setView('edit')
            setEditorLoading(true)
            setEditing({ id, content: '', visibility: 'PRIVATE', pinned: false, space: '', updatedAt: '' })
            setOriginal(null)
            try {
              const memo = await api.get(id)
              if (requestId !== editorRequestId.current) return
              const value = {
                id: memo.id,
                content: memo.content || '',
                visibility: memo.visibility || 'PRIVATE',
                pinned: memo.pinned === true,
                space: memo.space || '',
                attachments: Array.isArray(memo.attachments) ? memo.attachments : [],
                updatedAt: memo.updateTime || '',
              }
              setEditing(value)
              setOriginal({ ...value })
            } catch (error) {
              if (requestId !== editorRequestId.current) return
              setEditing(null)
              setOriginal(null)
              setView('list')
              setNotice({ tone: 'error', text: errorText(error) })
            } finally {
              if (requestId === editorRequestId.current) setEditorLoading(false)
            }
          }

          /** Open a linked memo in a read-only preview page (not the editor). */
          async function openPreview(id) {
            if (!id) return
            const requestId = ++editorRequestId.current
            setNotice(null)
            setConfirmDelete(false)
            setPreviewLoading(true)
            setPreview(null)
            setView('preview')
            try {
              const memo = await api.get(id)
              if (requestId !== editorRequestId.current) return
              setPreview({
                id: memo.id,
                content: memo.content || '',
                visibility: memo.visibility || 'PRIVATE',
                pinned: memo.pinned === true,
                space: memo.space || '',
                tags: Array.isArray(memo.tags) ? memo.tags : [],
                attachments: Array.isArray(memo.attachments) ? memo.attachments : [],
                references: Array.isArray(memo.references) ? memo.references : [],
                location: memo.location || null,
                createTime: memo.createTime || '',
                updateTime: memo.updateTime || '',
              })
            } catch (error) {
              if (requestId !== editorRequestId.current) return
              setView('list')
              setNotice({ tone: 'error', text: errorText(error) })
            } finally {
              if (requestId === editorRequestId.current) setPreviewLoading(false)
            }
          }

          function newMemo() {
            editorRequestId.current += 1
            const value = { id: null, content: '', visibility: 'PRIVATE', pinned: false, space: '', updatedAt: '' }
            setNotice(null)
            setConfirmDelete(false)
            setVisOpen(false)
            setSpaceOpen(false)
            setEditorLoading(false)
            setEditing(value)
            setOriginal({ ...value })
            setView('edit')
          }

          function backToList() {
            if (busyRef.current) return
            if (editing && original && (
              editing.content !== original.content ||
              editing.visibility !== original.visibility ||
              editing.pinned !== original.pinned ||
              (editing.space || '') !== (original.space || '')
            )) {
              if (typeof window !== 'undefined' && !window.confirm(t('discardConfirm'))) return
            }
            editorRequestId.current += 1
            setNotice(null)
            setConfirmDelete(false)
            setEditorLoading(false)
            setEditing(null)
            setOriginal(null)
            setView('list')
          }

          async function saveEditing() {
            if (!editing || editorLoading) return
            if (!editing.content.trim()) {
              setNotice({ tone: 'error', text: t('emptyContent') })
              return
            }
            if (!beginBusy()) return
            setNotice(null)
            try {
              const payload = {
                content: editing.content,
                visibility: editing.visibility,
                pinned: editing.pinned === true,
                space: editing.space || '',
              }
              const saved = editing.id
                ? await api.update(editing.id, payload)
                : await api.create(payload)
              const value = {
                id: saved.id,
                content: saved.content || '',
                visibility: saved.visibility || 'PRIVATE',
                pinned: saved.pinned === true,
                space: saved.space || '',
                attachments: Array.isArray(saved.attachments) ? saved.attachments : [],
                updatedAt: saved.updateTime || '',
              }
              setEditing(value)
              setOriginal({ ...value })
              setConfirmDelete(false)
              const hiddenBySearch = activeQuery && !matchesQuery(saved, activeQuery)
              const noticeText = payload.pinned && !saved.pinned
                ? t('pinFailed')
                : hiddenBySearch ? t('savedHidden') : t('saved')
              showNotice({ tone: 'success', text: noticeText })
              void loadList(activeQuery, true)
            } catch (error) {
              setNotice({ tone: 'error', text: errorText(error) })
            } finally {
              endBusy()
            }
          }

          async function removeEditing() {
            if (!editing || !editing.id) return
            if (!beginBusy()) return
            setNotice(null)
            try {
              await api.remove(editing.id)
              setMemos((previous) => previous.filter((memo) => memo.id !== editing.id))
              setEditing(null)
              setOriginal(null)
              setConfirmDelete(false)
              setView('list')
              showNotice({ tone: 'success', text: t('deleted') })
              void loadList(activeQuery, true)
            } catch (error) {
              setConfirmDelete(false)
              setNotice({ tone: 'error', text: errorText(error) })
            } finally {
              endBusy()
            }
          }

          const noticeElement = notice
            ? h('div', {
                className: 'dmp-notice dmp-notice-' + notice.tone,
                role: notice.tone === 'error' ? 'alert' : 'status',
              },
                h('span', { className: 'dmp-notice-text' }, notice.text),
                h('button', {
                  type: 'button',
                  className: 'dmp-notice-close',
                  'aria-label': t('dismiss'),
                  title: t('dismiss'),
                  onClick: () => showNotice(null),
                }, '×')
              )
            : null

          function center(...children) {
            return h('div', { className: 'dmp-center' }, ...children)
          }

          function loadingCenter() {
            return h('div', { className: 'dmp-center', role: 'status' }, t('loading'))
          }

          function renderItem(memo) {
            const tags = Array.isArray(memo.tags) ? memo.tags : []
            const attachments = Array.isArray(memo.attachments) ? memo.attachments : []
            // Resolve the memo's space id to its title + lucide icon.
            const space = memo.space
              ? spaces.find((item) => item.name === memo.space || item.id === memo.space)
              : null
            return h('div', {
              key: memo.id,
              className: 'dmp-item' + (expandedId === memo.id ? ' dmp-item-expanded' : ''),
            },
              // The open action sits on this inner region, so the expand
              // toggle below can be a real nested-free sibling control.
              h('div', {
                className: 'dmp-item-main',
              },
                h('span', { className: 'dmp-item-meta' },
                  h('span', { className: 'dmp-item-date' }, formatDate(memo.createTime || memo.updateTime)),
                  space
                    ? h('span', { className: 'dmp-space-tag', title: space.description || space.title },
                        h(LucideNodeIcon, { nodes: space.iconNodes, size: 12 }),
                        h('span', null, space.title)
                      )
                    : null
                ),
                // Tags sit directly under the date line, above the content.
                tags.length
                  ? h('span', { className: 'dmp-tags' },
                      tags.map((tag) => h('span', { key: String(tag), className: 'dmp-tag' }, '#' + String(tag))))
                  : null,
                h('div', { className: 'dmp-item-body' },
                  h(ClampedMarkdown, {
                    text: memo.content,
                    attachmentCount: attachments.length,
                    keyBase: 'item-' + memo.id,
                    expanded: expandedId === memo.id,
                    onToggleOpen: (next) => setExpandedId(next ? memo.id : null),
                    expandLabel: t('expand'),
                    collapseLabel: t('collapse'),
                  },
                    memo.content && memo.content.trim()
                      ? h(MarkdownBody, {
                          text: memo.content,
                          keyBase: 'item-' + memo.id,
                          placeholder: t('emptyMemo'),
                          copyLabel: t('copyCode'),
                          copiedLabel: t('copied'),
                        })
                      : h('span', { className: 'dmp-md dmp-md-empty' }, t('emptyMemo')),
                    h(AttachmentStrip, { attachments, text: memo.content, keyBase: 'item-att-' + memo.id })
                  )
                ),
                // Linked memos: one chip per REFERENCE relation. "引用" means
                // this memo links to the other; "被引用" means the other links
                // here. The whole chip opens the counterpart memo.
                Array.isArray(memo.references) && memo.references.length
                  ? h('div', { className: 'dmp-refs' },
                      memo.references.map((ref) => {
                        const incoming = ref.direction === 'incoming'
                        return h('button', {
                          key: 'ref-' + memo.id + '-' + (incoming ? 'in-' : 'out-') + ref.name,
                          type: 'button',
                          className: 'dmp-ref',
                          title: t('openLinkedMemo'),
                          disabled: saving,
                          onClick: (event) => {
                            event.stopPropagation()
                            event.preventDefault()
                            if (ref.name) {
                              void openPreview(ref.name)
                            } else {
                              showNotice({ tone: 'error', text: t('linkedMemoUnavailable') })
                            }
                          },
                        },
                          incoming ? h(RepliedIcon, { size: 13 }) : h(LinkIcon, { size: 13 }),
                          h('span', { className: 'dmp-ref-title' }, ref.title || t('linkedMemo')),
                          h('span', { className: 'dmp-ref-label' }, incoming ? t('referenced') : t('reference'))
                        )
                      })
                    )
                  : null,
                memo.location?.placeholder
                  ? (() => {
                      const loc = memo.location
                      const hasCoords = typeof loc.latitude === 'number' && typeof loc.longitude === 'number'
                      const content = [
                        h(MapPinIcon, { size: 13 }),
                        h('span', { className: 'dmp-location-text' }, loc.placeholder),
                      ]
                      if (hasCoords) {
                        const href = 'https://uri.amap.com/marker?position='
                          + encodeURIComponent(loc.longitude + ',' + loc.latitude)
                          + '&name=' + encodeURIComponent(loc.placeholder)
                          + '&src=dsh-memos-tab&coordinate=gaode&callnative=0'
                        return h('a', {
                          key: 'loc-' + memo.id,
                          className: 'dmp-location',
                          href,
                          target: '_blank',
                          rel: 'noreferrer noopener',
                          title: t('openInMap'),
                          onClick: (event) => event.stopPropagation(),
                        }, ...content)
                      }
                      return h('span', { key: 'loc-' + memo.id, className: 'dmp-location' }, ...content)
                    })()
                  : null
              ),
              // Top-right corner order: unpin (when pinned), edit, visibility.
              // The edit pencil sits between the pin button and the visibility
              // glyph. Editing is explicit now; clicking a card no longer opens it.
              h('span', { className: 'dmp-corner' },
                memo.pinned
                  ? h('button', {
                      type: 'button',
                      className: 'dmp-pin-btn dmp-pin-btn-active',
                      title: t('unpin'),
                      'aria-label': t('unpin'),
                      disabled: saving,
                      onClick: (event) => {
                        event.stopPropagation()
                        event.preventDefault()
                        unpinMemo(memo)
                      },
                    }, h(PinIcon, { size: 14 }))
                  : null,
                h('button', {
                  type: 'button',
                  className: 'dmp-pin-btn',
                  title: t('editTitle'),
                  'aria-label': t('editTitle'),
                  disabled: saving,
                  onClick: (event) => {
                    event.stopPropagation()
                    event.preventDefault()
                    void openMemo(memo.id)
                  },
                }, h(EditIcon, { size: 14 })),
                h(VisibilityBadge, { visibility: memo.visibility, t })
              )
            )
          }

          function renderList() {
            const toolbar = h('div', { className: 'dmp-toolbar' },
              h('div', { className: 'dmp-title-row' },
                h('h2', { className: 'dmp-title' }, t('title')),
                h('button', { className: 'dmp-btn dmp-btn-primary dmp-btn-new', type: 'button', onClick: newMemo },
                  h(PlusIcon, { size: 14 }),
                  h('span', null, t('new'))
                ),
                h('button', {
                  className: 'dmp-btn dmp-btn-icon',
                  type: 'button',
                  onClick: refreshList,
                  disabled: listLoading,
                },
                  h(RefreshIcon, { size: 14 }),
                  h('span', null, t('refresh'))
                )
              ),
              h('div', { className: 'dmp-search-row' },
                h('span', { className: 'dmp-search-field' },
                  h('span', { className: 'dmp-search-icon' }, h(SearchIcon, { size: 14 })),
                  h('input', {
                    className: 'dmp-input',
                    value: queryInput,
                    autoFocus: true,
                    placeholder: t('searchPlaceholder'),
                    'aria-label': t('searchPlaceholder'),
                    onChange: (event) => setQueryInput(event.target.value),
                    onKeyDown: (event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        submitSearch()
                      }
                    },
                  })
                )
              )
            )

            let body
            if (listLoading && memos.length === 0) {
              body = loadingCenter()
            } else if (listError && memos.length === 0) {
              body = center(
                h('span', { className: 'dmp-error-text' }, listError),
                h('button', { className: 'dmp-btn', type: 'button', onClick: refreshList }, t('retry'))
              )
            } else if (memos.length === 0) {
              body = center(activeQuery ? t('noResults') : t('noMemos'))
            } else {
              // The load-more control rides the end of the scrolling list, so it
              // only appears below the last memo once the reader gets there.
              body = h(React.Fragment, null,
                ...memos.map(renderItem),
                nextPageToken
                  ? h('div', { className: 'dmp-footer' },
                      h('button', {
                        className: 'dmp-btn',
                        type: 'button',
                        onClick: loadMore,
                        disabled: listLoading,
                      }, listLoading ? t('loading') : t('loadMore')))
                  : null
              )
            }

            return h('div', { className: rootClass },
              toolbar,
              noticeElement,
              listError && memos.length > 0
                ? h('div', { className: 'dmp-notice dmp-notice-error', role: 'alert' }, listError)
                : null,
              h('div', { className: 'dmp-body' }, body)
            )
          }

          /** Read-only view for a linked memo, with a button to edit it. */
          function renderPreview() {
            const toolbar = h('div', { className: 'dmp-toolbar' },
              h('div', { className: 'dmp-title-row' },
                h('button', {
                  className: 'dmp-btn dmp-btn-back',
                  type: 'button',
                  onClick: backToList,
                  disabled: saving,
                },
                  h(BackIcon, { size: 14 }),
                  h('span', null, t('back'))
                ),
                h('h2', { className: 'dmp-title' }, t('previewTitle')),
                h('button', {
                  className: 'dmp-btn dmp-btn-primary',
                  type: 'button',
                  onClick: () => { if (preview?.id) void openMemo(preview.id) },
                  disabled: saving || !preview,
                }, t('edit'))
              )
            )
            let body
            if (previewLoading) {
              body = loadingCenter()
            } else if (!preview) {
              body = center(h('span', null, t('previewUnavailable')))
            } else {
              const tags = Array.isArray(preview.tags) ? preview.tags : []
              const attachments = Array.isArray(preview.attachments) ? preview.attachments : []
              const space = preview.space
                ? spaces.find((item) => item.name === preview.space || item.id === preview.space)
                : null
              const visMeta = visibilityMeta(preview.visibility)
              body = h('div', { className: 'dmp-editor' },
                h('div', { className: 'dmp-preview-meta' },
                  h('span', { className: 'dmp-item-date' }, formatDate(preview.createTime || preview.updateTime)),
                  space
                    ? h('span', { className: 'dmp-space-tag', title: space.description || space.title },
                        h(LucideNodeIcon, { nodes: space.iconNodes, size: 12 }),
                        h('span', null, space.title))
                    : null,
                  h('span', { className: 'dmp-vis', style: { color: visMeta.color }, title: t('visibility.' + visMeta.key) },
                    h(VisibilityIcon, { kind: visMeta.key, size: 14 })),
                  preview.pinned ? h('span', { className: 'dmp-pin-btn-active', style: { display: 'inline-flex' } }, h(PinIcon, { size: 14 })) : null
                ),
                tags.length
                  ? h('span', { className: 'dmp-tags' },
                      tags.map((tag) => h('span', { key: String(tag), className: 'dmp-tag' }, '#' + String(tag))))
                  : null,
                h('div', { className: 'dmp-preview-body' },
                  preview.content && preview.content.trim()
                    ? h(MarkdownBody, {
                        text: preview.content,
                        keyBase: 'preview-' + preview.id,
                        placeholder: t('emptyMemo'),
                        copyLabel: t('copyCode'),
                        copiedLabel: t('copied'),
                      })
                    : h('span', { className: 'dmp-md dmp-md-empty' }, t('emptyMemo')),
                  h(AttachmentStrip, { attachments, text: preview.content, keyBase: 'preview-att-' + preview.id })
                ),
                Array.isArray(preview.references) && preview.references.length
                  ? h('div', { className: 'dmp-refs' },
                      preview.references.map((ref) => {
                        const incoming = ref.direction === 'incoming'
                        return h('button', {
                          key: 'prev-ref-' + (incoming ? 'in-' : 'out-') + ref.name,
                          type: 'button',
                          className: 'dmp-ref',
                          title: t('openLinkedMemo'),
                          onClick: (event) => {
                            event.stopPropagation()
                            event.preventDefault()
                            if (ref.name) void openPreview(ref.name)
                          },
                        },
                          incoming ? h(RepliedIcon, { size: 13 }) : h(LinkIcon, { size: 13 }),
                          h('span', { className: 'dmp-ref-title' }, ref.title || t('linkedMemo')),
                          h('span', { className: 'dmp-ref-label' }, incoming ? t('referenced') : t('reference'))
                        )
                      })
                    )
                  : null,
                preview.location?.placeholder
                  ? h('div', { className: 'dmp-location' },
                      h(MapPinIcon, { size: 13 }),
                      h('span', { className: 'dmp-location-text' }, preview.location.placeholder))
                  : null
              )
            }
            return h('div', { className: rootClass }, toolbar, noticeElement, body)
          }

          function renderEditor() {
            const dirty = Boolean(editing && original && (
              editing.content !== original.content ||
              editing.visibility !== original.visibility ||
              editing.pinned !== original.pinned ||
              (editing.space || '') !== (original.space || '')
            ))
            const visMeta = visibilityMeta(editing?.visibility)
            const toolbar = h('div', { className: 'dmp-toolbar' },
              h('div', { className: 'dmp-title-row' },
                h('button', {
                  className: 'dmp-btn dmp-btn-back',
                  type: 'button',
                  onClick: backToList,
                  disabled: saving,
                },
                  h(BackIcon, { size: 14 }),
                  h('span', null, t('back'))
                ),
                h('h2', { className: 'dmp-title' }, editing?.id ? t('editTitle') : t('newTitle')),
                dirty ? h('span', { className: 'dmp-badge' }, t('unsaved')) : null,
                h('button', {
                  className: 'dmp-btn dmp-btn-primary',
                  type: 'button',
                  onClick: saveEditing,
                  disabled: saving || editorLoading || !editing,
                }, saving ? t('saving') : t('save'))
              )
            )

            let body
            if (editorLoading) {
              body = loadingCenter()
            } else if (!editing) {
              body = center(
                h('button', { className: 'dmp-btn dmp-btn-back', type: 'button', onClick: backToList },
                  h(BackIcon, { size: 14 }),
                  h('span', null, t('back'))
                )
              )
            } else {
              body = h('div', { className: 'dmp-editor' },
                h('label', { className: 'dmp-field' },
                  h('span', { className: 'dmp-label' }, t('content')),
                  h('textarea', {
                    className: 'dmp-textarea',
                    value: editing.content,
                    rows: 14,
                    autoFocus: true,
                    disabled: saving,
                    placeholder: t('contentPlaceholder'),
                    onChange: (event) => {
                      setEditing({ ...editing, content: event.target.value })
                      setConfirmDelete(false)
                      clearSuccessNotice()
                    },
                  }),
                  h('span', { className: 'dmp-hint' }, t('markdownHint'))
                ),
                h('div', { className: 'dmp-row' },
                  h('label', { className: 'dmp-field dmp-field-inline' },
                    h('span', { className: 'dmp-label' }, t('visibility')),
                    h('span', {
                      className: 'dmp-vis-menu',
                      onBlur: (event) => {
                        if (!event.currentTarget.contains(event.relatedTarget)) setVisOpen(false)
                      },
                    },
                      h('button', {
                        type: 'button',
                        className: 'dmp-vis-trigger',
                        disabled: saving,
                        'aria-haspopup': 'listbox',
                        'aria-expanded': visOpen ? 'true' : 'false',
                        onClick: () => setVisOpen((open) => !open),
                      },
                        h('span', { style: { color: visMeta.color, display: 'inline-flex' } },
                          h(VisibilityIcon, { kind: visMeta.key, size: 15 })),
                        h('span', null, t('visibility.' + visMeta.key)),
                        h('span', { 'aria-hidden': true }, '▾')
                      ),
                      visOpen
                        ? h('span', { className: 'dmp-vis-pop', role: 'listbox' },
                            VIS_OPTIONS.filter((value) =>
                              value !== 'SPACE' || editing.visibility === 'SPACE'
                            ).map((value) => {
                              const meta = visibilityMeta(value)
                              return h('button', {
                                key: value,
                                type: 'button',
                                className: 'dmp-vis-opt',
                                role: 'option',
                                'aria-selected': editing.visibility === value ? 'true' : 'false',
                                'data-selected': editing.visibility === value ? 'true' : 'false',
                                onClick: () => {
                                  setEditing({ ...editing, visibility: value })
                                  setConfirmDelete(false)
                                  clearSuccessNotice()
                                  setVisOpen(false)
                                },
                              },
                                h('span', { style: { color: meta.color, display: 'inline-flex' } },
                                  h(VisibilityIcon, { kind: meta.key, size: 15 })),
                                h('span', null, t('visibility.' + meta.key))
                              )
                            })
                          )
                        : null
                    )
                  ),
                  h('label', { className: 'dmp-field dmp-field-inline' },
                    h('span', { className: 'dmp-label' }, t('space')),
                    h('span', {
                      className: 'dmp-vis-menu',
                      onBlur: (event) => {
                        if (!event.currentTarget.contains(event.relatedTarget)) setSpaceOpen(false)
                      },
                    },
                      h('button', {
                        type: 'button',
                        className: 'dmp-vis-trigger',
                        disabled: saving,
                        'aria-haspopup': 'listbox',
                        'aria-expanded': spaceOpen ? 'true' : 'false',
                        onClick: () => setSpaceOpen((open) => !open),
                      },
                        h('span', { style: { color: 'var(--dsw-alias-label-secondary)', display: 'inline-flex' } },
                          (spaces.find((s) => s.name === (editing.space || '')) || {}).iconNodes?.length
                            ? h(LucideNodeIcon, {
                                nodes: spaces.find((s) => s.name === (editing.space || '')).iconNodes,
                                size: 15,
                              })
                            : h(VisibilityIcon, { kind: 'space', size: 15 })
                        ),
                        h('span', null, (spaces.find((s) => s.name === (editing.space || '')) || {}).title || t('spaceDefault')),
                        h('span', { 'aria-hidden': true }, '▾')
                      ),
                      spaceOpen
                        ? h('span', { className: 'dmp-vis-pop', role: 'listbox' },
                            [null, ...spaces].map((space) => {
                              const key = space ? space.name : ''
                              const selected = (editing.space || '') === key
                              return h('button', {
                                key: key || 'default',
                                type: 'button',
                                className: 'dmp-vis-opt',
                                role: 'option',
                                'aria-selected': selected ? 'true' : 'false',
                                'data-selected': selected ? 'true' : 'false',
                                onClick: () => {
                                  setEditing({ ...editing, space: key })
                                  setConfirmDelete(false)
                                  clearSuccessNotice()
                                  setSpaceOpen(false)
                                },
                              },
                                h('span', { style: { color: 'var(--dsw-alias-label-secondary)', display: 'inline-flex' } },
                                  space
                                    ? h(LucideNodeIcon, { nodes: space.iconNodes, size: 15 })
                                    : h(VisibilityIcon, { kind: 'space', size: 15 })
                                ),
                                h('span', null, space ? space.title : t('spaceDefault'))
                              )
                            })
                          )
                        : null
                    )
                  ),
                  h('label', { className: 'dmp-check' },
                    h('input', {
                      type: 'checkbox',
                      checked: editing.pinned === true,
                      disabled: saving,
                      onChange: (event) => {
                        setEditing({ ...editing, pinned: event.target.checked })
                        setConfirmDelete(false)
                        clearSuccessNotice()
                      },
                    }),
                    h(PinIcon, { size: 13 }),
                    h('span', null, t('pinned'))
                  )
                ),
                h('div', { className: 'dmp-editor-foot' },
                  editing.id
                    ? confirmDelete
                      ? h(React.Fragment, null,
                          h('button', {
                            className: 'dmp-btn dmp-btn-danger',
                            type: 'button',
                            onClick: removeEditing,
                            disabled: saving,
                          }, t('deleteConfirm')),
                          h('button', {
                            className: 'dmp-btn',
                            type: 'button',
                            onClick: () => setConfirmDelete(false),
                            disabled: saving,
                          }, t('cancel'))
                        )
                      : h('button', {
                          className: 'dmp-btn dmp-btn-danger',
                          type: 'button',
                          onClick: () => setConfirmDelete(true),
                          disabled: saving,
                        }, t('delete'))
                    : h('span', null),
                  editing.id && editing.updatedAt
                    ? h('span', { className: 'dmp-hint' }, t('updatedAt') + ' ' + formatDate(editing.updatedAt))
                    : null
                )
              )
            }

            return h('div', { className: rootClass },
              toolbar,
              noticeElement,
              body
            )
          }

          function renderUnconfigured() {
            return h('div', { className: rootClass },
              h('div', { className: 'dmp-toolbar' },
                h('div', { className: 'dmp-title-row' },
                  h('h2', { className: 'dmp-title' }, t('title'))
                )
              ),
              noticeElement,
              h('div', { className: 'dmp-body' },
                center(
                  h('span', null, t('notConfigured')),
                  h('span', { className: 'dmp-hint' }, t('notConfiguredHint'))
                )
              )
            )
          }

          let current
          if (view === 'loading') {
            current = h('div', { className: rootClass }, loadingCenter())
          } else if (view === 'unconfigured') {
            current = renderUnconfigured()
          } else if (view === 'edit') {
            current = renderEditor()
          } else if (view === 'preview') {
            current = renderPreview()
          } else {
            current = renderList()
          }

          return h(React.Fragment, null,
            h('style', { key: 'style' }, STYLES),
            current
          )
        }

        function MemosSidePanel() {
          return h(MemosPanel, { variant: 'sidebar' })
        }

        function MemosTabTitle() {
          return h('span', { className: 'dmp-tab-title' },
            h(MemosIcon, { size: 16 }),
            h('span', { className: 'dmp-tab-title-label' }, t('title'))
          )
        }

        function MemosSettings() {
          const [, bumpLocale] = useState(0)
          const sidebarEntry = useSyncExternalStore(sidebarEntryStore.subscribe, sidebarEntryStore.getSnapshot)
          const [config, setConfig] = useState(null)
          const [serverUrl, setServerUrl] = useState('')
          const [accessToken, setAccessToken] = useState('')
          const [busy, setBusy] = useState(false)
          const [feedback, setFeedback] = useState(null)
          const busyRef = useRef(false)

          useEffect(() => ctx.locale.subscribe(() => bumpLocale((value) => value + 1)), [])

          useEffect(() => {
            let alive = true
            ;(async () => {
              try {
                const next = await api.getConfig()
                if (!alive) return
                setConfig(next)
                setServerUrl(next?.serverUrl || '')
              } catch (error) {
                if (!alive) return
                setFeedback({ tone: 'error', text: errorText(error) })
              }
            })()
            return () => { alive = false }
          }, [])

          async function save() {
            if (busyRef.current) return
            busyRef.current = true
            setBusy(true)
            setFeedback(null)
            try {
              const next = await api.setConfig({ serverUrl, accessToken })
              setConfig(next)
              setAccessToken('')
              configRevision.bump()
              const result = await api.test()
              if (result && result.ok) {
                setFeedback({ tone: 'success', text: result.message || t('saved') })
              } else {
                setFeedback({ tone: 'error', text: (result && result.message) || t('configTestFailed') })
              }
            } catch (error) {
              setFeedback({ tone: 'error', text: errorText(error) })
            } finally {
              busyRef.current = false
              setBusy(false)
            }
          }

          return h(React.Fragment, null,
            h('style', { key: 'style' }, STYLES),
            h('div', { className: 'dmp-settings' },
              // Display group: appearance / entry toggles.
              h('section', { className: 'dmp-set-group' },
                h('div', { className: 'dmp-set-group-title' }, t('groupDisplay')),
                h('div', { className: 'dmp-set-row' },
                  h('div', { className: 'dmp-set-row-main' },
                    h('div', { className: 'dmp-set-row-title' }, t('sidebarEntry')),
                    h('div', { className: 'dmp-set-row-desc' }, t('sidebarEntryHint'))
                  ),
                  h('div', { className: 'dmp-set-row-control' },
                    h('button', {
                      type: 'button',
                      className: 'dmp-switch',
                      'data-on': sidebarEntry ? 'true' : 'false',
                      role: 'switch',
                      'aria-checked': sidebarEntry ? 'true' : 'false',
                      'aria-label': t('sidebarEntry'),
                      onClick: () => sidebarEntryStore.set(!sidebarEntry),
                    })
                  )
                )
              ),
              // Connection group: server, token, hints, save.
              h('section', { className: 'dmp-set-group' },
                h('div', { className: 'dmp-set-group-title' }, t('configTitle')),
                h('div', { className: 'dmp-set-group-desc' }, t('configHint')),
                h('div', { className: 'dmp-set-stack' },
                  h('label', { className: 'dmp-field' },
                    h('span', { className: 'dmp-label' }, t('serverUrl')),
                    h('input', {
                      className: 'dmp-input',
                      type: 'url',
                      value: serverUrl,
                      placeholder: t('serverUrlPlaceholder'),
                      autoComplete: 'off',
                      disabled: busy,
                      onChange: (event) => setServerUrl(event.target.value),
                    })
                  ),
                  h('label', { className: 'dmp-field' },
                    h('span', { className: 'dmp-label' }, t('accessToken')),
                    h('input', {
                      className: 'dmp-input',
                      type: 'password',
                      value: accessToken,
                      placeholder: config?.masked ? t('tokenKeep') : t('tokenPlaceholder'),
                      autoComplete: 'off',
                      disabled: busy,
                      onChange: (event) => setAccessToken(event.target.value),
                    })
                  )
                ),
                config?.masked
                  ? h('div', { className: 'dmp-hint' }, t('currentToken') + config.masked)
                  : null,
                config?.source === 'dsh-memos'
                  ? h('div', { className: 'dmp-hint' }, t('legacyNote'))
                  : null,
                h('div', { className: 'dmp-hint' }, t('tokenHint')),
                h('div', { className: 'dmp-settings-actions' },
                  h('button', {
                    className: 'dmp-btn dmp-btn-primary',
                    type: 'button',
                    onClick: save,
                    disabled: busy,
                  }, busy ? t('saving') : t('saveAndTest'))
                ),
                feedback
                  ? h('div', {
                      className: 'dmp-settings-feedback',
                      'data-tone': feedback.tone,
                      role: feedback.tone === 'error' ? 'alert' : 'status',
                    }, feedback.text)
                  : null
              ),
            )
          )
        }

        ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
        }, MemosPanel)), 'dsh-memos-tab: main panel')

        ctx.effect(() => ctx.sidebarRightTabs.register({
          id: TAB_ID,
          kind: TAB_KIND,
          priority: 'extension',
          keepMounted: true,
          title: () => t('title'),
          guide: [{
            id: 'memos',
            order: 1,
            title: () => t('guide.title'),
            description: () => t('guide.description'),
            icon: MemosIcon,
          }],
        }), 'dsh-memos-tab: right sidebar tab type')

        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab',
          key: TAB_ID,
        }, MemosSidePanel)), 'dsh-memos-tab: right sidebar tab body')

        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab.title',
          key: TAB_ID,
        }, MemosTabTitle)), 'dsh-memos-tab: right sidebar tab title')

        // Register the left-sidebar entry only while the preference is on.
        // subscribe() calls the listener only on change, so register once here.
        let disposeSidebarEntry
        const syncSidebarEntry = () => {
          if (sidebarEntryStore.getSnapshot()) {
            if (!disposeSidebarEntry) {
              disposeSidebarEntry = ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
                name: 'sidebar.panellist',
                id: PANEL_ID,
                order: 0.5,
                label: () => t('title'),
              }, MemosIcon))
            }
          } else if (disposeSidebarEntry) {
            disposeSidebarEntry()
            disposeSidebarEntry = undefined
          }
        }
        syncSidebarEntry()
        ctx.effect(() => sidebarEntryStore.subscribe(syncSidebarEntry), 'dsh-memos-tab: sidebar entry preference')
        ctx.effect(() => () => { if (disposeSidebarEntry) disposeSidebarEntry() }, 'dsh-memos-tab: sidebar entry dispose')

        ctx.effect(() => ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: SETTINGS_ID,
          order: 301,
          label: () => t('title'),
        }, MemosSettings)), 'dsh-memos-tab: settings section')

        ctx.effect(() => ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
          name: 'settings.section.icon',
          id: SETTINGS_ID,
          order: 301,
        }, MemosIcon)), 'dsh-memos-tab: settings icon')
      },
    }
  },
})

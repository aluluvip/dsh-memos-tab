/**
 * dsh-memos-tab — Host half.
 *
 * Keeps the memos connection secret on this machine (DSH credentials record,
 * with a read-through fallback to the existing dsh-memos plugin's JSON file)
 * and proxies the memos v1 API for the right-sidebar panel.
 */
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'dsh-memos-tab'
export const inject = ['webServer', 'credentials', 'tools']

const ROUTE_PREFIX = '/api/dsh-memos-tab'
const RECORD_KEY = 'dsh-memos-tab/connection'
const LEGACY_CONFIG_FILE = path.join(homedir(), '.dsh', 'dsh-memos.json')
const LUCIDE_ICONS_FILE = fileURLToPath(new URL('./lucide-icons.json', import.meta.url))
const REQUEST_TIMEOUT_MS = 15000
const MAX_JSON_BODY_BYTES = 256 * 1024
const MEMO_PAGE_LIMIT = 30
const VISIBILITIES = new Set(['PRIVATE', 'PROTECTED', 'PUBLIC', 'SPACE'])

class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

function mask(value) {
  if (!value) return ''
  if (value.length <= 4) return '****'
  if (value.length <= 8) return value.slice(0, 1) + '****' + value.slice(-1)
  return value.slice(0, 4) + '****' + value.slice(-4)
}

function normalizeServerUrl(value) {
  let url = String(value || '').trim()
  if (!url) return ''
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url
  let parsed
  try {
    parsed = new URL(url)
  } catch {
    throw new ApiError(400, '服务器地址不是合法 URL: ' + url)
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ApiError(400, '服务器地址仅支持 http/https: ' + url)
  }
  if (!parsed.hostname) throw new ApiError(400, '服务器地址缺少主机名: ' + url)
  return parsed.origin + (parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, ''))
}

function escapeCelString(value) {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/[\u0000-\u001f]+/g, ' ')
}

function memoId(memo) {
  const value = typeof memo?.name === 'string' ? memo.name : ''
  return value.startsWith('memos/') ? value.slice('memos/'.length) : value
}

function mapMemo(memo) {
  const attachments = Array.isArray(memo?.attachments) ? memo.attachments : []
  // Linked memos ("链接备忘录"). A REFERENCE relation appears on both sides:
  // when this memo is the source it is an outgoing "引用"; when this memo is
  // the target it is an incoming "被引用". Point at the *other* memo in both
  // cases so the client always shows the counterpart and a jump link.
  const selfName = typeof memo?.name === 'string' ? memo.name : ''
  const references = (Array.isArray(memo?.relations) ? memo.relations : [])
    .filter((relation) => relation?.type === 'REFERENCE' && typeof relation?.memo?.name === 'string' && typeof relation?.relatedMemo?.name === 'string')
    .map((relation) => {
      const outgoing = relation.memo.name === selfName
      const other = outgoing ? relation.relatedMemo : relation.memo
      return {
        // memoId() takes a memo object and reads its .name — pass `other`,
        // not `other.name` (a string), which would yield an empty id.
        name: memoId(other),
        title: typeof other.snippet === 'string' ? other.snippet : '',
        direction: outgoing ? 'outgoing' : 'incoming',
      }
    })
  const location = memo?.location && typeof memo.location === 'object'
    ? {
        placeholder: typeof memo.location.placeholder === 'string' ? memo.location.placeholder : '',
        latitude: typeof memo.location.latitude === 'number' ? memo.location.latitude : null,
        longitude: typeof memo.location.longitude === 'number' ? memo.location.longitude : null,
      }
    : null
  return {
    id: memoId(memo),
    content: typeof memo?.content === 'string' ? memo.content : '',
    tags: Array.isArray(memo?.tags) ? memo.tags : [],
    pinned: memo?.pinned === true,
    visibility: typeof memo?.visibility === 'string' ? memo.visibility : 'PRIVATE',
    space: typeof memo?.space === 'string' ? memo.space : '',
    state: typeof memo?.state === 'string' ? memo.state : '',
    createTime: typeof memo?.createTime === 'string' ? memo.createTime : '',
    updateTime: typeof memo?.updateTime === 'string' ? memo.updateTime : '',
    snippet: typeof memo?.snippet === 'string' ? memo.snippet : '',
    references,
    location,
    // Keep every attachment (images and files): the browser fetches content
    // through this plugin's Host route, so the PAT never reaches the page.
    // The client decides which ones render inline and which become file cards.
    attachments: attachments
      .filter((item) => typeof item?.name === 'string')
      .map((item) => ({
        name: item.name,
        filename: typeof item.filename === 'string' ? item.filename : '',
        type: typeof item.type === 'string' ? item.type : '',
        size: item.size === undefined || item.size === null ? '' : String(item.size),
      })),
  }
}

function viewOf(connection) {
  return {
    configured: Boolean(connection),
    serverUrl: connection?.serverUrl || '',
    masked: connection ? mask(connection.accessToken) : '',
    source: connection?.source || '',
  }
}

async function readLegacyConnection() {
  try {
    const raw = await readFile(LEGACY_CONFIG_FILE, 'utf8')
    const parsed = JSON.parse(raw)
    const serverUrl = normalizeServerUrl(parsed?.serverUrl || '')
    const accessToken = typeof parsed?.accessToken === 'string' ? parsed.accessToken.trim() : ''
    if (serverUrl && accessToken) return { serverUrl, accessToken, source: 'dsh-memos' }
  } catch {
    // Missing, unreadable or malformed legacy config is simply not configured.
  }
  return null
}

async function readConnection(ctx) {
  try {
    const record = await ctx.credentials.readRecord(RECORD_KEY)
    if (record?.kind === 'grant' && record.payload && typeof record.payload === 'object') {
      const serverUrl = normalizeServerUrl(record.payload.serverUrl || '')
      const accessToken = typeof record.payload.accessToken === 'string' ? record.payload.accessToken.trim() : ''
      if (serverUrl && accessToken) return { serverUrl, accessToken, source: 'credentials' }
    }
  } catch {
    // Fall through to the legacy file; a broken credential store must not hide it.
  }
  return await readLegacyConnection()
}

async function saveConnection(ctx, patch) {
  const current = await readConnection(ctx)
  const serverUrl = patch && Object.prototype.hasOwnProperty.call(patch, 'serverUrl')
    ? normalizeServerUrl(patch.serverUrl)
    : current?.serverUrl || ''
  if (!serverUrl) throw new ApiError(400, '服务器地址不能为空')
  const accessToken = typeof patch?.accessToken === 'string' && patch.accessToken.trim()
    ? patch.accessToken.trim()
    : current?.accessToken || ''
  if (!accessToken) throw new ApiError(400, '访问令牌不能为空')
  await ctx.credentials.modifyRecord(RECORD_KEY, async () => ({
    kind: 'grant',
    payload: { serverUrl, accessToken },
  }))
  return viewOf(await readConnection(ctx))
}

async function apiRequest(connection, method, apiPath, options = {}) {
  const url = new URL(connection.serverUrl + '/api/v1' + apiPath)
  for (const [key, value] of Object.entries(options.query || {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value))
  }
  const headers = {
    Accept: 'application/json',
    Authorization: 'Bearer ' + connection.accessToken,
  }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  let response
  try {
    response = await fetch(url, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  } catch (error) {
    throw new ApiError(502, '无法连接 memos 服务器（' + connection.serverUrl + '）：' +
      String(error instanceof Error ? error.message : error))
  }
  const text = await response.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = null
  }
  if (!response.ok) {
    const detail = (data && typeof data === 'object' && (data.message || data.error)) || text.slice(0, 200)
    if (response.status === 401 || response.status === 403) {
      throw new ApiError(401, 'memos 认证失败（HTTP ' + response.status +
        '）：访问令牌无效、过期或已删除，请重新配置访问令牌。' + (detail ? ' ' + detail : ''))
    }
    if (response.status === 404) throw new ApiError(404, 'memos 资源不存在（404）。')
    throw new ApiError(response.status >= 400 && response.status < 500 ? response.status : 502,
      'memos 请求失败（HTTP ' + response.status + '）' + (detail ? '：' + detail : ''))
  }
  return data === null ? {} : data
}

async function requireConnection(ctx) {
  const connection = await readConnection(ctx)
  if (!connection) {
    throw new ApiError(409, '尚未配置 memos 连接。请在面板中填写服务器地址和访问令牌（PAT）。')
  }
  return connection
}

function listOptions(url) {
  const limitValue = Number.parseInt(url.searchParams.get('limit') || '', 10)
  const limit = Number.isFinite(limitValue) && limitValue > 0 ? Math.min(limitValue, 100) : MEMO_PAGE_LIMIT
  const query = (url.searchParams.get('query') || '').trim()
  let filter = ''
  if (query.startsWith('#') && query.slice(1).trim()) {
    filter = '"' + escapeCelString(query.slice(1).trim()) + '" in tags'
  } else if (query) {
    filter = 'content.contains("' + escapeCelString(query) + '")'
  }
  return {
    pageSize: limit,
    pageToken: url.searchParams.get('pageToken') || '',
    // Pinned notes first, then newest: matches the web app's ordering.
    orderBy: 'pinned desc, create_time desc',
    filter,
  }
}

async function listMemos(connection, url) {
  const data = await apiRequest(connection, 'GET', '/memos', { query: listOptions(url) })
  const memos = (Array.isArray(data.memos) ? data.memos : []).map(mapMemo)
  const snippetById = new Map()
  for (const memo of memos) {
    const snippet = String(memo.snippet ?? '').trim()
    if (snippet) snippetById.set(memo.id, snippet)
  }
  // A linked memo may be outside this page (different pin/time order), so its
  // title is not in snippetById. Fetch any missing ones by id.
  const missing = new Set()
  for (const memo of memos) {
    for (const ref of memo.references || []) {
      if (snippetById.has(ref.name)) {
        if (!ref.title) ref.title = snippetById.get(ref.name)
      } else if (ref.name) {
        missing.add(ref.name)
      }
    }
  }
  if (missing.size) {
    await Promise.all([...missing].map(async (id) => {
      try {
        const other = await apiRequest(connection, 'GET', '/memos/' + encodeURIComponent(id))
        snippetById.set(id, String(other?.snippet || '').trim())
      } catch { /* keep the id as the fallback label */ }
    }))
    for (const memo of memos) {
      for (const ref of memo.references || []) {
        if (!ref.title && snippetById.has(ref.name)) ref.title = snippetById.get(ref.name)
      }
    }
  }
  return {
    memos,
    nextPageToken: typeof data.nextPageToken === 'string' ? data.nextPageToken : '',
  }
}

function readMemoFields(body) {
  const fields = {}
  if (typeof body?.content === 'string') fields.content = body.content
  if (typeof body?.space === 'string') {
    // A space is either a full resource name or empty (default / no space).
    const value = body.space.trim()
    if (value && !/^spaces\/[\w-]+$/.test(value)) throw new ApiError(400, '空间名称无效。')
    // Empty means "no space": omit the field so memos uses its default.
    if (value) fields.space = value
  }
  if (typeof body?.visibility === 'string') {
    if (!VISIBILITIES.has(body.visibility)) throw new ApiError(400, '可见性取值无效。')
    fields.visibility = body.visibility
  }
  if (typeof body?.pinned === 'boolean') fields.pinned = body.pinned
  return fields
}

async function createMemo(connection, body) {
  const fields = readMemoFields(body)
  if (typeof fields.content !== 'string' || !fields.content.trim()) {
    throw new ApiError(400, '内容不能为空。')
  }
  if (fields.visibility === 'SPACE') {
    throw new ApiError(400, 'SPACE 可见性需要在 memos 中指定空间，当前面板不支持创建 SPACE 笔记。')
  }
  const payload = {
    content: fields.content,
    visibility: fields.visibility || 'PRIVATE',
  }
  if (fields.space !== undefined) payload.space = fields.space
  if (typeof fields.pinned === 'boolean') payload.pinned = fields.pinned
  const data = await apiRequest(connection, 'POST', '/memos', { body: payload })
  let created = mapMemo(data)
  // memos v0.31 ignores pinned on CreateMemo; apply it with an explicit update.
  if (fields.pinned === true && !created.pinned && created.id) {
    try {
      const updated = await apiRequest(connection, 'PATCH', '/memos/' + encodeURIComponent(created.id), {
        query: { updateMask: 'pinned' },
        body: { pinned: true },
      })
      created = mapMemo(updated)
    } catch {
      // Keep the created memo; the panel reports that pinning did not apply.
    }
  }
  return created
}

async function updateMemo(connection, id, body) {
  const fields = readMemoFields(body)
  const maskFields = Object.keys(fields)
  if (maskFields.length === 0) throw new ApiError(400, '没有可保存的修改。')
  if (typeof fields.content === 'string' && !fields.content.trim()) {
    throw new ApiError(400, '内容不能为空。')
  }
  const data = await apiRequest(connection, 'PATCH', '/memos/' + encodeURIComponent(id), {
    query: { updateMask: maskFields.join(',') },
    body: fields,
  })
  return mapMemo(data)
}

async function getMemo(connection, id) {
  return mapMemo(await apiRequest(connection, 'GET', '/memos/' + encodeURIComponent(id)))
}

async function deleteMemo(connection, id) {
  await apiRequest(connection, 'DELETE', '/memos/' + encodeURIComponent(id))
}

/**
 * Stream one memo attachment (image or file) from the memos instance.
 * The PAT stays on the Host: the browser asks this route instead of memos.
 * @param connection - resolved server and token.
 * @param name - attachment resource name, such as `attachments/<id>`.
 * @param signal - caller cancellation.
 * @returns the upstream response, or undefined when the name is unusable.
 */
async function fetchAttachment(connection, name, signal) {
  const id = String(name || '').trim()
  if (!/^attachments\/[\w-]+$/.test(id)) return undefined
  const url = connection.serverUrl + '/file/' + id
  return await fetch(url, {
    headers: { Authorization: 'Bearer ' + connection.accessToken },
    signal,
  })
}

let lucideIconsCache
/** The lucide icon-name -> SVG-node map, read once from the bundled data file. */
async function lucideIcons() {
  if (lucideIconsCache === undefined) {
    lucideIconsCache = JSON.parse(await readFile(LUCIDE_ICONS_FILE, 'utf8'))
  }
  return lucideIconsCache
}

/** List spaces with their lucide icon resolved to SVG nodes for the client. */
async function listSpaces(connection) {
  const data = await apiRequest(connection, 'GET', '/spaces')
  const icons = await lucideIcons()
  return (Array.isArray(data?.spaces) ? data.spaces : []).map((space) => {
    const name = String(space?.name || '')
    const iconName = typeof space?.icon?.lucide === 'string' ? space.icon.lucide : ''
    return {
      name,
      id: name.startsWith('spaces/') ? name.slice('spaces/'.length) : name,
      title: typeof space?.title === 'string' ? space.title : '',
      description: typeof space?.description === 'string' ? space.description : '',
      iconName,
      // Fall back to the book icon when memos reports an unknown icon name.
      iconNodes: Array.isArray(icons[iconName]) ? icons[iconName] : (icons['book-open'] || []),
    }
  })
}

async function testConnection(ctx) {
  const connection = await readConnection(ctx)
  if (!connection) return { ok: false, message: '尚未配置服务器地址或访问令牌。' }
  let version = ''
  let reachable = false
  try {
    const response = await fetch(connection.serverUrl + '/api/v1/instance/profile', {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    reachable = true
    const profile = await response.json().catch(() => null)
    if (profile && typeof profile.version === 'string') version = profile.version
  } catch {
    // Reported by the authenticated call below.
  }
  try {
    const me = await apiRequest(connection, 'GET', '/auth/me')
    const user = me?.user && typeof me.user === 'object' ? me.user : {}
    const who = typeof user.username === 'string' && user.username
      ? user.username
      : typeof user.name === 'string' ? user.name : ''
    return {
      ok: true,
      message: '连接成功：实例版本 v' + (version || '未知') + '，令牌有效' +
        (who ? '，已认证为 ' + who : '') + '。',
    }
  } catch (error) {
    const detail = String(error instanceof Error ? error.message : error)
    return {
      ok: false,
      message: detail + (reachable
        ? '（服务器可达' + (version ? '，版本 v' + version : '') + '，问题可能在令牌或 API 路径）'
        : '（服务器不可达，请检查地址）'),
    }
  }
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'referrer-policy': 'no-referrer',
  })
  res.end(payload)
}

async function readJsonBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_JSON_BODY_BYTES) throw new ApiError(413, '请求体过大。')
    chunks.push(chunk)
  }
  if (size === 0) throw new ApiError(400, '缺少请求体。')
  let parsed
  try {
    parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new ApiError(400, '请求体不是合法的 JSON。')
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ApiError(400, '请求体必须是 JSON 对象。')
  }
  return parsed
}

function methodNotAllowed(res, method) {
  sendJson(res, 405, { error: 'Method not allowed: ' + method })
}

export function makeRoute(ctx) {
  return {
    kind: 'prefix',
    path: ROUTE_PREFIX,
    async handler(req, res) {
      const method = req.method || 'GET'
      const url = new URL(req.url || '/', 'http://localhost')
      const rest = url.pathname.slice(ROUTE_PREFIX.length) || '/'
      try {
        if (rest === '/config') {
          if (method === 'GET') {
            sendJson(res, 200, viewOf(await readConnection(ctx)))
            return
          }
          if (method === 'POST') {
            sendJson(res, 200, await saveConnection(ctx, await readJsonBody(req)))
            return
          }
          methodNotAllowed(res, method)
          return
        }
        if (rest === '/test') {
          if (method !== 'POST') {
            methodNotAllowed(res, method)
            return
          }
          sendJson(res, 200, await testConnection(ctx))
          return
        }
        if (rest === '/spaces') {
          if (method !== 'GET') {
            methodNotAllowed(res, method)
            return
          }
          sendJson(res, 200, { spaces: await listSpaces(await requireConnection(ctx)) })
          return
        }
        if (rest === '/memos') {
          if (method === 'GET') {
            sendJson(res, 200, await listMemos(await requireConnection(ctx), url))
            return
          }
          if (method === 'POST') {
            const connection = await requireConnection(ctx)
            sendJson(res, 200, await createMemo(connection, await readJsonBody(req)))
            return
          }
          methodNotAllowed(res, method)
          return
        }
        if (rest.startsWith('/attachment/') && rest.length > '/attachment/'.length) {
          if (method !== 'GET') {
            methodNotAllowed(res, method)
            return
          }
          let name
          try {
            name = decodeURIComponent(rest.slice('/attachment/'.length))
          } catch {
            throw new ApiError(400, '附件名编码无效。')
          }
          const connection = await requireConnection(ctx)
          const upstream = await fetchAttachment(connection, name)
          if (upstream === undefined) throw new ApiError(400, '附件名无效。')
          if (!upstream.ok) {
            throw new ApiError(upstream.status === 404 ? 404 : 502,
              '读取 memos 附件失败（HTTP ' + upstream.status + '）。')
          }
          const type = upstream.headers.get('content-type') || 'application/octet-stream'
          // Files are offered as downloads; images stay inline for <img>.
          const disposition = type.startsWith('image/') ? 'inline' : 'attachment'
          // An optional filename query gives downloads a human name; fall back
          // to the resource id when it is absent.
          const wanted = typeof url.searchParams.get('filename') === 'string'
            ? url.searchParams.get('filename')
            : String(name).split('/').pop()
          const safeName = String(wanted || 'attachment').replace(/["\\\r\n]/g, '') || 'attachment'
          const bytes = Buffer.from(await upstream.arrayBuffer())
          res.writeHead(200, {
            'content-type': type,
            'content-length': String(bytes.length),
            'content-disposition': disposition + '; filename*=UTF-8\'\'' + encodeURIComponent(safeName),
            'cache-control': 'private, max-age=300',
            'x-content-type-options': 'nosniff',
          })
          res.end(bytes)
          return
        }
        if (rest.startsWith('/memos/') && rest.length > '/memos/'.length) {
          let id
          try {
            id = decodeURIComponent(rest.slice('/memos/'.length))
          } catch {
            throw new ApiError(400, '笔记 id 编码无效。')
          }
          if (!id || id.includes('/')) throw new ApiError(400, '笔记 id 无效。')
          if (method === 'GET') {
            sendJson(res, 200, await getMemo(await requireConnection(ctx), id))
            return
          }
          if (method === 'PATCH') {
            const connection = await requireConnection(ctx)
            sendJson(res, 200, await updateMemo(connection, id, await readJsonBody(req)))
            return
          }
          if (method === 'DELETE') {
            await deleteMemo(await requireConnection(ctx), id)
            sendJson(res, 200, { ok: true })
            return
          }
          methodNotAllowed(res, method)
          return
        }
        sendJson(res, 404, { error: 'Not found' })
      } catch (error) {
        if (error instanceof ApiError) {
          sendJson(res, error.status, { error: error.message })
          return
        }
        ctx.logger?.warn?.(error)
        sendJson(res, 500, { error: '内部错误：' + String(error instanceof Error ? error.message : error) })
      }
    },
  }
}

/** One text content block for a tool result. */
function textBlocks(text) {
  return [{ type: 'text', text }]
}

/**
 * Flatten Markdown to readable plain text for model-facing results.
 * Keeps code-block bodies, drops syntax noise, and collapses blank runs.
 * @param source - memo body in Markdown.
 * @returns plain text with at most one blank line between blocks.
 */
function plainText(source) {
  const lines = String(source || '').replace(/\r\n?/g, '\n').split('\n')
  const out = []
  let fenced = false
  for (const line of lines) {
    const fence = /^\s*(```|~~~)/.test(line)
    if (fence) {
      fenced = !fenced
      continue
    }
    if (fenced) {
      out.push(line)
      continue
    }
    let text = line
    text = text.replace(/^\s{0,3}#{1,6}\s+/, '')
    text = text.replace(/^\s*(?:>\s?)+/, '')
    text = text.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '• ')
    text = text.replace(/^\s*(?:-\s*){3,}$/, '———')
    text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1 ($2)')
    text = text.replace(/(`{1,3})([^`]+)\1/g, '$2')
    text = text.replace(/\*\*([^*]+)\*\*/g, '$1')
    text = text.replace(/__([^_]+)__/g, '$1')
    text = text.replace(/(^|[\s(])[*_]([^*_\n]+)[*_](?=[\s.,)！？、。]|$)/g, '$1$2')
    text = text.replace(/~~([^~]+)~~/g, '$1')
    out.push(text.replace(/^[ \t]+/, '').replace(/\s+$/, ''))
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

/**
 * One-line label for a memo row: its first meaningful line, short and plain.
 * The body itself is deliberately withheld; the model asks for it explicitly.
 * @param source - memo body in Markdown.
 * @returns at most 60 characters of plain text, or an empty placeholder.
 */
function memoHeadline(source) {
  const text = plainText(source)
  const line = text.split('\n').map((entry) => entry.trim()).find((entry) => entry !== '') || ''
  const flat = line.replace(/\s+/g, ' ').trim()
  if (!flat) return '(空笔记)'
  // Link-only lines are common in bookmarks; name the host instead of a raw URL.
  const bareUrl = /^(?:https?:\/\/|www\.)\S+$/.test(flat)
  if (bareUrl) {
    try {
      return new URL(/^www\./.test(flat) ? 'https://' + flat : flat).hostname
    } catch {
      // Fall through to the text rule below for an unparsable address.
    }
  }
  return flat.length > 60 ? flat.slice(0, 60) + '…' : flat
}

/**
 * Render a memo list as compact rows for the model: id, date, and a short
 * headline only. Bodies stay out of the list so a broad listing cannot flood
 * the context; `memos_get` is the way to read one.
 * @param title - heading line for the result.
 * @param memos - mapped memo summaries.
 * @param nextPageToken - continuation token, when more pages exist.
 * @param matched - per-keyword match counts, when a multi-keyword search ran.
 * @returns the rendered text.
 */
function renderMemoList(title, memos, nextPageToken, matched) {
  if (memos.length === 0) return title + '：没有匹配的笔记。'
  const lines = memos.map((memo) => {
    const date = (memo.createTime || '').slice(0, 10)
    const tagText = memo.tags.length ? ' #' + memo.tags.join(' #') : ''
    const pin = memo.pinned ? '📌 ' : ''
    return '- [' + memo.id + '] ' + pin + date + ' ' + memoHeadline(memo.content) + tagText
  })
  const hitLine = matched && matched.length > 1
    ? '\n各关键词命中：' + matched.map((entry) => '"' + entry.keyword + '" ' + entry.count + ' 条').join('，')
    : ''
  const hintLine = memos.length > 0 ? '\n（列表只给标题；读完整正文请用 memos_get 传 id）' : ''
  const more = nextPageToken ? '\n（还有更多，传 pageToken 翻页）' : ''
  return title + '（' + memos.length + ' 条）：\n' + lines.join('\n') + hitLine + hintLine + more
}

/** memos_search — keyword and/or tag search over the user's memos. */
function memosSearchTool(ctx) {
  return {
    name: 'memos_search',
    description: '在用户的 memos（usememos 自托管笔记）中按关键词和/或标签搜索笔记。返回 id、日期和一行标题（不含正文）；要读正文再用 memos_get 传 id。一次可传多个关键词，多个关键词之间是「或」的关系，并在结果里报告每个关键词各命中多少条。用户提到「memos / 我的笔记 / 便签」并想查找内容时用这个工具，不要自己翻配置文件或手写 curl。',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '搜索关键词（匹配笔记正文）；多个关键词用空格或逗号分隔，彼此为「或」；留空则仅按 tag 过滤' },
        queries: {
          type: 'array',
          items: { type: 'string' },
          description: '可选：多个关键词数组（与 query 二选一，二者都给时合并）。适用于一次查同义词、品牌名与型号等',
        },
        tag: { type: 'string', description: '可选：按标签过滤（不带 # 前缀）' },
        limit: { type: 'number', description: '返回条数，默认 10，最大 50' },
        pageToken: { type: 'string', description: '翻页令牌：上一次返回的 nextPageToken' },
      },
      required: [],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['ok', 'message', 'count', 'memos'],
        properties: {
          ok: { type: 'boolean' },
          message: { type: 'string' },
          count: { type: 'number' },
          memos: { type: 'array' },
          nextPageToken: { type: 'string' },
          matched: { type: 'array' },
        },
      },
      render: (_args, value) => textBlocks(
        value.ok
          ? renderMemoList(
              'memos 搜索结果',
              Array.isArray(value.memos) ? value.memos : [],
              value.nextPageToken,
              Array.isArray(value.matched) ? value.matched : undefined,
            )
          : '[failed] ' + value.message,
      ),
    },
    async execute(args) {
      const keywords = []
      const push = (value) => {
        const text = String(value || '').trim()
        if (text && !keywords.includes(text)) keywords.push(text)
      }
      if (typeof args?.query === 'string') {
        for (const part of args.query.split(/[,，、\s]+/)) push(part)
      }
      if (Array.isArray(args?.queries)) {
        for (const value of args.queries) push(value)
      }
      let tag = typeof args?.tag === 'string' ? args.tag.trim().replace(/^#+/, '') : ''
      // A lone "#tag" query names a tag rather than literal content.
      if (!tag && keywords.length === 1 && keywords[0].startsWith('#') && keywords[0].slice(1).trim()) {
        tag = keywords[0].slice(1).trim()
        keywords.length = 0
      }
      if (keywords.length === 0 && !tag) {
        return { ok: false, message: 'query / queries 和 tag 至少提供一个。', count: 0, memos: [] }
      }
      try {
        const connection = await requireConnection(ctx)
        const contentParts = keywords.map((keyword) => 'content.contains("' + escapeCelString(keyword) + '")')
        let filter = contentParts.length > 1 ? '(' + contentParts.join(' || ') + ')' : contentParts[0]
        if (tag) {
          const tagPart = '"' + escapeCelString(tag) + '" in tags'
          filter = filter ? filter + ' && ' + tagPart : tagPart
        }
        const limit = Number.isFinite(Number(args?.limit)) && Number(args.limit) > 0
          ? Math.min(Math.floor(Number(args.limit)), 50)
          : 10
        const data = await apiRequest(connection, 'GET', '/memos', {
          query: {
            pageSize: limit,
            pageToken: typeof args?.pageToken === 'string' ? args.pageToken : '',
            orderBy: 'create_time desc',
            filter,
          },
        })
        const memos = (Array.isArray(data.memos) ? data.memos : []).map(mapMemo)
        // One request answered every keyword; count hits locally so no extra request is spent.
        const matched = keywords.length > 1
          ? keywords.map((keyword) => {
              const needle = keyword.toLowerCase()
              const count = memos.filter((memo) => memo.content.toLowerCase().includes(needle)).length
              return { keyword, count }
            })
          : undefined
        const result = {
          ok: true,
          message: '找到 ' + memos.length + ' 条笔记' + (keywords.length > 1 ? '（关键词：' + keywords.join('、') + '）' : ''),
          count: memos.length,
          memos,
          nextPageToken: typeof data.nextPageToken === 'string' ? data.nextPageToken : '',
        }
        // An undefined property is not lossless JSON, so omit the field instead.
        if (matched !== undefined) result.matched = matched
        return result
      } catch (error) {
        return {
          ok: false,
          message: String(error instanceof Error ? error.message : error),
          count: 0,
          memos: [],
        }
      }
    },
  }
}

/** memos_get — read one memo in full. */
function memosGetTool(ctx) {
  return {
    name: 'memos_get',
    description: '按 id 读取一条 memos 笔记的完整正文、标签、可见性和时间。搜索结果里的 id 直接传进来即可。正文默认转换成纯文本返回以省 token；需要原始 Markdown（例如要改写后写回）时把 raw 设为 true。',
    parameters: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '笔记 id（搜索结果方括号里的值，不含 memos/ 前缀）' },
        raw: { type: 'boolean', description: '为 true 时返回原始 Markdown 正文，默认返回纯文本' },
      },
      required: ['id'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['ok', 'message'],
        properties: {
          ok: { type: 'boolean' },
          message: { type: 'string' },
          memo: { type: 'object' },
        },
      },
      render: (_args, value) => textBlocks(
        value.ok
          ? String(value.message || '')
          : '[failed] ' + value.message,
      ),
    },
    async execute(args) {
      const id = typeof args?.id === 'string' ? args.id.trim() : ''
      if (!id) return { ok: false, message: 'id 不能为空。' }
      try {
        const memo = await getMemo(await requireConnection(ctx), id)
        const raw = args?.raw === true
        const header = [
          'id: ' + memo.id,
          '创建: ' + (memo.createTime || ''),
          '更新: ' + (memo.updateTime || ''),
          '可见性: ' + memo.visibility,
          memo.pinned ? '已置顶' : '',
          memo.tags.length ? '标签: #' + memo.tags.join(' #') : '',
        ].filter(Boolean).join('\n')
        return {
          ok: true,
          message: header + '\n\n' + (raw ? memo.content : plainText(memo.content)),
          memo,
        }
      } catch (error) {
        return { ok: false, message: String(error instanceof Error ? error.message : error) }
      }
    },
  }
}

/** memos_list — browse recent memos with pagination. */
function memosListTool(ctx) {
  return {
    name: 'memos_list',
    description: '按时间倒序列出最近修改的 memos 笔记，支持分页。只返回 id、日期和一行标题（不含正文），避免把大量笔记内容灌进上下文；需要正文时用 memos_get 传 id。默认 20 条，最大 100。',
    parameters: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: '返回条数，默认 10，最大 100' },
        pageToken: { type: 'string', description: '翻页令牌：上一次返回的 nextPageToken' },
      },
      required: [],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['ok', 'message', 'count', 'memos'],
        properties: {
          ok: { type: 'boolean' },
          message: { type: 'string' },
          count: { type: 'number' },
          memos: { type: 'array' },
          nextPageToken: { type: 'string' },
        },
      },
      render: (_args, value) => textBlocks(
        value.ok
          ? renderMemoList('memos 最近笔记', Array.isArray(value.memos) ? value.memos : [], value.nextPageToken)
          : '[failed] ' + value.message,
      ),
    },
    async execute(args) {
      try {
        const connection = await requireConnection(ctx)
        const limit = Number.isFinite(Number(args?.limit)) && Number(args.limit) > 0
          ? Math.min(Math.floor(Number(args.limit)), 100)
          : 10
        const data = await apiRequest(connection, 'GET', '/memos', {
          query: {
            pageSize: limit,
            pageToken: typeof args?.pageToken === 'string' ? args.pageToken : '',
            orderBy: 'update_time desc',
          },
        })
        const memos = (Array.isArray(data.memos) ? data.memos : []).map(mapMemo)
        return {
          ok: true,
          message: '返回 ' + memos.length + ' 条笔记',
          count: memos.length,
          memos,
          nextPageToken: typeof data.nextPageToken === 'string' ? data.nextPageToken : '',
        }
      } catch (error) {
        return {
          ok: false,
          message: String(error instanceof Error ? error.message : error),
          count: 0,
          memos: [],
        }
      }
    },
  }
}

/** Render one saved memo as the confirmation line a write tool returns. */
function renderSavedMemo(verb, memo) {
  return [
    verb + '成功。',
    'id: ' + memo.id,
    '创建: ' + (memo.createTime || ''),
    '更新: ' + (memo.updateTime || ''),
    '可见性: ' + memo.visibility,
    memo.pinned ? '已置顶' : '',
    memo.tags.length ? '标签: #' + memo.tags.join(' #') : '',
  ].filter(Boolean).join('\n')
}

/** memos_create — write a new memo. */
function memosCreateTool(ctx) {
  return {
    name: 'memos_create',
    description: '在用户的 memos 中新建一条笔记。用户说「帮我记一条 / 记到 memos / 保存成便签」时用这个工具。内容支持 Markdown。默认可见性为私密；用户明确要求公开时才传 PUBLIC。',
    parameters: {
      type: 'object',
      properties: {
        content: { type: 'string', description: '笔记正文，支持 Markdown（标题、列表、代码块、链接等）' },
        visibility: {
          type: 'string',
          enum: ['PRIVATE', 'PROTECTED', 'PUBLIC'],
          description: '可见性：PRIVATE 仅自己（默认）、PROTECTED 登录用户可见、PUBLIC 所有人可见',
        },
        pinned: { type: 'boolean', description: '是否置顶，默认否' },
      },
      required: ['content'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['ok', 'message'],
        properties: {
          ok: { type: 'boolean' },
          message: { type: 'string' },
          memo: { type: 'object' },
        },
      },
      render: (_args, value) => textBlocks(
        value.ok ? String(value.message || '') : '[failed] ' + value.message,
      ),
    },
    async execute(args) {
      const content = typeof args?.content === 'string' ? args.content : ''
      if (!content.trim()) return { ok: false, message: '内容不能为空。' }
      try {
        const connection = await requireConnection(ctx)
        const memo = await createMemo(connection, {
          content,
          visibility: typeof args?.visibility === 'string' ? args.visibility : undefined,
          pinned: args?.pinned === true,
        })
        const pinNote = args?.pinned === true && !memo.pinned ? '\n（注意：置顶未生效）' : ''
        return { ok: true, message: renderSavedMemo('新建', memo) + pinNote, memo }
      } catch (error) {
        return { ok: false, message: String(error instanceof Error ? error.message : error) }
      }
    },
  }
}

/** memos_update — change an existing memo's content, visibility, or pin. */
function memosUpdateTool(ctx) {
  return {
    name: 'memos_update',
    description: '修改一条已有 memos 笔记的内容、可见性或置顶状态（只传要改的字段，未传的保持不变）。改正文前先用 memos_get(raw: true) 读原始 Markdown，避免把格式改坏。',
    parameters: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '笔记 id（不含 memos/ 前缀）' },
        content: { type: 'string', description: '新的完整正文（覆盖原正文，不是追加）' },
        visibility: {
          type: 'string',
          enum: ['PRIVATE', 'PROTECTED', 'PUBLIC'],
          description: '新的可见性',
        },
        pinned: { type: 'boolean', description: '新的置顶状态' },
      },
      required: ['id'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['ok', 'message'],
        properties: {
          ok: { type: 'boolean' },
          message: { type: 'string' },
          memo: { type: 'object' },
        },
      },
      render: (_args, value) => textBlocks(
        value.ok ? String(value.message || '') : '[failed] ' + value.message,
      ),
    },
    async execute(args) {
      const id = typeof args?.id === 'string' ? args.id.trim() : ''
      if (!id) return { ok: false, message: 'id 不能为空。' }
      const patch = {}
      if (typeof args?.content === 'string') patch.content = args.content
      if (typeof args?.visibility === 'string') patch.visibility = args.visibility
      if (typeof args?.pinned === 'boolean') patch.pinned = args.pinned
      if (Object.keys(patch).length === 0) {
        return { ok: false, message: '至少提供 content / visibility / pinned 之一。' }
      }
      try {
        const memo = await updateMemo(await requireConnection(ctx), id, patch)
        return { ok: true, message: renderSavedMemo('修改', memo), memo }
      } catch (error) {
        return { ok: false, message: String(error instanceof Error ? error.message : error) }
      }
    },
  }
}

/** memos_delete — remove one memo, guarded by an explicit confirmation flag. */
function memosDeleteTool(ctx) {
  return {
    name: 'memos_delete',
    description: '删除一条 memos 笔记。删除不可恢复，因此必须先把要删的笔记内容展示给用户并得到明确同意，然后才传 confirm: true 调用；未带 confirm 时本工具只返回预览，不会删除。',
    parameters: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '笔记 id（不含 memos/ 前缀）' },
        confirm: {
          type: 'boolean',
          description: '确认删除。用户明确同意删除后才传 true；否则省略，工具只返回将被删除的内容预览',
        },
      },
      required: ['id'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['ok', 'message'],
        properties: {
          ok: { type: 'boolean' },
          deleted: { type: 'boolean' },
          message: { type: 'string' },
        },
      },
      render: (_args, value) => textBlocks(
        value.ok ? String(value.message || '') : '[failed] ' + value.message,
      ),
    },
    async execute(args) {
      const id = typeof args?.id === 'string' ? args.id.trim() : ''
      if (!id) return { ok: false, message: 'id 不能为空。' }
      try {
        const connection = await requireConnection(ctx)
        if (args?.confirm !== true) {
          const memo = await getMemo(connection, id)
          return {
            ok: true,
            deleted: false,
            message: [
              '未删除（缺少 confirm: true）。将要删除的笔记：',
              'id: ' + memo.id,
              '创建: ' + (memo.createTime || ''),
              '可见性: ' + memo.visibility,
              '',
              plainText(memo.content).slice(0, 500),
              '',
              '请先向用户确认，得到同意后再带 confirm: true 重新调用。',
            ].join('\n'),
          }
        }
        await deleteMemo(connection, id)
        return { ok: true, deleted: true, message: '已删除笔记 ' + id + '。' }
      } catch (error) {
        return { ok: false, message: String(error instanceof Error ? error.message : error) }
      }
    },
  }
}

/** memos_status — report whether the connection is configured, without the token. */
function memosStatusTool(ctx) {
  return {
    name: 'memos_status',
    description: '查看 memos 连接状态（是否已配置、服务器地址、令牌掩码）。不回显完整令牌。未配置时提示去 设置 → Memos 填写。',
    parameters: { type: 'object', properties: {}, required: [] },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['configured', 'serverUrl', 'masked', 'source'],
        properties: {
          configured: { type: 'boolean' },
          serverUrl: { type: 'string' },
          masked: { type: 'string' },
          source: { type: 'string' },
        },
      },
      render: (_args, value) => textBlocks(
        value.configured
          ? 'memos 已配置：' + value.serverUrl + '（令牌 ' + value.masked + '，来源 ' + value.source + '）'
          : 'memos 尚未配置。请在 DSH 设置 → Memos 中填写服务器地址和访问令牌。',
      ),
    },
    async execute() {
      const connection = await readConnection(ctx)
      return viewOf(connection)
    },
  }
}

export function apply(ctx) {
  ctx.effect(() => ctx.webServer.register(makeRoute(ctx)), 'dsh-memos-tab: routes')
  ctx.effect(() => {
    const tools = [
      memosSearchTool(ctx),
      memosGetTool(ctx),
      memosListTool(ctx),
      memosCreateTool(ctx),
      memosUpdateTool(ctx),
      memosDeleteTool(ctx),
      memosStatusTool(ctx),
    ]
    const disposers = tools.map((tool) => ctx.tools.register(tool))
    return () => {
      for (const dispose of disposers) dispose()
    }
  }, 'dsh-memos-tab: agent tools')
}

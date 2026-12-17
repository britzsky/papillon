import { buildApiUrl } from '../config/api'

/**
 * 콘텐츠 게시판(2026-12-16): 본사가 메뉴 개발 영상 + 레시피 PDF를 올리고, 본사·현장이 본다(현장은 보기·PDF 내려받기만).
 * 파일 올리기: ① upload-url로 저장 경로·올릴 주소 받기 → ② 그 주소로 파일 PUT(운영은 S3로 바로, 로컬은 서버) → ③ 등록·수정에 경로를 넣는다.
 * 작성자(user_id)·등록일(reg_dt)·수정일(mod_dt)은 서버가 로그인 세션으로 채운다.
 * 2026-12-17: 게시물마다 영상 또는 레시피 PDF 하나(content_kind). 열람·재생·내려받기 기록과 좋아요, 본사 통계.
 */
export type ContentKind = 'VIDEO' | 'PDF'

export type ContentItem = {
  content_id: number
  title: string
  content: string
  content_kind: ContentKind
  video_name: string
  video_size: number | null
  pdf_name: string | null
  pdf_size: number | null
  has_pdf: boolean
  user_id: string
  reg_dt: string
  mod_dt: string | null
  view_count: number
  play_count: number
  download_count: number
  like_count: number
  liked: boolean
}

export type UploadedFile = { path: string; name: string }
export type FileKind = 'VIDEO' | 'PDF'

async function readJson<T>(response: Response, fallback: string): Promise<T> {
  const text = await response.text()
  let body: unknown = null
  try { body = text ? JSON.parse(text) : null } catch { body = null }
  if (!response.ok) throw new Error((body as { message?: string } | null)?.message || fallback)
  return body as T
}

function normalize(row: Record<string, unknown>): ContentItem {
  const num = (value: unknown) => (value === null || value === undefined || value === '' ? null : Number(value))
  return {
    content_id: Number(row.content_id),
    title: String(row.title ?? ''),
    content: String(row.content ?? ''),
    content_kind: row.content_kind === 'PDF' ? 'PDF' : 'VIDEO',
    video_name: String(row.video_name ?? ''),
    video_size: num(row.video_size),
    pdf_name: row.pdf_name ? String(row.pdf_name) : null,
    pdf_size: num(row.pdf_size),
    has_pdf: row.has_pdf === 'Y' || row.has_pdf === true,
    user_id: String(row.user_id ?? ''),
    reg_dt: String(row.reg_dt ?? ''),
    mod_dt: row.mod_dt ? String(row.mod_dt) : null,
    view_count: Number(row.view_count ?? 0),
    play_count: Number(row.play_count ?? 0),
    download_count: Number(row.download_count ?? 0),
    like_count: Number(row.like_count ?? 0),
    liked: row.liked === 'Y' || row.liked === true,
  }
}

export async function getContents(): Promise<ContentItem[]> {
  const rows = await readJson<Array<Record<string, unknown>>>(await fetch(buildApiUrl('/v2/contents')), '콘텐츠 목록을 불러오지 못했습니다.')
  return (Array.isArray(rows) ? rows : []).map(normalize)
}

/** 서버가 준 주소가 '/v2/...'(로컬 저장)면 API 주소로, S3 주소면 그대로 */
const absolute = (url: string) => (url.startsWith('/') ? buildApiUrl(url) : url)

/** 영상 재생 주소(운영: 몇 시간 동안 쓸 수 있는 S3 주소) */
export async function getVideoUrl(contentId: number): Promise<string> {
  const body = await readJson<{ url: string }>(await fetch(buildApiUrl(`/v2/contents/${contentId}/video-url`)), '영상을 불러오지 못했습니다.')
  return absolute(body.url)
}

/** 레시피 PDF 내려받기: 받은 주소로 이동하면 브라우저가 파일로 저장한다(서버·S3가 attachment로 준다) */
export async function downloadRecipePdf(contentId: number): Promise<void> {
  const body = await readJson<{ url: string; file_name?: string }>(await fetch(buildApiUrl(`/v2/contents/${contentId}/pdf-url`)), '레시피 PDF를 내려받지 못했습니다.')
  const link = document.createElement('a')
  link.href = absolute(body.url)
  link.download = body.file_name ?? ''
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
}

/**
 * 레시피 PDF를 화면에서 보려고 내용을 받는다(2026-12-17). 보기 주소는 inline이라 다운로드 횟수에 들어가지 않는다.
 * 운영은 S3 주소를 화면 스크립트가 읽으므로 버킷 CORS에 GET이 있어야 한다(없으면 이 단계에서 실패 → '다운받기'는 그대로 됨).
 */
export async function loadContentPdf(contentId: number): Promise<Uint8Array> {
  const body = await readJson<{ url: string }>(await fetch(buildApiUrl(`/v2/contents/${contentId}/pdf-view-url`)), '레시피 PDF를 불러오지 못했습니다.')
  const response = await fetch(absolute(body.url))
  if (!response.ok) throw new Error(`레시피 PDF를 불러오지 못했습니다(${response.status}).`)
  return new Uint8Array(await response.arrayBuffer())
}

/** 파일 하나 올리기(진행률 0~100). 끝나면 저장 경로를 돌려준다 — 등록·수정 요청에 넣는다 */
export async function uploadContentFile(kind: FileKind, file: File, onProgress: (percent: number) => void): Promise<UploadedFile> {
  const ticket = await readJson<{ path: string; upload_url: string; content_type: string; direct: boolean }>(
    await fetch(buildApiUrl('/v2/contents/upload-url'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, file_name: file.name, content_type: file.type, size: file.size }),
    }),
    '파일을 올릴 준비를 하지 못했습니다.',
  )
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', absolute(ticket.upload_url))
    // S3 주소는 서명할 때 정한 Content-Type과 같아야 받아 준다
    xhr.setRequestHeader('Content-Type', ticket.content_type)
    if (!ticket.direct) {
      // 로컬 저장(서버로 올림): 로그인 세션·업무 요청 표시(fetch 래퍼가 XHR에는 붙이지 않는다)
      xhr.withCredentials = true
      xhr.setRequestHeader('X-Workspace-Request', '1')
    }
    xhr.upload.onprogress = event => { if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100)) }
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`파일을 올리지 못했습니다(${xhr.status}). 다시 시도해 주세요.`)))
    xhr.onerror = () => reject(new Error('파일을 올리지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.'))
    xhr.send(file)
  })
  onProgress(100)
  return { path: ticket.path, name: file.name }
}

export type ContentInput = {
  content_kind?: ContentKind
  title: string
  content: string
  video?: UploadedFile | null
  pdf?: UploadedFile | null
  remove_pdf?: boolean
}

function payload(input: ContentInput) {
  return {
    content_kind: input.content_kind ?? null,
    title: input.title,
    content: input.content,
    video_path: input.video?.path ?? null,
    video_name: input.video?.name ?? null,
    pdf_path: input.pdf?.path ?? null,
    pdf_name: input.pdf?.name ?? null,
    remove_pdf: Boolean(input.remove_pdf),
  }
}

const send = (method: string, path: string, body: object | null, fallback: string) =>
  fetch(buildApiUrl(path), { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined })
    .then(response => readJson<{ message?: string; content_id?: number }>(response, fallback))

export const createContent = (input: ContentInput) => send('POST', '/v2/contents', payload(input), '콘텐츠를 등록하지 못했습니다.')
export const updateContent = (contentId: number, input: ContentInput) =>
  send('PUT', `/v2/contents/${contentId}`, payload(input), '콘텐츠를 수정하지 못했습니다.')
export const deleteContent = (contentId: number) => send('DELETE', `/v2/contents/${contentId}`, null, '콘텐츠를 삭제하지 못했습니다.')

/** 1536000 → '1.5MB' */
export function formatBytes(bytes: number | null) {
  if (bytes === null || !Number.isFinite(bytes)) return ''
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)}GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)}MB`
  return `${Math.max(1, Math.round(bytes / 1024))}KB`
}

// ---- 기록·좋아요·통계(2026-12-17) ----

/** 열람(VIEW)·영상 재생(PLAY) 기록. 같은 사람이 짧은 시간에 다시 하면 서버가 세지 않는다. 실패해도 보기는 그대로(조용히 무시) */
export function recordContentEvent(contentId: number, type: 'VIEW' | 'PLAY') {
  return fetch(buildApiUrl(`/v2/contents/${contentId}/events`), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type }),
  }).then(response => readJson<{ recorded?: boolean }>(response, '기록하지 못했습니다.')).catch(() => null)
}

/** 좋아요 누르기·취소 → 지금 상태와 좋아요 수 */
export async function setContentLike(contentId: number, liked: boolean): Promise<{ liked: boolean; like_count: number }> {
  const body = await readJson<{ liked: boolean; like_count: number }>(await fetch(buildApiUrl(`/v2/contents/${contentId}/like`), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ liked }),
  }), '좋아요를 저장하지 못했습니다.')
  return { liked: Boolean(body.liked), like_count: Number(body.like_count ?? 0) }
}

export type StatsQuery = { from: string; to: string; includeHq: boolean }

export type ContentStatsRow = {
  content_id: number
  title: string
  content_kind: ContentKind
  user_id: string
  reg_dt: string
  view_count: number
  viewer_count: number
  play_count: number
  player_count: number
  download_count: number
  downloader_count: number
  site_count: number
  like_count: number
}

export type ContentStats = {
  from: string
  to: string
  summary: { view_count: number; play_count: number; download_count: number; like_count: number; user_count: number; site_count: number }
  items: ContentStatsRow[]
}

export type ContentSiteStatsRow = {
  account_id: string | null
  account_name: string
  hq: boolean
  view_count: number
  play_count: number
  download_count: number
  user_count: number
  last_dt: string
}

const query = (q: StatsQuery) => new URLSearchParams({ ...(q.from ? { from: q.from } : {}), ...(q.to ? { to: q.to } : {}), include_hq: String(q.includeHq) }).toString()
const n = (value: unknown) => Number(value ?? 0) || 0

/** 본사 통계: 기간 합계 + 콘텐츠별 열람·재생·내려받기(횟수·사람 수)·사업장 수·좋아요 */
export async function getContentStats(q: StatsQuery): Promise<ContentStats> {
  const body = await readJson<{ from: string; to: string; summary: Record<string, unknown> | null; items: Array<Record<string, unknown>> }>(
    await fetch(buildApiUrl(`/v2/contents/stats?${query(q)}`)), '콘텐츠 통계를 불러오지 못했습니다.')
  const s = body.summary ?? {}
  return {
    from: body.from, to: body.to,
    summary: { view_count: n(s.view_count), play_count: n(s.play_count), download_count: n(s.download_count), like_count: n(s.like_count), user_count: n(s.user_count), site_count: n(s.site_count) },
    items: (body.items ?? []).map(row => ({
      content_id: n(row.content_id), title: String(row.title ?? ''), content_kind: row.content_kind === 'PDF' ? 'PDF' : 'VIDEO',
      user_id: String(row.user_id ?? ''), reg_dt: String(row.reg_dt ?? ''),
      view_count: n(row.view_count), viewer_count: n(row.viewer_count), play_count: n(row.play_count), player_count: n(row.player_count),
      download_count: n(row.download_count), downloader_count: n(row.downloader_count), site_count: n(row.site_count), like_count: n(row.like_count),
    })),
  }
}

/** 한 콘텐츠를 사업장별로(본사 사용자는 '본사' 한 줄) */
export async function getContentSiteStats(contentId: number, q: StatsQuery): Promise<ContentSiteStatsRow[]> {
  const body = await readJson<{ sites: Array<Record<string, unknown>> }>(
    await fetch(buildApiUrl(`/v2/contents/${contentId}/stats?${query(q)}`)), '사업장별 통계를 불러오지 못했습니다.')
  return (body.sites ?? []).map(row => ({
    account_id: row.account_id ? String(row.account_id) : null,
    account_name: row.account_id ? String(row.account_name ?? row.account_id) : '본사',
    hq: row.hq_yn === 'Y' || !row.account_id,
    view_count: n(row.view_count), play_count: n(row.play_count), download_count: n(row.download_count),
    user_count: n(row.user_count), last_dt: String(row.last_dt ?? ''),
  }))
}

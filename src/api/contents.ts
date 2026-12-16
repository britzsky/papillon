import { buildApiUrl } from '../config/api'

/**
 * 콘텐츠 게시판(2026-12-16): 본사가 메뉴 개발 영상 + 레시피 PDF를 올리고, 본사·현장이 본다(현장은 보기·PDF 내려받기만).
 * 파일 올리기: ① upload-url로 저장 경로·올릴 주소 받기 → ② 그 주소로 파일 PUT(운영은 S3로 바로, 로컬은 서버) → ③ 등록·수정에 경로를 넣는다.
 * 작성자(user_id)·등록일(reg_dt)·수정일(mod_dt)은 서버가 로그인 세션으로 채운다.
 */
export type ContentItem = {
  content_id: number
  title: string
  content: string
  video_name: string
  video_size: number | null
  pdf_name: string | null
  pdf_size: number | null
  has_pdf: boolean
  user_id: string
  reg_dt: string
  mod_dt: string | null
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
    video_name: String(row.video_name ?? ''),
    video_size: num(row.video_size),
    pdf_name: row.pdf_name ? String(row.pdf_name) : null,
    pdf_size: num(row.pdf_size),
    has_pdf: row.has_pdf === 'Y' || row.has_pdf === true,
    user_id: String(row.user_id ?? ''),
    reg_dt: String(row.reg_dt ?? ''),
    mod_dt: row.mod_dt ? String(row.mod_dt) : null,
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
  title: string
  content: string
  video?: UploadedFile | null
  pdf?: UploadedFile | null
  remove_pdf?: boolean
}

function payload(input: ContentInput) {
  return {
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

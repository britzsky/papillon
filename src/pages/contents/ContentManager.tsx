import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import TopMenuLayout from '../../components/TopMenuLayout'
import {
  createContent, deleteContent, formatBytes, getContents, updateContent, uploadContentFile,
  type ContentItem, type UploadedFile,
} from '../../api/contents'
import { confirmDialog } from '../../utils/dialog'
import './Contents.css'

const VIDEO_ACCEPT = '.mp4,.mov,.m4v,.webm,video/mp4,video/quicktime,video/webm'
const MAX_VIDEO = 5 * 1024 ** 3
const MAX_PDF = 100 * 1024 ** 2

type Progress = { label: string; percent: number } | null

/**
 * 콘텐츠 관리(2026-12-16, 본사 전용): 메뉴 개발 영상 + 레시피 PDF 등록·수정·삭제.
 * 저장을 누르면 고른 파일을 먼저 올리고(진행률 표시, 영상은 S3로 바로) 다 올라가면 제목·내용과 함께 등록한다.
 * 작성자는 로그인한 사용자, 등록일·수정일은 서버가 기록한다.
 */
export default function ContentManager() {
  const [items, setItems] = useState<ContentItem[]>([])
  const [revision, setRevision] = useState(0)
  const [editing, setEditing] = useState<ContentItem | null>(null)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [video, setVideo] = useState<File | null>(null)
  const [pdf, setPdf] = useState<File | null>(null)
  const [removePdf, setRemovePdf] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<Progress>(null)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const videoInput = useRef<HTMLInputElement>(null)
  const pdfInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let alive = true
    getContents().then(rows => { if (alive) setItems(rows) })
      .catch(e => { if (alive) { setFailed(true); setMessage(e instanceof Error ? e.message : '콘텐츠 목록을 불러오지 못했습니다.') } })
    return () => { alive = false }
  }, [revision])

  // 올리는 중에 창을 닫거나 새로고침하면 묻는다
  useEffect(() => {
    if (!busy) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [busy])

  const reset = () => {
    setEditing(null); setTitle(''); setContent(''); setVideo(null); setPdf(null); setRemovePdf(false)
    if (videoInput.current) videoInput.current.value = ''
    if (pdfInput.current) pdfInput.current.value = ''
  }

  const startEdit = (item: ContentItem) => {
    reset()
    setEditing(item); setTitle(item.title); setContent(item.content); setMessage('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const pickVideo = (file: File | null) => {
    if (file && file.size > MAX_VIDEO) { setFailed(true); setMessage('영상은 5GB까지 올릴 수 있습니다.'); if (videoInput.current) videoInput.current.value = ''; return }
    setVideo(file)
  }
  const pickPdf = (file: File | null) => {
    if (file && !/\.pdf$/i.test(file.name)) { setFailed(true); setMessage('레시피는 PDF 파일만 올릴 수 있습니다.'); if (pdfInput.current) pdfInput.current.value = ''; return }
    if (file && file.size > MAX_PDF) { setFailed(true); setMessage('PDF는 100MB까지 올릴 수 있습니다.'); if (pdfInput.current) pdfInput.current.value = ''; return }
    setPdf(file); if (file) setRemovePdf(false)
  }

  const save = async () => {
    if (!title.trim()) { setFailed(true); setMessage('제목을 입력해 주세요.'); return }
    if (!editing && !video) { setFailed(true); setMessage('영상 파일을 골라 주세요.'); return }
    setBusy(true); setMessage('')
    try {
      let uploadedVideo: UploadedFile | null = null
      let uploadedPdf: UploadedFile | null = null
      if (video) uploadedVideo = await uploadContentFile('VIDEO', video, percent => setProgress({ label: `영상 올리는 중 (${formatBytes(video.size)})`, percent }))
      if (pdf) uploadedPdf = await uploadContentFile('PDF', pdf, percent => setProgress({ label: '레시피 PDF 올리는 중', percent }))
      setProgress({ label: '저장하는 중', percent: 100 })
      const input = { title: title.trim(), content, video: uploadedVideo, pdf: uploadedPdf, remove_pdf: removePdf && !pdf }
      if (editing) await updateContent(editing.content_id, input)
      else await createContent(input)
      setFailed(false); setMessage(editing ? `'${title.trim()}' 수정했습니다.` : `'${title.trim()}' 등록했습니다. 현장 '콘텐츠 보기'에 바로 보입니다.`)
      reset(); setRevision(value => value + 1)
    } catch (e) {
      setFailed(true); setMessage(e instanceof Error ? e.message : '저장하지 못했습니다.')
    } finally {
      setBusy(false); setProgress(null)
    }
  }

  const remove = async (item: ContentItem) => {
    if (!(await confirmDialog(`'${item.title}'을(를) 삭제할까요? 현장 '콘텐츠 보기'에서도 사라집니다.`, { title: '콘텐츠 삭제', confirmText: '삭제', danger: true }))) return
    setBusy(true); setMessage('')
    try {
      await deleteContent(item.content_id)
      if (editing?.content_id === item.content_id) reset()
      setFailed(false); setMessage(`'${item.title}' 삭제했습니다.`); setRevision(value => value + 1)
    } catch (e) {
      setFailed(true); setMessage(e instanceof Error ? e.message : '삭제하지 못했습니다.')
    } finally { setBusy(false) }
  }

  return <div className="contents-page"><TopMenuLayout title="콘텐츠 관리">
    <div className="rd rd-page rd-contents">
      <h1 className="rd-sr-only">콘텐츠 관리</h1>
      {message ? <p className={`contents__msg${failed ? ' is-error' : ''}`} role="status">{message}</p> : null}

      <section className="rd-card rd-page__box contents__form-card">
        <div className="contents__list-head">
          <h2 className="rd-h2">{editing ? `콘텐츠 수정 — ${editing.title}` : '새 콘텐츠 등록'}</h2>
          {editing ? <button type="button" className="rd-btn" disabled={busy} onClick={reset}>수정 취소</button> : null}
        </div>
        <form className="contents__form" onSubmit={event => { event.preventDefault(); void save() }}>
          <label className="contents__field">
            <span>제목</span>
            <input className="rd-input" maxLength={200} value={title} disabled={busy} onChange={e => setTitle(e.target.value)} placeholder="예: 2026 겨울 신메뉴 — 김치찜" />
          </label>
          <label className="contents__field">
            <span>내용</span>
            <textarea className="rd-input" rows={5} value={content} disabled={busy} onChange={e => setContent(e.target.value)} placeholder="메뉴 설명, 조리 포인트 등" />
          </label>
          <div className="contents__field">
            <span>영상{editing ? '' : ' (필수)'}</span>
            <div className="contents__file">
              <input ref={videoInput} type="file" accept={VIDEO_ACCEPT} disabled={busy} aria-label="영상 파일" onChange={e => pickVideo(e.target.files?.[0] ?? null)} />
              <span className="rd-muted rd-fs-sm">
                {video ? `${video.name} · ${formatBytes(video.size)}`
                  : editing ? `지금 영상: ${editing.video_name} · ${formatBytes(editing.video_size)} (바꿀 때만 고르세요)`
                  : 'mp4(H.264) 권장 · 5GB까지'}
              </span>
            </div>
          </div>
          <div className="contents__field">
            <span>레시피 PDF</span>
            <div className="contents__file">
              <input ref={pdfInput} type="file" accept=".pdf,application/pdf" disabled={busy} aria-label="레시피 PDF 파일" onChange={e => pickPdf(e.target.files?.[0] ?? null)} />
              <span className="rd-muted rd-fs-sm">
                {pdf ? `${pdf.name} · ${formatBytes(pdf.size)}`
                  : editing?.has_pdf ? `지금 PDF: ${editing.pdf_name} · ${formatBytes(editing.pdf_size)}`
                  : '현장이 \'레시피 다운받기\'로 받는 파일 · 100MB까지'}
              </span>
              {editing?.has_pdf && !pdf
                ? <label className="contents__check"><input type="checkbox" checked={removePdf} disabled={busy} onChange={e => setRemovePdf(e.target.checked)} />PDF 빼기</label>
                : null}
            </div>
          </div>
          {progress ? <div className="contents__progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent} aria-label={progress.label}>
            <div className="contents__progress-bar" style={{ width: `${progress.percent}%` }} />
            <span>{progress.label} {progress.percent}%</span>
          </div> : null}
          <div className="contents__actions">
            <button type="submit" className="rd-btn is-primary" disabled={busy}>{busy ? '저장하는 중…' : editing ? '수정 저장' : '등록'}</button>
            {busy ? <span className="rd-muted rd-fs-sm">올리는 동안 이 화면을 닫지 마세요.</span> : null}
          </div>
        </form>
      </section>

      <section className="rd-card rd-page__main">
        <div className="contents__list-head">
          <h2 className="rd-h2">등록된 콘텐츠 {items.length}개</h2>
          <Link className="rd-btn" to="/contents">콘텐츠 보기로</Link>
        </div>
        <div className="rd-page__scroll" tabIndex={0} role="region" aria-label="등록된 콘텐츠">
          <table className="rd-table contents__table">
            <thead><tr><th>제목</th><th>작성자</th><th>등록일</th><th>수정일</th><th>영상</th><th>레시피 PDF</th><th aria-label="관리" /></tr></thead>
            <tbody>
              {items.length === 0 ? <tr><td colSpan={7} className="rd-muted">아직 등록한 콘텐츠가 없습니다.</td></tr> : items.map(item => (
                <tr key={item.content_id} className={editing?.content_id === item.content_id ? 'is-editing' : ''}>
                  <td><Link to={`/contents?id=${item.content_id}`}>{item.title}</Link></td>
                  <td>{item.user_id}</td>
                  <td>{item.reg_dt.slice(0, 16)}</td>
                  <td>{item.mod_dt ? item.mod_dt.slice(0, 16) : '-'}</td>
                  <td className="rd-fs-sm">{item.video_name}<br /><span className="rd-muted">{formatBytes(item.video_size)}</span></td>
                  <td className="rd-fs-sm">{item.has_pdf ? <>{item.pdf_name}<br /><span className="rd-muted">{formatBytes(item.pdf_size)}</span></> : <span className="rd-muted">없음</span>}</td>
                  <td className="contents__row-actions">
                    <button type="button" className="rd-btn" disabled={busy} onClick={() => startEdit(item)}>수정</button>
                    <button type="button" className="rd-btn is-danger" disabled={busy} onClick={() => remove(item)}>삭제</button>
                  </td>
                </tr>))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  </TopMenuLayout></div>
}

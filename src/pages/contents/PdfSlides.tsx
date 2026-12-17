import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { GlobalWorkerOptions, getDocument, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist'
import { loadContentPdf } from '../../api/contents'

GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()

/** 점(•)으로 쪽을 보여 주는 최대 쪽 수. 넘으면 '3 / 24'만 */
const MAX_DOTS = 15
/** 이만큼(px) 옆으로 밀면 다음·이전 쪽 */
const SWIPE = 50

const Arrow = ({ left }: { left?: boolean }) => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={left ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} /></svg>
const Expand = () => <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>

/**
 * 레시피 PDF 쪽 넘겨 보기(2026-12-17 사용자 요청: 몇 장인지 보이고 옆으로 슬라이드처럼).
 * pdf.js로 한 쪽씩 화면 폭에 맞춰 그린다. 좌우 버튼·키보드 ←→·손가락으로 밀기·아래 점으로 이동, 전체 화면.
 */
export default function PdfSlides({ contentId, fileName }: { contentId: number; fileName: string }) {
  const [loaded, setLoaded] = useState<{ id: number; doc: PDFDocumentProxy | null; error: string } | null>(null)
  const [page, setPage] = useState({ id: contentId, no: 1 })
  const [width, setWidth] = useState(0)
  const [full, setFull] = useState(false)
  const frame = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const swipe = useRef<{ x: number; y: number } | null>(null)

  const doc = loaded?.id === contentId ? loaded.doc : null
  const error = loaded?.id === contentId ? loaded.error : ''
  const total = doc?.numPages ?? 0
  const no = page.id === contentId ? Math.min(page.no, Math.max(1, total)) : 1
  const go = (next: number) => { if (total) setPage({ id: contentId, no: Math.min(total, Math.max(1, next)) }) }

  useEffect(() => {
    let alive = true
    let opened: PDFDocumentProxy | null = null
    loadContentPdf(contentId)
      .then(data => getDocument({ data }).promise)
      .then(pdf => { opened = pdf; if (alive) setLoaded({ id: contentId, doc: pdf, error: '' }); else void pdf.destroy() })
      .catch(e => {
        if (!alive) return
        const message = e instanceof TypeError ? '레시피 PDF를 불러오지 못했습니다. 아래 \'레시피 다운받기\'로 받아 보세요.' : e instanceof Error ? e.message : '레시피 PDF를 열지 못했습니다.'
        setLoaded({ id: contentId, doc: null, error: message })
      })
    return () => { alive = false; void opened?.destroy() }
  }, [contentId])

  // 화면 폭이 바뀌면 다시 그린다(전체 화면 포함)
  useEffect(() => {
    const element = stage.current
    if (!element) return
    const observer = new ResizeObserver(entries => setWidth(Math.floor(entries[0].contentRect.width)))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === frame.current)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  useEffect(() => {
    if (!doc || !width || !canvas.current) return
    let cancelled = false
    let task: RenderTask | null = null
    doc.getPage(no).then(pdfPage => {
      const target = canvas.current
      if (cancelled || !target) return
      const base = pdfPage.getViewport({ scale: 1 })
      // 폭에 맞추되 너무 길면 화면 높이에 맞춘다(전체 화면은 화면 높이 거의 전부)
      const maxHeight = (full ? window.innerHeight - 90 : Math.max(360, window.innerHeight * 0.72))
      const scale = Math.min(width / base.width, maxHeight / base.height)
      const ratio = Math.min(window.devicePixelRatio || 1, 3)
      const viewport = pdfPage.getViewport({ scale: scale * ratio })
      target.width = Math.floor(viewport.width)
      target.height = Math.floor(viewport.height)
      target.style.width = `${Math.floor(viewport.width / ratio)}px`
      target.style.height = `${Math.floor(viewport.height / ratio)}px`
      task = pdfPage.render({ canvas: target, viewport })
      return task.promise
    }).catch(() => { /* 쪽을 넘기면 앞 그리기는 취소된다 */ })
    return () => { cancelled = true; task?.cancel() }
  }, [doc, no, width, full])

  const onKey = (event: ReactKeyboardEvent) => {
    if (event.key === 'ArrowRight') { event.preventDefault(); go(no + 1) }
    if (event.key === 'ArrowLeft') { event.preventDefault(); go(no - 1) }
  }
  const onDown = (event: ReactPointerEvent) => { swipe.current = { x: event.clientX, y: event.clientY } }
  const onUp = (event: ReactPointerEvent) => {
    const start = swipe.current
    swipe.current = null
    if (!start) return
    const dx = event.clientX - start.x
    if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(event.clientY - start.y)) go(dx < 0 ? no + 1 : no - 1)
  }
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void frame.current?.requestFullscreen?.()
  }

  return <div ref={frame} className={`pdf-slides${full ? ' is-full' : ''}`} tabIndex={0} role="region" aria-roledescription="슬라이드"
    aria-label={`${fileName} — ${total ? `${total}쪽 중 ${no}쪽` : '불러오는 중'}`} onKeyDown={onKey}>
    <div className="pdf-slides__bar">
      <span className="pdf-slides__count" aria-live="polite">{total ? <><strong>{no}</strong> / {total}쪽</> : error ? '' : '불러오는 중…'}</span>
      {document.fullscreenEnabled && total ? <button type="button" className="pdf-slides__tool" onClick={toggleFull} aria-label={full ? '전체 화면 끝내기' : '전체 화면'} title={full ? '전체 화면 끝내기' : '전체 화면'}><Expand /></button> : null}
    </div>
    <div ref={stage} className="pdf-slides__stage" onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => { swipe.current = null }}>
      {error ? <p className="pdf-slides__error" role="alert">{error}</p> : <canvas ref={canvas} className="pdf-slides__page" aria-label={`${no}쪽`} />}
      {total > 1 ? <>
        <button type="button" className="pdf-slides__nav is-prev" onClick={() => go(no - 1)} disabled={no <= 1} aria-label="이전 쪽"><Arrow left /></button>
        <button type="button" className="pdf-slides__nav is-next" onClick={() => go(no + 1)} disabled={no >= total} aria-label="다음 쪽"><Arrow /></button>
      </> : null}
    </div>
    {total > 1 && total <= MAX_DOTS ? <div className="pdf-slides__dots" role="group" aria-label="쪽 고르기">
      {Array.from({ length: total }, (_, index) => <button type="button" key={index} className={index + 1 === no ? 'is-on' : ''} aria-label={`${index + 1}쪽`}
        aria-current={index + 1 === no ? 'true' : undefined} onClick={() => go(index + 1)} />)}
    </div> : null}
  </div>
}

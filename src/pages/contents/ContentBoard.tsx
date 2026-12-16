import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import TopMenuLayout from '../../components/TopMenuLayout'
import { downloadRecipePdf, formatBytes, getContents, getVideoUrl, type ContentItem } from '../../api/contents'
import logo from '../../assets/logo/thefull.png'
import './Contents.css'

/** '2026-12-16 10:20:00' → 방금 전 · N분 전 · N시간 전 · N일 전 · 2026년 12월 16일 (인스타그램식) */
function timeAgo(value: string) {
  const time = new Date(value.replace(' ', 'T')).getTime()
  if (!Number.isFinite(time)) return value
  const minutes = Math.floor((Date.now() - time) / 60000)
  if (minutes < 1) return '방금 전'
  if (minutes < 60) return `${minutes}분 전`
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}시간 전`
  if (minutes < 60 * 24 * 7) return `${Math.floor(minutes / (60 * 24))}일 전`
  const [y, m, d] = value.slice(0, 10).split('-').map(Number)
  return `${y}년 ${m}월 ${d}일`
}

const PlayIcon = () => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
const DownloadIcon = () => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>

/**
 * 콘텐츠 보기(2026-12-16, 본사·현장 모두): 본사가 올린 메뉴 개발 영상을 보고 '레시피 다운받기'로 같이 올린 PDF를 받는다.
 * 왼쪽 목록에서 고르면 오른쪽에서 재생. 고른 콘텐츠는 주소(?id=)에 남겨 새로고침해도 그대로.
 */
export default function ContentBoard() {
  const [params, setParams] = useSearchParams()
  const [items, setItems] = useState<ContentItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [keyword, setKeyword] = useState('')
  const [videoUrl, setVideoUrl] = useState('')
  const [videoError, setVideoError] = useState('')
  const [downloading, setDownloading] = useState(false)

  useEffect(() => {
    let alive = true
    getContents()
      .then(rows => { if (alive) setItems(rows) })
      .catch(e => { if (alive) setError(e instanceof Error ? e.message : '콘텐츠 목록을 불러오지 못했습니다.') })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [])

  const selectedId = Number(params.get('id')) || items[0]?.content_id || 0
  const selected = items.find(item => item.content_id === selectedId) ?? null

  useEffect(() => {
    if (!selected) { setVideoUrl(''); return }
    let alive = true
    setVideoUrl(''); setVideoError('')
    getVideoUrl(selected.content_id)
      .then(url => { if (alive) setVideoUrl(url) })
      .catch(e => { if (alive) setVideoError(e instanceof Error ? e.message : '영상을 불러오지 못했습니다.') })
    return () => { alive = false }
  }, [selected])

  const word = keyword.trim().toLowerCase()
  const visible = word ? items.filter(item => `${item.title} ${item.content}`.toLowerCase().includes(word)) : items

  const download = async () => {
    if (!selected) return
    setDownloading(true)
    try { await downloadRecipePdf(selected.content_id) }
    catch (e) { setVideoError(e instanceof Error ? e.message : '레시피 PDF를 내려받지 못했습니다.') }
    finally { setDownloading(false) }
  }

  return <div className="contents-page"><TopMenuLayout title="콘텐츠 보기">
    <div className="rd rd-page rd-contents">
      <h1 className="rd-sr-only">콘텐츠 보기</h1>
      {error ? <p className="contents__msg is-error" role="alert">{error}</p> : null}
      <div className="contents__layout">
        <section className="rd-card contents__list" aria-label="콘텐츠 목록">
          <div className="contents__list-head">
            <h2 className="rd-h2">메뉴 개발 영상 {items.length}개</h2>
            <input className="rd-input" type="search" placeholder="제목·내용 검색" aria-label="콘텐츠 검색" value={keyword} onChange={e => setKeyword(e.target.value)} />
          </div>
          {loading ? <p className="rd-muted">불러오는 중…</p>
            : visible.length === 0 ? <p className="rd-muted">{items.length === 0 ? '아직 올라온 콘텐츠가 없습니다.' : '검색한 콘텐츠가 없습니다.'}</p>
            : <ul className="contents__items">{visible.map(item => (
              <li key={item.content_id}>
                <button type="button" className={`contents__item${item.content_id === selected?.content_id ? ' is-active' : ''}`}
                  aria-current={item.content_id === selected?.content_id ? 'true' : undefined}
                  onClick={() => setParams(current => { const next = new URLSearchParams(current); next.set('id', String(item.content_id)); return next })}>
                  <span className="contents__thumb" aria-hidden="true"><PlayIcon /></span>
                  <span className="contents__item-text">
                    <strong>{item.title}</strong>
                    <span className="contents__item-meta">{item.user_id} · {timeAgo(item.reg_dt)}{item.has_pdf ? <em className="contents__badge">레시피</em> : null}</span>
                  </span>
                </button>
              </li>))}</ul>}
        </section>

        <section className="rd-card contents__detail" aria-label="콘텐츠 내용">
          {!selected ? <p className="contents__empty">{loading ? '' : '왼쪽에서 콘텐츠를 고르세요.'}</p> : <article className="ig-post">
            {/* 인스타그램 게시물 모양(2026-12-16 사용자 요청): 작성자 줄 → 영상 → 아이콘 줄 → 제목·내용 → 올린 시간 */}
            <header className="ig-post__head">
              <span className="ig-post__avatar"><img src={logo} alt="" /></span>
              <span className="ig-post__who">
                <strong>{selected.user_id}</strong>
                <span>더채움 메뉴 개발</span>
              </span>
            </header>
            <div className="contents__player">
              {videoUrl
                ? <video key={videoUrl} src={videoUrl} controls playsInline preload="metadata" controlsList="nodownload" onContextMenu={e => e.preventDefault()}
                    onError={() => setVideoError('이 브라우저에서 재생할 수 없는 영상입니다. mp4(H.264) 파일로 다시 올려 달라고 본사에 요청해 주세요.')} />
                : <div className="contents__player-empty">{videoError || '영상을 불러오는 중…'}</div>}
            </div>
            <div className="ig-post__actions">
              <button type="button" className="ig-post__recipe" disabled={!selected.has_pdf || downloading} onClick={download}
                title={selected.has_pdf ? `${selected.pdf_name ?? ''} ${formatBytes(selected.pdf_size)}` : '이 영상에는 레시피 PDF가 없습니다.'}>
                <DownloadIcon />
                {downloading ? '내려받는 중…' : selected.has_pdf ? '레시피 다운받기' : '레시피 없음'}
              </button>
              {selected.has_pdf ? <span className="ig-post__file">{selected.pdf_name} · {formatBytes(selected.pdf_size)}</span> : null}
            </div>
            {videoUrl && videoError ? <p className="contents__msg is-error" role="alert">{videoError}</p> : null}
            <div className="ig-post__caption">
              <h2><strong>{selected.user_id}</strong> {selected.title}</h2>
              {selected.content ? <p>{selected.content}</p> : null}
            </div>
            <p className="ig-post__time" title={`등록 ${selected.reg_dt}${selected.mod_dt ? ` · 수정 ${selected.mod_dt}` : ''}`}>
              {timeAgo(selected.reg_dt)}{selected.mod_dt ? ' · 수정됨' : ''}
            </p>
          </article>}
        </section>
      </div>
    </div>
  </TopMenuLayout></div>
}

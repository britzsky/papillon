import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import TopMenuLayout from '../../components/TopMenuLayout'
import {
  downloadRecipePdf, formatBytes, getContents, getVideoUrl, recordContentEvent, setContentLike,
  type ContentItem, type ContentKind,
} from '../../api/contents'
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

const count = (value: number) => value.toLocaleString('ko-KR')

const PlayIcon = () => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
const DocIcon = () => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4M9 12h6M9 16h6" strokeLinecap="round" /></svg>
const DownloadIcon = () => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
const HeartIcon = ({ filled }: { filled: boolean }) => <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round"><path d="M12 20s-7-4.4-9.2-8.6C1.3 8.3 3.2 5 6.6 5c2 0 3.4 1.1 4.2 2.4h2.4C14 6.1 15.4 5 17.4 5c3.4 0 5.3 3.3 3.8 6.4C19 15.6 12 20 12 20z" /></svg>

type Filter = 'ALL' | ContentKind
const FILTERS: Array<[Filter, string]> = [['ALL', '전체'], ['VIDEO', '영상'], ['PDF', '레시피']]

/**
 * 콘텐츠 보기(2026-12-16, 본사·현장 모두): 본사가 올린 메뉴 개발 영상·레시피 PDF를 보고 내려받는다.
 * 왼쪽 목록에서 고르면 오른쪽에 게시물. 고른 콘텐츠는 주소(?id=)에 남겨 새로고침해도 그대로.
 * 2026-12-17: 영상 게시물·레시피 게시물을 따로 보여 주고, 좋아요를 누를 수 있다.
 * 열람은 직접 고르거나 링크(?id=)로 열었을 때만, 재생은 재생 버튼을 처음 눌렀을 때 기록한다(처음 화면에서 자동으로 고른 것은 세지 않음).
 */
export default function ContentBoard() {
  const [params, setParams] = useSearchParams()
  const [items, setItems] = useState<ContentItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [keyword, setKeyword] = useState('')
  const [filter, setFilter] = useState<Filter>('ALL')
  const [videoUrl, setVideoUrl] = useState('')
  const [videoError, setVideoError] = useState('')
  const [downloading, setDownloading] = useState(false)
  const [liking, setLiking] = useState(false)
  const played = useRef(0)
  const linked = useRef(Number(params.get('id')) || 0)

  useEffect(() => {
    let alive = true
    getContents()
      .then(rows => { if (alive) setItems(rows) })
      .catch(e => { if (alive) setError(e instanceof Error ? e.message : '콘텐츠 목록을 불러오지 못했습니다.') })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [])

  // 링크(?id=)로 바로 연 게시물은 열람 한 번
  useEffect(() => {
    if (linked.current && items.some(item => item.content_id === linked.current)) {
      void recordContentEvent(linked.current, 'VIEW')
      linked.current = 0
    }
  }, [items])

  const selectedId = Number(params.get('id')) || items[0]?.content_id || 0
  const selected = items.find(item => item.content_id === selectedId) ?? null
  const selectedVideo = selected && selected.content_kind === 'VIDEO' ? selected.content_id : 0

  useEffect(() => {
    played.current = 0
    setVideoError('')
    if (!selectedVideo) { setVideoUrl(''); return }
    let alive = true
    setVideoUrl('')
    getVideoUrl(selectedVideo)
      .then(url => { if (alive) setVideoUrl(url) })
      .catch(e => { if (alive) setVideoError(e instanceof Error ? e.message : '영상을 불러오지 못했습니다.') })
    return () => { alive = false }
  }, [selectedVideo])

  const patch = (contentId: number, change: Partial<ContentItem>) =>
    setItems(rows => rows.map(row => (row.content_id === contentId ? { ...row, ...change } : row)))

  const open = (item: ContentItem) => {
    if (item.content_id !== selected?.content_id) void recordContentEvent(item.content_id, 'VIEW')
    setParams(current => { const next = new URLSearchParams(current); next.set('id', String(item.content_id)); return next })
  }

  const onPlay = () => {
    if (!selected || played.current === selected.content_id) return
    played.current = selected.content_id
    const id = selected.content_id
    void recordContentEvent(id, 'PLAY').then(result => {
      if (result?.recorded) setItems(rows => rows.map(row => (row.content_id === id ? { ...row, play_count: row.play_count + 1 } : row)))
    })
  }

  const download = async () => {
    if (!selected) return
    setDownloading(true)
    try {
      await downloadRecipePdf(selected.content_id)
      patch(selected.content_id, { download_count: selected.download_count + 1 })
    } catch (e) { setVideoError(e instanceof Error ? e.message : '레시피 PDF를 내려받지 못했습니다.') }
    finally { setDownloading(false) }
  }

  const toggleLike = async () => {
    if (!selected || liking) return
    const before = { liked: selected.liked, like_count: selected.like_count }
    const liked = !selected.liked
    patch(selected.content_id, { liked, like_count: Math.max(0, selected.like_count + (liked ? 1 : -1)) })
    setLiking(true)
    try { patch(selected.content_id, await setContentLike(selected.content_id, liked)) }
    catch (e) { patch(selected.content_id, before); setVideoError(e instanceof Error ? e.message : '좋아요를 저장하지 못했습니다.') }
    finally { setLiking(false) }
  }

  const word = keyword.trim().toLowerCase()
  const visible = items.filter(item => (filter === 'ALL' || item.content_kind === filter)
    && (!word || `${item.title} ${item.content}`.toLowerCase().includes(word)))
  const kindCount = (kind: Filter) => (kind === 'ALL' ? items.length : items.filter(item => item.content_kind === kind).length)

  return <div className="contents-page"><TopMenuLayout title="콘텐츠 보기">
    <div className="rd rd-page rd-contents">
      <h1 className="rd-sr-only">콘텐츠 보기</h1>
      {error ? <p className="contents__msg is-error" role="alert">{error}</p> : null}
      <div className="contents__layout">
        <section className="rd-card contents__list" aria-label="콘텐츠 목록">
          <div className="contents__list-head">
            <h2 className="rd-h2">메뉴 개발 콘텐츠 {items.length}개</h2>
            <div className="rd-seg contents__filter" role="group" aria-label="콘텐츠 종류">
              {FILTERS.map(([value, label]) => <button type="button" key={value} className={filter === value ? 'is-active' : ''} aria-pressed={filter === value}
                onClick={() => setFilter(value)}>{label} {kindCount(value)}</button>)}
            </div>
            <input className="rd-input" type="search" placeholder="제목·내용 검색" aria-label="콘텐츠 검색" value={keyword} onChange={e => setKeyword(e.target.value)} />
          </div>
          {loading ? <p className="rd-muted">불러오는 중…</p>
            : visible.length === 0 ? <p className="rd-muted">{items.length === 0 ? '아직 올라온 콘텐츠가 없습니다.' : '조건에 맞는 콘텐츠가 없습니다.'}</p>
            : <ul className="contents__items">{visible.map(item => (
              <li key={item.content_id}>
                <button type="button" className={`contents__item${item.content_id === selected?.content_id ? ' is-active' : ''}`}
                  aria-current={item.content_id === selected?.content_id ? 'true' : undefined} onClick={() => open(item)}>
                  <span className={`contents__thumb${item.content_kind === 'PDF' ? ' is-pdf' : ''}`} aria-hidden="true">{item.content_kind === 'PDF' ? <DocIcon /> : <PlayIcon />}</span>
                  <span className="contents__item-text">
                    <strong>{item.title}</strong>
                    <span className="contents__item-meta">{item.user_id} · {timeAgo(item.reg_dt)}</span>
                    <span className="contents__item-meta">
                      {item.content_kind === 'PDF' ? `다운로드 ${count(item.download_count)}` : `재생 ${count(item.play_count)}`} · 좋아요 {count(item.like_count)}
                    </span>
                  </span>
                </button>
              </li>))}</ul>}
        </section>

        <section className="rd-card contents__detail" aria-label="콘텐츠 내용">
          {!selected ? <p className="contents__empty">{loading ? '' : '왼쪽에서 콘텐츠를 고르세요.'}</p> : <article className="ig-post">
            {/* 인스타그램 게시물 모양(2026-12-16 사용자 요청): 작성자 줄 → 영상(또는 레시피 파일) → 아이콘 줄 → 제목·내용 → 올린 시간 */}
            <header className="ig-post__head">
              <span className="ig-post__avatar"><img src={logo} alt="" /></span>
              <span className="ig-post__who">
                <strong>{selected.user_id}</strong>
                <span>더채움 메뉴 개발 · {selected.content_kind === 'PDF' ? '레시피' : '영상'}</span>
              </span>
            </header>
            {selected.content_kind === 'VIDEO'
              ? <div className="contents__player">
                {videoUrl
                  ? <video key={videoUrl} src={videoUrl} controls playsInline preload="metadata" controlsList="nodownload" onContextMenu={e => e.preventDefault()} onPlay={onPlay}
                      onError={() => setVideoError('이 브라우저에서 재생할 수 없는 영상입니다. mp4(H.264) 파일로 다시 올려 달라고 본사에 요청해 주세요.')} />
                  : <div className="contents__player-empty">{videoError || '영상을 불러오는 중…'}</div>}
              </div>
              : <div className="contents__doc">
                <span className="contents__doc-icon" aria-hidden="true"><DocIcon /></span>
                <strong className="contents__doc-name">{selected.pdf_name}</strong>
                <span className="contents__doc-size">PDF · {formatBytes(selected.pdf_size)}</span>
              </div>}
            <div className="ig-post__actions">
              <button type="button" className={`ig-post__like${selected.liked ? ' is-on' : ''}`} aria-pressed={selected.liked} disabled={liking}
                aria-label={selected.liked ? '좋아요 취소' : '좋아요'} title={selected.liked ? '좋아요 취소' : '좋아요'} onClick={toggleLike}>
                <HeartIcon filled={selected.liked} />
              </button>
              {selected.has_pdf
                ? <button type="button" className="ig-post__recipe" disabled={downloading} onClick={download} title={`${selected.pdf_name ?? ''} ${formatBytes(selected.pdf_size)}`}>
                  <DownloadIcon />{downloading ? '내려받는 중…' : '레시피 다운받기'}
                </button>
                : null}
              {selected.has_pdf && selected.content_kind === 'VIDEO' ? <span className="ig-post__file">{selected.pdf_name} · {formatBytes(selected.pdf_size)}</span> : null}
            </div>
            <p className="ig-post__counts">
              좋아요 {count(selected.like_count)}개 · {selected.content_kind === 'PDF' ? `다운로드 ${count(selected.download_count)}회` : `재생 ${count(selected.play_count)}회`}
            </p>
            {(selected.content_kind === 'PDF' || videoUrl) && videoError ? <p className="contents__msg is-error" role="alert">{videoError}</p> : null}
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

import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import TopMenuLayout from '../../components/TopMenuLayout'
import {
  getContentSiteStats, getContentStats,
  type ContentSiteStatsRow, type ContentStats as Stats, type ContentStatsRow, type StatsQuery,
} from '../../api/contents'
import './Contents.css'

const PERIODS: Array<[string, string, number]> = [['7', '최근 7일', 7], ['30', '최근 30일', 30], ['90', '최근 90일', 90], ['all', '전체', 0]]
type SortKey = 'reg_dt' | 'view_count' | 'play_count' | 'download_count' | 'site_count' | 'like_count'
const SORTS: Array<[SortKey, string]> = [['reg_dt', '등록일'], ['view_count', '열람'], ['play_count', '재생'], ['download_count', '다운로드'], ['site_count', '사업장'], ['like_count', '좋아요']]

/** 서울 날짜 yyyy-MM-dd (오늘에서 days일 전) */
function seoulDate(daysAgo = 0) {
  const date = new Date(Date.now() - daysAgo * 86400000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

const num = (value: number) => value.toLocaleString('ko-KR')

/** 콘텐츠 하나의 순위 막대(한 가지 값이라 한 색, 길이 = 1등 대비) */
function Ranking({ title, rows, value, unit, people, empty }: {
  title: string; rows: ContentStatsRow[]; value: (row: ContentStatsRow) => number; unit: string; people: (row: ContentStatsRow) => number; empty: string
}) {
  const top = rows.filter(row => value(row) > 0).sort((a, b) => value(b) - value(a)).slice(0, 5)
  const max = Math.max(1, ...top.map(value))
  return <section className="rd-card rd-page__box contents-stats__rank">
    <h2 className="rd-h2">{title}</h2>
    {top.length === 0 ? <p className="rd-muted">{empty}</p> : <ol>{top.map((row, index) => (
      <li key={row.content_id} title={`${row.title}: ${unit} ${num(value(row))}회 · ${num(people(row))}명`}>
        <span className="contents-stats__rank-no">{index + 1}</span>
        <span className="contents-stats__rank-body">
          <span className="contents-stats__rank-title">{row.title}</span>
          <span className="contents-stats__bar"><span style={{ width: `${(value(row) / max) * 100}%` }} /></span>
        </span>
        <span className="contents-stats__rank-value">{num(value(row))}회<small>{num(people(row))}명</small></span>
      </li>))}</ol>}
  </section>
}

/**
 * 콘텐츠 통계(2026-12-17 사용자 요청, 본사 전용): 본사 콘텐츠전략팀이 어떤 영상이 많이 재생되고 어떤 레시피가 많이 내려받아졌는지 본다.
 * 횟수는 같은 사람이 짧은 시간에 다시 한 것은 한 번으로 센 값(열람·재생 30분, 내려받기 1분), '명'은 그 기간에 한 번이라도 한 사람 수.
 * 기본은 본사 사용자 기록을 뺀 현장 기준. 콘텐츠를 누르면 사업장별로 나눠 본다.
 */
export default function ContentStats() {
  const [period, setPeriod] = useState('30')
  const [from, setFrom] = useState(seoulDate(29))
  const [to, setTo] = useState(seoulDate())
  const [includeHq, setIncludeHq] = useState(false)
  // 결과는 조건(key)과 같이 둔다 — 조건이 바뀌면 이전 결과를 '불러오는 중'으로 본다
  const [loaded, setLoaded] = useState<{ key: string; stats: Stats | null; error: string } | null>(null)
  const [sort, setSort] = useState<SortKey>('play_count')
  const [picked, setPicked] = useState<ContentStatsRow | null>(null)
  const [siteLoaded, setSiteLoaded] = useState<{ key: string; rows: ContentSiteStatsRow[] | null; error: string } | null>(null)

  const query: StatsQuery = useMemo(() => ({ from, to, includeHq }), [from, to, includeHq])
  const key = `${from}|${to}|${includeHq}`

  useEffect(() => {
    let alive = true
    getContentStats(query)
      .then(result => { if (alive) setLoaded({ key, stats: result, error: '' }) })
      .catch(e => { if (alive) setLoaded({ key, stats: null, error: e instanceof Error ? e.message : '콘텐츠 통계를 불러오지 못했습니다.' }) })
    return () => { alive = false }
  }, [query, key])
  const loading = loaded?.key !== key
  const stats = loaded?.stats ?? null
  const error = loading ? '' : loaded?.error ?? ''

  const pickedId = picked?.content_id ?? 0
  const siteKey = `${pickedId}|${key}`
  useEffect(() => {
    if (!pickedId) return
    let alive = true
    getContentSiteStats(pickedId, query)
      .then(rows => { if (alive) setSiteLoaded({ key: siteKey, rows, error: '' }) })
      .catch(e => { if (alive) setSiteLoaded({ key: siteKey, rows: null, error: e instanceof Error ? e.message : '사업장별 통계를 불러오지 못했습니다.' }) })
    return () => { alive = false }
  }, [pickedId, query, siteKey])
  const sites = siteLoaded?.key === siteKey ? siteLoaded.rows : null
  const siteError = siteLoaded?.key === siteKey ? siteLoaded.error : ''

  const choosePeriod = (value: string, days: number) => {
    setPeriod(value)
    setFrom(days ? seoulDate(days - 1) : '')
    setTo(seoulDate())
  }

  const items = stats?.items ?? []
  const videos = items.filter(row => row.content_kind === 'VIDEO')
  const pdfs = items.filter(row => row.content_kind === 'PDF' || row.download_count > 0)
  const sorted = [...items].sort((a, b) => (sort === 'reg_dt' ? b.reg_dt.localeCompare(a.reg_dt) : b[sort] - a[sort] || b.reg_dt.localeCompare(a.reg_dt)))
  const s = stats?.summary
  const rangeLabel = stats ? `${from ? stats.from : '처음'} ~ ${stats.to}` : ''

  /** 엑셀에서 여는 CSV(한글 깨짐 방지 BOM) */
  const downloadCsv = () => {
    const head = ['종류', '제목', '작성자', '등록일', '열람(회)', '열람(명)', '재생(회)', '재생(명)', '다운로드(회)', '다운로드(명)', '사업장 수', '좋아요']
    const lines = sorted.map(row => [row.content_kind === 'PDF' ? '레시피' : '영상', row.title, row.user_id, row.reg_dt.slice(0, 10),
      row.view_count, row.viewer_count, row.play_count, row.player_count, row.download_count, row.downloader_count, row.site_count, row.like_count])
    const csv = [head, ...lines].map(line => line.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `콘텐츠통계_${stats?.from ?? ''}_${stats?.to ?? ''}${includeHq ? '_본사포함' : ''}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return <div className="contents-page"><TopMenuLayout title="콘텐츠 통계">
    <div className="rd rd-page rd-contents contents-stats">
      <h1 className="rd-sr-only">콘텐츠 통계</h1>
      <div className="rd-card rd-page__box contents-stats__filters">
        <div className="rd-seg" role="group" aria-label="기간">
          {PERIODS.map(([value, label, days]) => <button type="button" key={value} className={period === value ? 'is-active' : ''} aria-pressed={period === value}
            onClick={() => choosePeriod(value, days)}>{label}</button>)}
        </div>
        <label className="contents-stats__date">
          <input className="rd-input" type="date" aria-label="시작일" value={from} max={to} onChange={e => { setPeriod(''); setFrom(e.target.value) }} />
          <span>~</span>
          <input className="rd-input" type="date" aria-label="종료일" value={to} min={from || undefined} max={seoulDate()} onChange={e => { setPeriod(''); setTo(e.target.value || seoulDate()) }} />
        </label>
        <label className="contents__check"><input type="checkbox" checked={includeHq} onChange={e => setIncludeHq(e.target.checked)} />본사 사용자 포함</label>
        <span className="rd-muted rd-fs-sm">{includeHq ? '본사 포함' : '현장 기준(본사 사용자 기록 제외)'} · {rangeLabel}</span>
        <Link className="rd-btn contents-stats__manage" to="/contents/manage">콘텐츠 관리로</Link>
      </div>

      {error ? <p className="contents__msg is-error" role="alert">{error}</p> : null}

      <div className="rd-page__tiles">
        <div className="rd-card rd-page__tile"><span>영상 재생</span><strong>{s ? `${num(s.play_count)}회` : '-'}</strong><small>영상 {num(videos.length)}개</small></div>
        <div className="rd-card rd-page__tile"><span>레시피 다운로드</span><strong>{s ? `${num(s.download_count)}회` : '-'}</strong><small>레시피 {num(items.filter(row => row.content_kind === 'PDF').length)}개</small></div>
        <div className="rd-card rd-page__tile"><span>좋아요</span><strong>{s ? `${num(s.like_count)}개` : '-'}</strong><small>게시물 열람 {s ? num(s.view_count) : 0}회</small></div>
        <div className="rd-card rd-page__tile"><span>이용한 사업장</span><strong>{s ? `${num(s.site_count)}곳` : '-'}</strong><small>이용한 사람 {s ? num(s.user_count) : 0}명</small></div>
      </div>

      <div className="contents-stats__ranks">
        <Ranking title="많이 재생된 영상" rows={videos} value={row => row.play_count} people={row => row.player_count} unit="재생" empty="이 기간에 재생된 영상이 없습니다." />
        <Ranking title="많이 내려받은 레시피" rows={pdfs} value={row => row.download_count} people={row => row.downloader_count} unit="다운로드" empty="이 기간에 내려받은 레시피가 없습니다." />
      </div>

      <section className="rd-card rd-page__main">
        <div className="contents__list-head">
          <h2 className="rd-h2">콘텐츠별 {num(items.length)}개</h2>
          <div className="contents__actions">
            <label className="contents-stats__sort">정렬
              <select value={sort} onChange={e => setSort(e.target.value as SortKey)}>{SORTS.map(([value, label]) => <option key={value} value={value}>{label} 많은 순{value === 'reg_dt' ? '(최근)' : ''}</option>)}</select>
            </label>
            <button type="button" className="rd-btn" disabled={!items.length} onClick={downloadCsv}>엑셀(CSV) 받기</button>
          </div>
        </div>
        <p className="rd-muted rd-fs-sm contents-stats__note">회 = 횟수(같은 사람이 짧은 시간에 다시 한 것은 한 번), 명 = 한 번이라도 한 사람 수. 줄을 누르면 사업장별로 봅니다.</p>
        <div className="rd-page__scroll" tabIndex={0} role="region" aria-label="콘텐츠별 통계">
          <table className="rd-table contents__table">
            <thead><tr><th>종류</th><th>제목</th><th>등록일</th><th className="is-num">열람</th><th className="is-num">재생</th><th className="is-num">다운로드</th><th className="is-num">사업장</th><th className="is-num">좋아요</th></tr></thead>
            <tbody>
              {loading && !stats ? <tr><td colSpan={8} className="rd-muted">불러오는 중…</td></tr>
                : sorted.length === 0 ? <tr><td colSpan={8} className="rd-muted">등록된 콘텐츠가 없습니다.</td></tr>
                : sorted.map(row => (
                  <tr key={row.content_id} className={`contents-stats__row${pickedId === row.content_id ? ' is-editing' : ''}`} tabIndex={0}
                    aria-selected={pickedId === row.content_id} onClick={() => setPicked(pickedId === row.content_id ? null : row)}
                    onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPicked(pickedId === row.content_id ? null : row) } }}>
                    <td><span className={`contents__kind is-${row.content_kind.toLowerCase()}`}>{row.content_kind === 'PDF' ? '레시피' : '영상'}</span></td>
                    <td>{row.title}</td>
                    <td>{row.reg_dt.slice(0, 10)}</td>
                    <td className="is-num">{num(row.view_count)}<small> {num(row.viewer_count)}명</small></td>
                    <td className="is-num">{row.content_kind === 'VIDEO' ? <>{num(row.play_count)}<small> {num(row.player_count)}명</small></> : '-'}</td>
                    <td className="is-num">{row.content_kind === 'PDF' || row.download_count ? <>{num(row.download_count)}<small> {num(row.downloader_count)}명</small></> : '-'}</td>
                    <td className="is-num">{num(row.site_count)}</td>
                    <td className="is-num">{num(row.like_count)}</td>
                  </tr>))}
            </tbody>
          </table>
        </div>
      </section>

      {picked ? <section className="rd-card rd-page__box" aria-live="polite">
        <div className="contents__list-head">
          <h2 className="rd-h2">사업장별 — {picked.title}</h2>
          <div className="contents__actions">
            <Link className="rd-btn" to={`/contents?id=${picked.content_id}`}>게시물 보기</Link>
            <button type="button" className="rd-btn" onClick={() => setPicked(null)}>닫기</button>
          </div>
        </div>
        {siteError ? <p className="contents__msg is-error" role="alert">{siteError}</p>
          : !sites ? <p className="rd-muted">불러오는 중…</p>
          : sites.length === 0 ? <p className="rd-muted">이 기간에 이 콘텐츠를 본 사업장이 없습니다.</p>
          : <table className="rd-table contents__table">
            <thead><tr><th>사업장</th><th className="is-num">열람</th><th className="is-num">재생</th><th className="is-num">다운로드</th><th className="is-num">사람</th><th>마지막</th></tr></thead>
            <tbody>{sites.map(site => <tr key={site.account_id ?? 'HQ'}>
              <td>{site.account_name}{site.hq ? <span className="rd-muted rd-fs-sm"> (본사 사용자)</span> : null}</td>
              <td className="is-num">{num(site.view_count)}</td>
              <td className="is-num">{picked.content_kind === 'VIDEO' ? num(site.play_count) : '-'}</td>
              <td className="is-num">{picked.content_kind === 'PDF' || site.download_count ? num(site.download_count) : '-'}</td>
              <td className="is-num">{num(site.user_count)}명</td>
              <td>{site.last_dt.slice(0, 16)}</td>
            </tr>)}</tbody>
          </table>}
      </section> : null}
    </div>
  </TopMenuLayout></div>
}

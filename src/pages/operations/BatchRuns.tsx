import { useEffect, useMemo, useState } from 'react'
import TopMenuLayout from '../../components/TopMenuLayout'
import { BATCH_JOBS, batchJob, getBatchRuns, type BatchRun, type BatchRunReport } from '../../api/batchRuns'
import './BatchRuns.css'

type Period = 'today' | 'last-7' | 'last-30'
const PERIODS: Array<[Period, string]> = [['today', '오늘'], ['last-7', '최근 7일'], ['last-30', '최근 30일']]
const pad = (value: number) => String(value).padStart(2, '0')
const ymd = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
function range(period: Period) {
  const today = new Date()
  const days = period === 'today' ? 0 : period === 'last-7' ? 6 : 29
  return { from: ymd(new Date(today.getFullYear(), today.getMonth(), today.getDate() - days)), to: ymd(today) }
}

/** 이 시간보다 오래 기록이 없으면 '제때 안 돎'(매일 배치 26시간, 매주 배치 8일). 잦은·꺼진 배치는 보지 않는다 */
const MAX_GAP_HOURS: Record<string, number> = { MEAL_AUTO_CONFIRM: 26, CATALOG_PREPARE: 26, WELSTORY_CYCLE: 26, PURCHASE_HISTORY: 26, OURHOME_SITES: 24 * 8 }
/** 시작한 지 이만큼 지나도 RUNNING이면 서버가 도중에 꺼진 것으로 본다(구매 이력은 06시까지 돌아 9시간) */
const STUCK_HOURS = 10

const time = (value: string | null) => value ? String(value).replace('T', ' ').slice(0, 16) : '-'
const hoursSince = (value: string) => (Date.now() - new Date(String(value).replace(' ', 'T')).getTime()) / 3_600_000
function duration(run: BatchRun) {
  if (!run.finished_at) return '-'
  const seconds = Math.max(0, Math.round((new Date(run.finished_at).getTime() - new Date(run.started_at).getTime()) / 1000))
  if (seconds < 60) return `${seconds}초`
  if (seconds < 3600) return `${Math.floor(seconds / 60)}분 ${seconds % 60}초`
  return `${Math.floor(seconds / 3600)}시간 ${Math.floor((seconds % 3600) / 60)}분`
}

function StatusChip({ run }: { run: BatchRun }) {
  if (run.status === 'RUNNING') return hoursSince(run.started_at) > STUCK_HOURS
    ? <span className="rd-chip is-urgent" title="끝나지 않은 채 남아 있습니다. 서버가 도중에 재시작됐을 수 있습니다.">멈춤</span>
    : <span className="rd-chip is-info">진행 중</span>
  if (run.status === 'SUCCESS') return <span className="rd-chip is-ok">성공</span>
  if (run.status === 'PARTIAL') return <span className="rd-chip is-warn">일부 실패</span>
  return <span className="rd-chip is-urgent" title={run.error_message ?? ''}>실패</span>
}

const counts = (run: BatchRun) => {
  const unit = batchJob(run.job_code)?.unit ?? '건'
  if (run.success_count == null && run.failure_count == null) return '-'
  return `${run.success_count ?? 0}${unit}${run.failure_count ? ` / 실패 ${run.failure_count}` : ''}`
}

/** 배치 실행 기록(PC, 본사 전용): 서버에 접속하지 않고 예약 작업이 돌았는지·몇 건 성공·실패했는지 본다. 자세한 내용은 서버 로그 */
function BatchRuns() {
  const [period, setPeriod] = useState<Period>('last-7')
  const [jobCode, setJobCode] = useState('')
  const [result, setResult] = useState<{ key: string; report: BatchRunReport | null; error: string }>({ key: '', report: null, error: '' })
  const requestKey = `${period}/${jobCode}`

  useEffect(() => {
    let active = true
    getBatchRuns({ ...range(period), job_code: jobCode })
      .then(report => { if (active) setResult({ key: requestKey, report, error: '' }) })
      .catch(e => { if (active) setResult(current => ({ ...current, key: requestKey, error: e instanceof Error ? e.message : '배치 실행 기록을 불러오지 못했습니다.' })) })
    return () => { active = false }
  }, [period, jobCode, requestKey])

  const report = result.report
  const loading = result.key !== requestKey
  const latest = useMemo(() => new Map((report?.latest ?? []).map(run => [run.job_code, run])), [report])
  const problems = BATCH_JOBS.filter(job => {
    const run = latest.get(job.code)
    if (!run) return false
    const gap = MAX_GAP_HOURS[job.code]
    return run.status === 'FAILED' || run.status === 'PARTIAL' || (run.status === 'RUNNING' && hoursSince(run.started_at) > STUCK_HOURS)
      || (gap != null && hoursSince(run.started_at) > gap)
  }).length

  return <div className="batch-runs-page"><TopMenuLayout title="배치 실행 기록">
    <div className="rd rd-page rd-batch-runs">
      <header className="rd-page__head">
        <div>
          <h1 className="rd-sr-only">배치 실행 기록</h1>
          <p className="rd-muted">자동으로 도는 작업의 실행 결과입니다. 자세한 내용은 서버 톰캣 로그(/opt/apache-tomcat-10.1.49-order/logs)에 있습니다.</p>
        </div>
        <div className="rd-page__actions">
          <select aria-label="배치" value={jobCode} onChange={event => setJobCode(event.target.value)}>
            <option value="">전체 배치</option>
            {BATCH_JOBS.map(job => <option key={job.code} value={job.code}>{job.label}</option>)}
          </select>
          <div className="rd-seg" role="group" aria-label="조회 기간">
            {PERIODS.map(([value, label]) => <button type="button" key={value} className={period === value ? 'is-active' : ''} onClick={() => setPeriod(value)}>{label}</button>)}
          </div>
        </div>
      </header>
      {result.error ? <p className="rd-alert">{result.error}</p> : null}

      <section className="rd-card rd-page__box">
        <div className="rd-page__list-head"><h2 className="rd-h2">배치별 최근 실행</h2>
          {report ? problems ? <span className="rd-chip is-warn">확인 필요 {problems}개</span> : <span className="rd-chip is-ok">모두 정상</span> : null}
        </div>
        <table className="rd-table"><thead><tr><th>배치</th><th>도는 시간</th><th>최근 시작</th><th>결과</th><th className="is-num">걸린 시간</th><th className="is-num">처리</th><th>요약</th></tr></thead>
          <tbody>{BATCH_JOBS.map(job => {
            const run = latest.get(job.code)
            const gap = MAX_GAP_HOURS[job.code]
            const late = run && gap != null && run.status !== 'RUNNING' && hoursSince(run.started_at) > gap
            return <tr key={job.code}>
              <td><strong>{job.label}</strong></td>
              <td className="rd-muted">{job.schedule}</td>
              <td>{run ? time(run.started_at) : '-'}{late ? <span className="rd-chip is-warn" title="예정된 시간에 돌지 않았습니다. 서버가 꺼져 있었거나 설정이 꺼졌을 수 있습니다.">늦음</span> : null}</td>
              <td>{run ? <StatusChip run={run} /> : <span className="rd-muted rd-fs-sm">{job.frequent ? '할 일이 있을 때만 기록' : '기록 없음'}</span>}</td>
              <td className="is-num">{run ? duration(run) : '-'}</td>
              <td className="is-num">{run ? counts(run) : '-'}</td>
              <td className="batch-runs__summary" title={run?.error_message || run?.summary || ''}>{run?.error_message || run?.summary || ''}</td>
            </tr>
          })}</tbody>
        </table>
      </section>

      <section className="rd-card rd-page__main">
        <div className="rd-page__list-head"><h2 className="rd-h2">실행 목록</h2><span className="rd-muted rd-fs-sm">{report ? `${report.from} ~ ${report.to} · ` : ''}최신 500건 · 요약에 마우스를 올리면 전체가 보입니다</span></div>
        <div className="rd-page__scroll" tabIndex={0} role="region" aria-label="배치 실행 목록">
          <table className="rd-table"><thead><tr><th>시작</th><th>배치</th><th>결과</th><th className="is-num">걸린 시간</th><th className="is-num">처리</th><th>요약</th></tr></thead>
            <tbody>{(report?.rows ?? []).map(run => <tr key={run.run_id}>
              <td>{time(run.started_at)}</td>
              <td>{batchJob(run.job_code)?.label ?? run.job_code}</td>
              <td><StatusChip run={run} /></td>
              <td className="is-num">{duration(run)}</td>
              <td className="is-num">{counts(run)}</td>
              <td className="batch-runs__summary" title={run.error_message || run.summary || ''}>{run.error_message || run.summary || ''}</td>
            </tr>)}</tbody>
          </table>
          {!loading && report && report.rows.length === 0 ? <p className="rd-page__empty">이 기간에는 실행 기록이 없습니다.</p> : null}
        </div>
      </section>
    </div>
  </TopMenuLayout></div>
}
export default BatchRuns

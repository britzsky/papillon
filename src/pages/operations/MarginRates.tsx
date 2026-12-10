import { useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import TopMenuLayout from '../../components/TopMenuLayout'
import { getMarginHistory, getMarginOverview, marginKey, saveMarginRates, type MarginOverview, type MarginRateRow, type MarginSaveItem, type MarginScope } from '../../api/marginRates'
import { workspaceAccountId } from '../../features/workspace/workspaceAccount'
import './MarginRates.css'

const WHOLESALE = 2
const won = (value: number) => `${Math.round(value).toLocaleString('ko-KR')}원`
const pct = (value: number | null | undefined) => (value == null ? '' : `${Number(value).toLocaleString('ko-KR', { maximumFractionDigits: 2 })}%`)
const supplierClass = (code?: string | null) => (code === 'WELSTORY' ? 'is-welstory' : code === 'OURHOME' ? 'is-ourhome' : '')

/** 입력 칸 문자열 검사: 빈 값(해제) 또는 0 이상 1000 미만, 소수 둘째 자리까지 */
const validRate = (text: string) => text.trim() === '' || (/^\d{1,3}(\.\d{1,2})?$/.test(text.trim()) && Number(text) < 1000)

/**
 * 고객사 이익율(본사 전용, 2026-12-08 사용자 결정). 현장 화면 금액 = 공급가 × (1+이익율), 1원 반올림. 공급사 발주·매입은 공급가.
 * 요양원·산업체 등은 유형 기본값 + 거래처 개별 예외(개별 우선). 도소매는 공급사 상품 대분류별.
 * 발주서를 만들 때 그때 이익율을 고정하므로, 바꿔도 이미 만든 발주서 금액은 그대로다. 설정이 없으면 공급가 그대로(0%).
 */
export default function MarginRates() {
  const [data, setData] = useState<MarginOverview | null>(null)
  const [history, setHistory] = useState<MarginRateRow[]>([])
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  // 거래처는 이 화면 안의 선택 상자로 고른다(2026-12-09 사용자 요청: 상단 거래처 선택을 바꾸지 않아도 됨). 상단에서 고른 거래처가 있으면 처음 값으로만 쓴다
  const location = useLocation()
  const [accountId, setAccountId] = useState(() => workspaceAccountId(location.search))
  const [accountFilter, setAccountFilter] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let alive = true
    Promise.all([getMarginOverview(), getMarginHistory()])
      .then(([overview, rows]) => { if (alive) { setData(overview); setHistory(rows); setDrafts({}) } })
      .catch(error => { if (alive) { setFailed(true); setMessage(error instanceof Error ? error.message : '이익율 설정을 불러오지 못했습니다.') } })
    return () => { alive = false }
  }, [revision])

  const current = useMemo(() => {
    const map = new Map<string, MarginRateRow>()
    for (const row of data?.current ?? []) {
      const owner = row.scope_type === 'ACCOUNT' ? String(row.account_id) : String(row.account_type)
      map.set(marginKey(row.scope_type, owner, row.supplier_id, row.category_code), row)
    }
    return map
  }, [data])
  const typeName = (type: number | null | undefined) => data?.account_types.find(item => item.account_type === type)?.name ?? (type == null ? '' : `유형 ${type}`)
  const suppliers = useMemo(() => {
    const groups = new Map<number, { supplier_id: number; supplier_code: string; supplier_name: string; categories: MarginOverview['categories'] }>()
    for (const category of data?.categories ?? []) {
      const group = groups.get(category.supplier_id) ?? { supplier_id: category.supplier_id, supplier_code: category.supplier_code, supplier_name: category.supplier_name, categories: [] }
      group.categories.push(category); groups.set(category.supplier_id, group)
    }
    return [...groups.values()]
  }, [data])
  const account = data?.accounts.find(item => item.account_id === accountId)
  const accountOptions = useMemo(() => {
    const keyword = accountFilter.trim()
    const rows = data?.accounts ?? []
    return keyword ? rows.filter(row => row.account_name.includes(keyword) || row.account_id.includes(keyword) || typeName(row.account_type).includes(keyword)) : rows
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, accountFilter])
  /** 선택 상자: 유형(요양원·도소매·산업체·학교 …)별로 묶어 보여 준다 */
  const accountGroups = useMemo(() => {
    const groups = new Map<number, typeof accountOptions>()
    for (const row of accountOptions) groups.set(row.account_type, [...(groups.get(row.account_type) ?? []), row])
    return [...groups.entries()]
  }, [accountOptions])

  const savedValue = (key: string) => { const row = current.get(key); return row?.margin_rate == null ? '' : String(Number(row.margin_rate)) }
  const valueOf = (key: string) => (key in drafts ? drafts[key] : savedValue(key))
  const change = (key: string, text: string) => setDrafts(state => ({ ...state, [key]: text }))
  const dirtyKeys = Object.keys(drafts).filter(key => drafts[key].trim() !== savedValue(key))
  const invalid = dirtyKeys.some(key => !validRate(drafts[key]))

  /**
   * 서버 MarginRateService.Rates.rate와 같은 순서로 이익율을 찾는다(대분류마다 다를 수 있음).
   * 2026-12-10 사용자 결정: 대분류에서 따로 정한 값은 거래처 '전체'보다 먼저 —
   * 거래처 대분류 → 유형 대분류 → 거래처 공급사 전체 → 거래처 전체 → 유형 공급사 전체 → 유형 기본값 → 0%. skipKey는 건너뛴다('비우면' 계산용).
   */
  const resolveRate = (scope: MarginScope, owner: string, supplierId: number, category: string, skipKey = ''): { rate: number; from: string; own: boolean } => {
    const type = scope === 'ACCOUNT' ? data?.accounts.find(item => item.account_id === owner)?.account_type : null
    const typeOwner = scope === 'ACCOUNT_TYPE' ? owner : type != null ? String(type) : null
    const accountOwner = scope === 'ACCOUNT' ? owner : null
    const order: Array<[MarginScope, string | null, number, string, string]> = []
    if (supplierId && category) order.push(['ACCOUNT', accountOwner, supplierId, category, '대분류'], ['ACCOUNT_TYPE', typeOwner, supplierId, category, '대분류'])
    if (supplierId) order.push(['ACCOUNT', accountOwner, supplierId, '', '공급사 전체'])
    order.push(['ACCOUNT', accountOwner, 0, '', '전체'])
    if (supplierId) order.push(['ACCOUNT_TYPE', typeOwner, supplierId, '', '공급사 전체'])
    order.push(['ACCOUNT_TYPE', typeOwner, 0, '', '전체'])
    for (const [levelScope, levelOwner, sup, cat, label] of order) {
      if (levelOwner == null) continue
      const key = marginKey(levelScope, levelOwner, sup, cat)
      if (key === skipKey) continue
      const text = valueOf(key).trim()
      if (text === '' || !validRate(text)) continue
      const own = key === marginKey(scope, owner, supplierId, category)
      const from = own ? '직접 입력' : levelScope === 'ACCOUNT' ? `이 거래처 ${label}` : `${typeName(Number(levelOwner))} ${label === '전체' ? '기본값' : label}`
      return { rate: Number(text), from, own }
    }
    return { rate: 0, from: '설정 없음(공급가)', own: false }
  }
  /** 이 칸을 비웠을 때 따르는 값 */
  const fallbackFor = (scope: MarginScope, owner: string, supplierId = 0, category = '') =>
    resolveRate(scope, owner, supplierId, category, marginKey(scope, owner, supplierId, category))

  const save = async () => {
    if (!dirtyKeys.length || invalid) return
    const categoryName = (supplierId: number, code: string) => data?.categories.find(item => item.supplier_id === supplierId && item.category_code === code)?.category_name ?? null
    const items: MarginSaveItem[] = dirtyKeys.map(key => {
      const [scope, owner, supplier, category] = key.split('|') as [MarginScope, string, string, string]
      const supplierId = Number(supplier)
      return {
        scope_type: scope, ...(scope === 'ACCOUNT' ? { account_id: owner } : { account_type: Number(owner) }),
        supplier_id: supplierId, category_code: category, category_name: category ? categoryName(supplierId, category) : null, margin_rate: drafts[key].trim(),
      }
    })
    setBusy(true); setMessage('')
    try {
      const saved = await saveMarginRates(items)
      setFailed(false); setMessage(saved ? `이익율 ${saved}건을 저장했습니다. 지금부터 만드는 발주서에 적용됩니다(이미 만든 발주서는 그대로).` : '바뀐 값이 없습니다.')
      setRevision(value => value + 1)
    } catch (error) { setFailed(true); setMessage(error instanceof Error ? error.message : '이익율을 저장하지 못했습니다.') }
    finally { setBusy(false) }
  }

  const rateInput = (key: string, label: string, placeholder = '') => {
    const value = valueOf(key)
    const bad = !validRate(value)
    return <span className={`margin-rates__input${bad ? ' is-bad' : ''}${key in drafts && drafts[key].trim() !== savedValue(key) ? ' is-dirty' : ''}`}>
      <input className="rd-input" inputMode="decimal" aria-label={label} aria-invalid={bad} placeholder={placeholder} value={value} disabled={busy}
        onChange={event => change(key, event.target.value.replace(/[^\d.]/g, ''))} />%
    </span>
  }
  const example = (rate: number) => <span className="rd-muted rd-fs-sm">1,000원 → {won(1000 * (1 + rate / 100))}</span>

  /** 공급사 대분류들의 지금 적용 이익율 분포(예: 20% 10개 · 35% 20개) */
  const rateSummary = (scope: MarginScope, owner: string, supplier: { supplier_id: number; categories: MarginOverview['categories'] }) => {
    const counts = new Map<number, number>()
    for (const category of supplier.categories) {
      const rate = resolveRate(scope, owner, supplier.supplier_id, category.category_code).rate
      counts.set(rate, (counts.get(rate) ?? 0) + 1)
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([rate, count]) => `${pct(rate)} ${count}개`).join(' · ')
  }

  const categoryTable = (scope: MarginScope, owner: string) => suppliers.length === 0
    ? <p className="rd-muted rd-fs-sm">공급사 상품 대분류가 아직 없습니다. 아워홈은 다음 상품 동기화 때, 웰스토리는 반영 SQL 실행 때 채워집니다.</p>
    : suppliers.map(supplier => <div key={supplier.supplier_id} className="margin-rates__supplier">
      <div className="margin-rates__supplier-head">
        <span className={`margin-rates__chip ${supplierClass(supplier.supplier_code)}`}>{supplier.supplier_name}</span>
        <span className="rd-fs-sm">공급사 전체</span>
        {rateInput(marginKey(scope, owner, supplier.supplier_id, ''), `${supplier.supplier_name} 전체 이익율`, `${fallbackFor(scope, owner, supplier.supplier_id).rate}`)}
        <span className="rd-muted rd-fs-sm">적용: {rateSummary(scope, owner, supplier)}</span>
      </div>
      <table className="rd-table margin-rates__table">
        <thead><tr><th>대분류</th><th className="is-num">상품 수</th><th>이익율</th><th>지금 적용</th></tr></thead>
        <tbody>{supplier.categories.map(category => {
          const key = marginKey(scope, owner, supplier.supplier_id, category.category_code)
          const fallback = fallbackFor(scope, owner, supplier.supplier_id, category.category_code)
          const applied = resolveRate(scope, owner, supplier.supplier_id, category.category_code)
          return <tr key={key}>
            <td>{category.category_name || category.category_code}{category.category_name && category.category_name !== category.category_code ? <span className="rd-muted rd-fs-sm"> ({category.category_code})</span> : null}</td>
            <td className="is-num">{category.product_count.toLocaleString('ko-KR')}</td>
            <td>{rateInput(key, `${supplier.supplier_name} ${category.category_name ?? category.category_code} 이익율`, String(fallback.rate))}</td>
            <td className="rd-fs-sm"><strong>{pct(applied.rate)}</strong> <span className="rd-muted">· {applied.from}{applied.own ? ` (비우면 ${pct(fallback.rate)} · ${fallback.from})` : ''}</span></td>
          </tr>
        })}</tbody>
      </table>
    </div>)

  const accountOverrides = (data?.current ?? []).filter(row => row.scope_type === 'ACCOUNT')

  return <div className="margin-rates-page"><TopMenuLayout title="고객사 이익율">
    <div className="rd rd-page rd-margin-rates">
      <header className="rd-page__head"><div><h1 className="rd-sr-only">고객사 이익율</h1></div></header>
      <p className="rd-muted rd-fs-sm margin-rates__lead">현장 화면 금액 = 공급가 × (1 + 이익율), 1원 반올림. 공급사 발주·매입 관리는 공급가 그대로입니다. 발주서를 만들 때 이익율이 고정되어, 바꿔도 이미 만든 발주서는 그대로입니다. 비워 두면 다음 순서를 따릅니다: 거래처 대분류 → 도소매 대분류 → 거래처 공급사 전체 → 거래처 전체 → 유형 공급사 전체 → 유형 기본값 → 공급가. 대분류에서 따로 정한 값은 거래처 '전체'보다 먼저 적용됩니다.</p>
      {message ? <p className={`margin-rates__msg${failed ? ' is-error' : ''}`} role="status">{message}</p> : null}
      <div className="margin-rates__bar">
        <span className="rd-fs-sm">{dirtyKeys.length ? `바뀐 칸 ${dirtyKeys.length}개${invalid ? ' · 0~999.99 숫자만 입력' : ''}` : '바뀐 칸 없음'}</span>
        <button type="button" className="rd-btn" disabled={busy || !dirtyKeys.length} onClick={() => setDrafts({})}>되돌리기</button>
        <button type="button" className="rd-btn is-primary" disabled={busy || !dirtyKeys.length || invalid} onClick={save}>저장</button>
      </div>

      <section className="rd-card rd-page__box">
        <h2 className="rd-h2">거래처별 이익율</h2>
        <p className="rd-muted rd-fs-sm">여기서 거래처를 골라 그 거래처만의 이익율을 넣습니다(위 상단 거래처 선택과 무관). 비워 두면 그 거래처 유형의 기본값을 따릅니다. '이 거래처 전체'를 넣어도 대분류별에서 따로 정한 분류는 그 값이 먼저입니다(이 거래처만 다르게 하려면 아래 대분류 칸에 넣기).</p>
        <div className="margin-rates__pick">
          <input className="rd-input" aria-label="거래처 이름·유형으로 찾기" placeholder="거래처 이름·유형 찾기" value={accountFilter} onChange={event => setAccountFilter(event.target.value)} />
          <select className="rd-input" aria-label="거래처 선택" value={accountId} onChange={event => setAccountId(event.target.value)}>
            <option value="">거래처 선택 ({accountOptions.length}곳)</option>
            {accountGroups.map(([type, rows]) => <optgroup key={type} label={`${typeName(type)} ${rows.length}곳`}>
              {rows.map(item => <option key={item.account_id} value={item.account_id}>[{typeName(item.account_type)}] {item.account_name}</option>)}
            </optgroup>)}
            {accountId && !account && data ? <option value={accountId}>{accountId} (이익율 대상 아님)</option> : null}
          </select>
        </div>
        {account ? <div className="margin-rates__account">
          <div className="margin-rates__supplier-head">
            <strong>{account.account_name}</strong><span className={`margin-rates__type is-type-${account.account_type}`}>{typeName(account.account_type)}</span>
            <span className="rd-fs-sm">이 거래처 전체</span>
            {rateInput(marginKey('ACCOUNT', account.account_id), `${account.account_name} 전체 이익율`, String(fallbackFor('ACCOUNT', account.account_id).rate))}
            <span className="rd-muted rd-fs-sm">비우면 {pct(fallbackFor('ACCOUNT', account.account_id).rate)} · {fallbackFor('ACCOUNT', account.account_id).from}</span>
          </div>
          {account.account_type === WHOLESALE ? categoryTable('ACCOUNT', account.account_id) : null}
        </div> : null}
        <h3 className="margin-rates__sub">개별 설정이 있는 거래처 {accountOverrides.length}건</h3>
        {accountOverrides.length ? <div className="rd-page__scroll" tabIndex={0} role="region" aria-label="거래처 개별 이익율">
          <table className="rd-table margin-rates__table">
            <thead><tr><th>거래처</th><th>공급사</th><th>대분류</th><th className="is-num">이익율</th><th>설정</th><th aria-label="고치기" /></tr></thead>
            <tbody>{accountOverrides.map(row => <tr key={row.margin_rate_id}>
              <td>{row.account_name ?? row.account_id} <span className="rd-muted rd-fs-sm">{typeName(data?.accounts.find(item => item.account_id === String(row.account_id))?.account_type)}</span></td>
              <td>{row.supplier_id ? row.supplier_name : '전체'}</td>
              <td>{row.category_code ? (row.category_name || row.category_code) : '전체'}</td>
              <td className="is-num">{pct(row.margin_rate)}</td>
              <td className="rd-muted rd-fs-sm">{row.created_at} · {row.user_id ?? ''}</td>
              <td><button type="button" className="rd-btn" onClick={() => setAccountId(String(row.account_id))}>고치기</button></td>
            </tr>)}</tbody>
          </table>
        </div> : <p className="rd-muted rd-fs-sm">없음</p>}
      </section>

      <section className="rd-card rd-page__box">
        <h2 className="rd-h2">거래처 유형 기본값</h2>
        <p className="rd-muted rd-fs-sm">그 유형의 모든 거래처에 적용됩니다(새 거래처 포함). 거래처 개별 값이 있으면 개별 값이 먼저입니다.</p>
        <table className="rd-table margin-rates__table">
          <thead><tr><th>유형</th><th>이익율</th><th>예시</th><th>설정</th></tr></thead>
          <tbody>{(data?.account_types ?? []).map(type => {
            const key = marginKey('ACCOUNT_TYPE', String(type.account_type))
            const value = valueOf(key)
            const row = current.get(key)
            return <tr key={type.account_type}>
              <td>{type.name}{type.account_type === WHOLESALE ? <span className="rd-muted rd-fs-sm"> (대분류별은 아래)</span> : null}</td>
              <td>{rateInput(key, `${type.name} 기본 이익율`, '0')}</td>
              <td>{validRate(value) && value.trim() ? example(Number(value)) : <span className="rd-muted rd-fs-sm">공급가 그대로</span>}</td>
              <td className="rd-muted rd-fs-sm">{row ? `${row.created_at} · ${row.user_id ?? ''}` : ''}</td>
            </tr>
          })}</tbody>
        </table>
      </section>

      <section className="rd-card rd-page__box">
        <h2 className="rd-h2">대분류별</h2>
        <p className="rd-muted rd-fs-sm">공급사 상품 대분류별 기본 이익율(도소매 거래처에 적용). 거래처 하나만 다르게 하려면 위 '거래처별 이익율'에서 거래처를 골라 넣습니다. 웰스토리와 아워홈은 분류 체계가 달라 따로 정합니다.</p>
        {categoryTable('ACCOUNT_TYPE', String(WHOLESALE))}
      </section>

      <section className="rd-card rd-page__main">
        <h2 className="rd-h2">변경 이력</h2>
        <div className="rd-page__scroll" tabIndex={0} role="region" aria-label="이익율 변경 이력">
          <table className="rd-table margin-rates__table">
            <thead><tr><th>일시</th><th>대상</th><th>공급사</th><th>대분류</th><th className="is-num">이익율</th><th>담당</th></tr></thead>
            <tbody>{history.slice(0, 100).map(row => <tr key={row.margin_rate_id}>
              <td>{row.created_at}</td>
              <td>{row.scope_type === 'ACCOUNT' ? (row.account_name ?? row.account_id) : `${typeName(row.account_type)} 기본값`}</td>
              <td>{row.supplier_id ? row.supplier_name : '전체'}</td>
              <td>{row.category_code ? (row.category_name || row.category_code) : '전체'}</td>
              <td className="is-num">{row.margin_rate == null ? '해제' : pct(row.margin_rate)}</td>
              <td>{row.user_id ?? ''}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>
    </div>
  </TopMenuLayout></div>
}

import { useCallback, useEffect, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useSearchParams } from 'react-router-dom'
import TopMenuLayout from '../../components/TopMenuLayout'
import TouchLayout from '../../mobile/TouchLayout'
import DeadlineAlertSlot from '../../components/DeadlineAlertSlot'
import { OrderStatusBadge } from '../../components/WorkspaceTheme'
import { workspaceAccountId } from '../../features/workspace/workspaceAccount'
import { ORDER_STATUS_LABELS as labels, type OrderItem } from '../../features/order/usePurchaseOrders'
import { changeOrder, getOrderHistory, itemChangeable, type ChangeResult, type HistoryOrder } from '../../api/orderHistory'
import { confirmDialog, showAlert } from '../../utils/dialog'
import { vendorSections } from './vendorSections'
import OrderHistoryPrint from './OrderHistoryPrint'
import './PurchaseOrderManager.css'
import './PurchaseOrderWeek.css'
import './OrderHistoryManager.css'

const kstDay = (offset = 0) => { const d = new Date(Date.now() + 9 * 3600_000); d.setUTCDate(d.getUTCDate() + offset); return d.toISOString().slice(0, 10) }
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const dayLabel = (value: string) => { const d = new Date(`${value}T00:00:00`); return `${d.getMonth() + 1}/${d.getDate()}(${WEEKDAYS[d.getDay()]})` }
const money = (value?: number) => Math.round(Number(value || 0)).toLocaleString('ko-KR')
const qtyText = (value: number) => Number(value || 0).toLocaleString('ko-KR', { maximumFractionDigits: 3 })
const live = (order: HistoryOrder) => order.items.filter(item => !['FAILED', 'CANCELED'].includes(item.item_status))
const CHANGE_STATUS: Record<string, { text: string; tone: string }> = {
  APPLIED: { text: '반영', tone: 'done' }, REJECTED: { text: '거절', tone: 'urgent' }, UNKNOWN: { text: '확인 필요', tone: 'warn' },
}
type SupplierFilter = '' | 'WELSTORY' | 'OURHOME'

/**
 * 주문내역관리(2026-12-18 사용자 요청). 보낸 주문을 납품일 기간으로 보고, 품목 수량을 고치거나 필요 없는 품목을 취소하면
 * 공급사(웰스토리·아워홈)에 바로 주문변경으로 보낸다. 주문내역서는 한 문서로 뽑고 안에서 공급사 영역만 나눈다.
 * 입고·검수 처리는 발주서·입고 관리에서 한다.
 */
export default function OrderHistoryManager({ shell = 'pc' }: { shell?: 'pc' | 'tablet' }) {
  const [params] = useSearchParams()
  const accountId = workspaceAccountId(params)
  const [from, setFrom] = useState(() => kstDay())
  const [to, setTo] = useState(() => kstDay(7))
  const [supplier, setSupplier] = useState<SupplierFilter>('')
  const [orders, setOrders] = useState<HistoryOrder[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [printing, setPrinting] = useState(false)

  const load = useCallback(async () => {
    if (!accountId) return
    setLoading(true); setError('')
    try { setOrders((await getOrderHistory(accountId, from, to)).orders); setDrafts({}) }
    catch (e) { setError(e instanceof Error ? e.message : '주문내역을 불러오지 못했습니다.') }
    finally { setLoading(false) }
  }, [accountId, from, to])
  useEffect(() => { void load() }, [load])

  const shown = useMemo(() => orders.filter(order => !supplier || order.supplier_code === supplier)
    .filter(order => order.items.length > 0), [orders, supplier])
  const sections = useMemo(() => vendorSections(shown), [shown])
  const totalOf = (list: HistoryOrder[]) => list.reduce((sum, order) => sum + live(order).reduce((s, item) => s + Number(item.line_amount || 0), 0), 0)
  const itemCount = shown.reduce((sum, order) => sum + live(order).length, 0)

  const key = (order: HistoryOrder, item: OrderItem) => `${order.purchase_order_id}:${item.client_ord_item}`
  const draftOf = (order: HistoryOrder, item: OrderItem) => drafts[key(order, item)] ?? String(Number(item.order_qty))
  const dirty = (order: HistoryOrder, item: OrderItem) => {
    const value = drafts[key(order, item)]
    return value !== undefined && value.trim() !== '' && Number(value) !== Number(item.order_qty)
  }

  const send = async (order: HistoryOrder, changes: Array<{ client_ord_item: string; order_qty: number }>, question: string, danger = false) => {
    if (!(await confirmDialog(`${question}\n\n${order.supplier_name}에 바로 주문변경으로 보냅니다.`, { title: '주문 변경', confirmText: '공급사에 반영', danger }))) return
    setBusyId(order.purchase_order_id)
    try {
      const result = await changeOrder(accountId, order.purchase_order_id, changes)
      await showResult(result)
      await load()
    } catch (e) {
      void showAlert('error', '주문을 바꾸지 못했습니다', e instanceof Error ? e.message : '')
    } finally { setBusyId('') }
  }
  const changeQty = (order: HistoryOrder, item: OrderItem) => {
    const next = Number(draftOf(order, item))
    if (!Number.isFinite(next) || next < 0) { void showAlert('warning', '수량을 확인해 주세요'); return }
    void send(order, [{ client_ord_item: item.client_ord_item, order_qty: next }],
      next === 0 ? `${item.product_name}\n수량 0 → 이 품목을 취소합니다.` : `${item.product_name}\n${qtyText(item.order_qty)} → ${qtyText(next)} ${item.order_unit}`, next === 0)
  }
  const cancelItem = (order: HistoryOrder, item: OrderItem) =>
    void send(order, [{ client_ord_item: item.client_ord_item, order_qty: 0 }], `${item.product_name} ${qtyText(item.order_qty)}${item.order_unit}\n이 품목을 취소합니다.`, true)
  const cancelOrder = (order: HistoryOrder) => {
    const targets = order.items.filter(itemChangeable)
    if (!targets.length) return
    void send(order, targets.map(item => ({ client_ord_item: item.client_ord_item, order_qty: 0 })),
      `${order.site_name || order.supplier_name} ${dayLabel(order.requested_delivery_date)} 납품 주문의 ${targets.length}품목을 모두 취소합니다.`, true)
  }

  const print = () => {
    if (!shown.length) return
    flushSync(() => setPrinting(true))
    const name = (shown[0]?.account_name || localStorage.getItem('account_name') || accountId).replace(/[\\/:*?"<>|]+/g, ' ').trim()
    const previousTitle = document.title
    document.title = `${name}_주문내역서_${from}${from === to ? '' : `~${to}`}`
    try { window.print() } finally { document.title = previousTitle; setPrinting(false) }
  }

  const range = (a: number, b: number) => { setFrom(kstDay(a)); setTo(kstDay(b)) }
  const content = <div className="rd rd-recv rd-ohm">
    <header className="rd-recv__head">
      <h1 className="rd-sr-only">주문내역관리</h1>
      <div className="rd-recv__head-actions">
        {accountId ? <Link className="rd-btn" to={`/order_manager/orders?${new URLSearchParams({ account_id: accountId })}`}>발주서·입고 관리</Link> : null}
        <button type="button" className="rd-btn is-primary" disabled={loading || !shown.length} title="조회한 주문을 한 문서로 인쇄(웰스토리·아워홈 영역 구분)" onClick={print}>주문내역서 인쇄</button>
      </div>
      <DeadlineAlertSlot />
    </header>

    <section className="rd-card rd-ohm__filters" aria-label="조회 조건">
      <div className="rd-ohm__range">
        <span className="rd-ohm__label">납품일</span>
        <input type="date" aria-label="납품일 시작" value={from} onChange={e => setFrom(e.target.value)} />
        <span aria-hidden="true">~</span>
        <input type="date" aria-label="납품일 끝" value={to} min={from} onChange={e => setTo(e.target.value)} />
        <div className="rd-ohm__quick" role="group" aria-label="빠른 기간">
          <button type="button" onClick={() => range(0, 0)}>오늘</button>
          <button type="button" onClick={() => range(1, 1)}>내일</button>
          <button type="button" onClick={() => range(0, 7)}>일주일</button>
        </div>
      </div>
      <div className="rd-seg rd-ohm__suppliers" role="tablist" aria-label="공급사">
        {([['', '전체'], ['WELSTORY', '웰스토리'], ['OURHOME', '아워홈']] as const).map(([code, label]) =>
          <button key={code || 'all'} type="button" role="tab" aria-selected={supplier === code} className={supplier === code ? 'is-active' : ''} onClick={() => setSupplier(code)}>{label}</button>)}
      </div>
      <button type="button" className="rd-btn is-primary rd-ohm__search" disabled={loading} onClick={() => void load()}>{loading ? '조회 중…' : '조회'}</button>
    </section>

    {error ? <p className="rd-recv__message rd-text-warn" role="alert">{error}</p> : null}

    <div className="rd-ohm__summary" role="status">
      <span className="rd-ohm__stat"><small>주문</small><b>{shown.length}</b>건</span>
      <span className="rd-ohm__stat"><small>품목</small><b>{itemCount}</b>개</span>
      <span className="rd-ohm__stat is-total"><small>총 금액</small><b>{money(totalOf(shown))}</b>원</span>
      {sections.map(section => <span key={section.key} className={`rd-ohm__vendor-sum is-${section.code}`}>{section.name} {money(totalOf(section.orders))}원</span>)}
    </div>
    <p className="rd-ohm__hint rd-fs-sm rd-muted">수량을 고치고 <b>변경</b>을 누르거나 <b>취소</b>를 누르면 공급사에 바로 주문변경으로 보내요. 웰스토리는 마감(주문 확정) 전까지, 입고·검수완료한 주문은 바꿀 수 없어요.</p>

    {sections.map(section => <section key={section.key} className={`rd-ohm__vendor is-${section.code}`} aria-label={`${section.name} 주문`}>
      <h2 className="rd-ohm__band"><span>{section.name}</span><small>주문 {section.orders.length}건 · {section.orders.reduce((s, order) => s + live(order).length, 0)}품목 · {money(totalOf(section.orders))}원</small></h2>
      {section.orders.map(order => {
        const busy = busyId === order.purchase_order_id
        const canCancelAll = order.changeable && order.items.some(itemChangeable)
        return <article key={order.purchase_order_id} className={`rd-card rd-ohm__order${order.changeable ? '' : ' is-locked'}`}>
          <header className="rd-ohm__order-head">
            <div className="rd-ohm__order-title">
              <strong className="rd-fs-md">{dayLabel(order.requested_delivery_date)} 납품 · {order.site_name || order.sold_to}</strong>
              <span className="rd-muted rd-fs-sm">주문번호 {order.client_ord} · {live(order).length}품목 · {money(live(order).reduce((s, item) => s + Number(item.line_amount || 0), 0))}원</span>
            </div>
            <div className="rd-ohm__order-side">
              <OrderStatusBadge status={order.status} label={labels[order.status] || order.status} />
              {canCancelAll ? <button type="button" className="rd-btn rd-ohm__danger" disabled={busy} onClick={() => cancelOrder(order)}>주문 전체 취소</button> : null}
            </div>
          </header>
          {!order.changeable && order.change_block_reason ? <p className="rd-ohm__lock">{order.change_block_reason}</p> : null}
          <div className="rd-ohm__table"><table>
            <thead><tr><th>상품</th><th className="is-num">단가</th><th className="is-num rd-ohm__qty-head">수량</th><th className="is-num">금액</th><th className="is-center">상태</th><th className="rd-ohm__actions-head"><span className="rd-sr-only">변경</span></th></tr></thead>
            <tbody>{order.items.map(item => {
              const editable = order.changeable && itemChangeable(item)
              const canceled = item.item_status === 'CANCELED'
              const changed = dirty(order, item)
              const draft = draftOf(order, item)
              return <tr key={item.client_ord_item} className={`${canceled || item.item_status === 'FAILED' ? 'is-off' : ''}${changed ? ' is-dirty' : ''}`}>
                <td><span className="rd-ohm__name"><b>{item.product_name}</b>{item.product_spec ? <span className="rd-ohm__spec">{item.product_spec}</span> : null}</span><small className="rd-muted">{item.supplier_item_code}</small></td>
                <td className="is-num">{money(item.unit_price_snapshot)}원</td>
                <td className="is-num">{editable
                  ? <label className="rd-ohm__qty"><input type="number" inputMode="decimal" min={0} step="any" aria-label={`${item.product_name} 수량`} value={draft} disabled={busy}
                      onChange={e => setDrafts(current => ({ ...current, [key(order, item)]: e.target.value }))} /><span>{item.order_unit}</span></label>
                  : <span>{qtyText(item.order_qty)} {item.order_unit}</span>}</td>
                <td className="is-num">{changed ? <><s className="rd-muted">{money(item.line_amount)}</s> <b>{money(Number(draft) * Number(item.unit_price_snapshot || 0))}원</b></> : `${money(item.line_amount)}원`}</td>
                <td className="is-center"><OrderStatusBadge status={item.item_status} label={labels[item.item_status] || item.item_status} /></td>
                <td className="rd-ohm__actions">{editable ? <>
                  {changed ? <>
                    <button type="button" className="rd-btn is-primary" disabled={busy} onClick={() => changeQty(order, item)}>변경</button>
                    <button type="button" className="rd-btn is-ghost" disabled={busy} onClick={() => setDrafts(current => { const next = { ...current }; delete next[key(order, item)]; return next })}>되돌리기</button>
                  </> : <button type="button" className="rd-btn rd-ohm__danger" disabled={busy} onClick={() => cancelItem(order, item)}>취소</button>}
                </> : null}</td>
              </tr>
            })}</tbody>
          </table></div>
          {order.changes.length ? <details className="rd-ohm__changes">
            <summary>변경 이력 {order.changes.length}건</summary>
            <ul>{order.changes.map(change => { const status = CHANGE_STATUS[change.change_status] ?? { text: change.change_status, tone: 'wait' }
              return <li key={change.change_id}>
                <span className={`rd-ohm__change-tag is-${status.tone}`}>{status.text}</span>
                <span className="rd-ohm__change-text">{change.product_name} · {change.change_type === 'CANCEL' ? '취소' : `${qtyText(change.before_qty)} → ${qtyText(change.after_qty)} ${change.order_unit}`}
                  {change.supplier_message ? <small className="rd-muted"> · {change.supplier_message}</small> : null}</span>
                <small className="rd-muted">{change.created_at}{change.user_id ? ` · ${change.user_id}` : ''}</small>
              </li> })}</ul>
          </details> : null}
        </article>
      })}
    </section>)}
    {!sections.length ? <p className="rd-order__empty">{loading ? '주문내역을 불러오고 있어요.' : '이 기간에 주문한 내역이 없어요.'}</p> : null}
  </div>

  return <div className="purchase-orders">
    {shell === 'tablet' ? <TouchLayout title="주문내역관리" pcContent>{content}</TouchLayout> : <TopMenuLayout title="주문내역관리">{content}</TopMenuLayout>}
    {printing ? <OrderHistoryPrint orders={shown} from={from} to={to} accountId={accountId} /> : null}
  </div>
}

async function showResult(result: ChangeResult) {
  const lines = (result.lines ?? []).map(line => `${line.status === 'APPLIED' ? '✓' : line.status === 'REJECTED' ? '✕' : '?'} ${line.product_name}: ${line.change_type === 'CANCEL' ? '취소' : `${line.before_qty} → ${line.after_qty}`}${line.message ? ` (${line.message})` : ''}`)
  const type = result.rejected === 0 && result.unknown === 0 ? 'success' : result.applied > 0 ? 'warning' : 'error'
  await showAlert(type, result.message, lines.join('\n'))
}

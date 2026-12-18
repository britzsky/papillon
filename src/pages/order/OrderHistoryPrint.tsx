import { createPortal } from 'react-dom'
import type { HistoryOrder } from '../../api/orderHistory'
import { vendorSections } from './vendorSections'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const withWeekday = (date: string) => { const d = new Date(`${date}T00:00:00`); return Number.isNaN(d.getTime()) ? date : `${date} (${WEEKDAYS[d.getDay()]})` }
const qty = (value: number) => Number(value || 0).toLocaleString('ko-KR', { maximumFractionDigits: 3 })
const money = (value?: number) => Math.round(Number(value || 0)).toLocaleString('ko-KR')
/** 문서에 싣는 품목: 취소·실패는 빼고(지금 주문된 것만), 빠진 수는 발주서 제목 옆에 적는다 */
const live = (order: HistoryOrder) => order.items.filter(item => !['FAILED', 'CANCELED'].includes(item.item_status))
const orderTotal = (order: HistoryOrder) => live(order).reduce((sum, item) => sum + Number(item.line_amount || 0), 0)

/**
 * 주문내역서(A4 세로, 인쇄할 때만 보임, 2026-12-18 사용자 요청). 조회한 납품일 기간의 주문을 한 장(한 문서)으로 뽑고,
 * 안에서 웰스토리·아워홈 영역을 나눈다 — 두 번 뽑지 않게. 금액은 지금 주문 수량 기준(주문 변경 반영).
 * 발주서 인쇄 규칙(supplier-order-print, PurchaseOrderManager.css)을 쓴다.
 */
export default function OrderHistoryPrint({ orders, from, to, accountId }: { orders: HistoryOrder[]; from: string; to: string; accountId: string }) {
  const printedAt = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16)
  const sections = vendorSections(orders.filter(order => live(order).length > 0))
  const grand = sections.reduce((sum, section) => sum + section.orders.reduce((s, order) => s + orderTotal(order), 0), 0)
  const itemCount = sections.reduce((sum, section) => sum + section.orders.reduce((s, order) => s + live(order).length, 0), 0)
  return createPortal(<article id="supplier-order-print" className="supplier-order-print order-history-print vendor-doc">
    <header className="po-doc__head">
      <h1>주 문 내 역 서</h1>
      <table className="po-doc__approval" aria-label="결재"><tbody>
        <tr><th rowSpan={2}>결<br />재</th><th>담 당</th><th>확 인</th></tr>
        <tr><td /><td /></tr>
      </tbody></table>
    </header>
    <table className="po-doc__info insp-doc__info"><tbody>
      <tr><th>납 품 일</th><td><strong>{from === to ? withWeekday(from) : `${withWeekday(from)} ~ ${withWeekday(to)}`}</strong></td><th>거 래 처</th><td>{orders[0]?.account_name || accountId}</td></tr>
      <tr><th>공 급 사</th><td>{sections.map(section => `${section.name} ${money(section.orders.reduce((s, order) => s + orderTotal(order), 0))}원`).join(' · ') || '-'}</td><th>출력일시</th><td>{printedAt}</td></tr>
      <tr><th>합 계</th><td colSpan={3}><strong>{money(grand)}원</strong> (주문 {sections.reduce((s, section) => s + section.orders.length, 0)}건 · {itemCount}품목)</td></tr>
    </tbody></table>
    {sections.map(section => {
      const subtotal = section.orders.reduce((s, order) => s + orderTotal(order), 0)
      return <section key={section.key} className={`vendor-doc__vendor is-${section.code}`}>
        <h2 className="vendor-doc__band">{section.name}<small>주문 {section.orders.length}건 · {section.orders.reduce((s, order) => s + live(order).length, 0)}품목 · {money(subtotal)}원</small></h2>
        {section.orders.map(order => {
          const dropped = order.items.length - live(order).length
          return <section key={order.purchase_order_id} className="insp-doc__supplier">
            <h3>{withWeekday(order.requested_delivery_date)} 납품 · {order.site_name || order.supplier_name}<small>주문번호 {order.client_ord}{dropped ? ` · 취소 ${dropped}품목 제외` : ''}{order.changes.some(change => change.change_status === 'APPLIED') ? ' · 주문 변경 반영' : ''}</small></h3>
            <table className="po-doc__items">
              <thead><tr><th>No</th><th>상품코드</th><th>상품명</th><th>수량</th><th>단위</th><th>단가</th><th>금액</th></tr></thead>
              <tbody>{live(order).map((item, index) => <tr key={item.client_ord_item}>
                <td className="is-center">{index + 1}</td><td>{item.supplier_item_code}</td><td className="is-name">{item.product_name}{item.product_spec ? ` (${item.product_spec})` : ''}</td>
                <td className="is-number"><strong>{qty(item.order_qty)}</strong></td><td className="is-center">{item.order_unit}</td>
                <td className="is-number">{money(item.unit_price_snapshot)}</td><td className="is-number">{money(item.line_amount)}</td>
              </tr>)}</tbody>
            </table>
            <p className="vendor-doc__subtotal">소계 <strong>{money(orderTotal(order))}원</strong></p>
          </section>
        })}
      </section>
    })}
    {!sections.length ? <p>이 기간에 주문한 품목이 없습니다.</p> : null}
    <section className="po-doc__notes">
      <h2>비 고</h2>
      <ul>
        <li>금액은 주문 당시 공급사 판가 × 지금 주문 수량입니다(주문내역관리에서 바꾼 수량 반영). 과세 품목 세액은 공급사 정산 기준입니다.</li>
        <li>취소한 품목은 싣지 않았습니다. 변경 이력은 주문내역관리 화면에서 볼 수 있습니다.</li>
      </ul>
    </section>
    <footer className="po-doc__foot">더채움 발주 시스템 · 주문내역서 · {from}{from === to ? '' : ` ~ ${to}`}</footer>
  </article>, document.body)
}

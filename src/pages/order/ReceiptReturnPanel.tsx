import { useCallback, useEffect, useRef, useState } from 'react'
import { getReceiptReturns, registerReceiptReturn, type ReceiptReturnList, type ReturnableReceipt } from '../../api/receiving'
import { newRequestKey } from '../../utils/requestKey'
import { confirmDialog } from '../../utils/dialog'

const kstToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10)
const qtyText = (value: number | null | undefined) => String(Math.round(Number(value || 0) * 1000) / 1000)
const money = (value: number) => Math.round(Number(value || 0)).toLocaleString('ko-KR')

/** 반품할 수 있는 최대 수량(발주단위): 입고 줄 남은 수량과 LOT 잔량(이미 쓰거나 버린 것 제외) 중 작은 것 */
function maxReturn(row: ReturnableReceipt) {
  const byLine = Number(row.returnable_qty || 0)
  if (row.lot_remaining_base_qty == null || !Number(row.base_received_qty)) return byLine
  const perUnit = Number(row.base_received_qty) / Number(row.received_qty)
  return Math.max(0, Math.min(byLine, Math.floor((Number(row.lot_remaining_base_qty) / perUnit) * 1000) / 1000))
}

/**
 * 입고 후 공급사 반품(2026-12-08). 발주서 입고 줄마다 반품 수량을 넣고 사유와 함께 확정한다.
 * 재고·LOT·매입 금액에서 입고 단가로 빠지고, 그 수량은 다시 입고 대기(교환품이 오면 입고, 안 오면 결품).
 */
export default function ReceiptReturnPanel({ accountId, purchaseOrderId, supplierName, onDone }: {
  accountId: string; purchaseOrderId: string; supplierName: string; onDone: () => void | Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<ReceiptReturnList | null>(null)
  const [quantities, setQuantities] = useState<Record<number, string>>({})
  const [reason, setReason] = useState('')
  const [returnDate, setReturnDate] = useState(kstToday)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const request = useRef<{ signature: string; key: string } | null>(null)

  const load = useCallback(async () => {
    setMessage('')
    try { setData(await getReceiptReturns(accountId, purchaseOrderId)) } catch (e) { setMessage(e instanceof Error ? e.message : '입고 내역을 불러오지 못했습니다.') }
  }, [accountId, purchaseOrderId])
  useEffect(() => { setOpen(false); setData(null); setQuantities({}); setReason(''); request.current = null }, [purchaseOrderId])
  useEffect(() => { if (open) void load() }, [open, load])

  const items = (data?.receipts || []).map(row => ({ row, qty: Number(quantities[row.goods_receipt_item_id] || 0) })).filter(x => x.qty > 0)
  const over = items.find(x => x.qty > maxReturn(x.row))

  const submit = async () => {
    if (!items.length) { setMessage('반품할 수량을 넣어 주세요.'); return }
    if (over) { setMessage(`${over.row.product_name}: 반품할 수 있는 수량은 ${qtyText(maxReturn(over.row))}${over.row.order_unit}까지예요.`); return }
    if (!reason.trim()) { setMessage('반품 사유를 적어 주세요.'); return }
    const lines = items.map(x => `${x.row.product_name} ${qtyText(x.qty)}${x.row.order_unit}`).join(', ')
    if (!(await confirmDialog(`${supplierName}에 ${lines}을(를) 반품할까요? 재고·매입 금액에서 빠지고, 그 수량은 다시 입고 대기가 됩니다.`))) return
    const body = { account_id: accountId, purchase_order_id: purchaseOrderId, return_date: returnDate, reason: reason.trim(), user_id: localStorage.getItem('user_id') || '',
      items: items.map(x => ({ goods_receipt_item_id: x.row.goods_receipt_item_id, return_qty: x.qty })) }
    // 같은 내용 재시도는 같은 키(서버가 두 번 빼지 않음), 내용이 바뀌면 새 키
    const signature = JSON.stringify(body)
    if (request.current?.signature !== signature) request.current = { signature, key: newRequestKey() }
    setBusy(true); setMessage('')
    try {
      await registerReceiptReturn({ ...body, return_key: request.current.key })
      request.current = null; setQuantities({}); setReason('')
      setMessage(`반품했어요: ${lines}. 교환품이 오면 입고하고, 안 오면 결품으로 닫아 주세요.`)
      await load(); await onDone()
    } catch (e) { setMessage(e instanceof Error ? e.message : '반품을 처리하지 못했습니다.') } finally { setBusy(false) }
  }

  return <section className="rd-recv__return" aria-label="입고 후 반품">
    <div className="rd-recv__return-head">
      <b className="rd-fs-sm">입고 후 반품</b>
      <span className="rd-muted rd-fs-xs">들어온 뒤 불량·파손 등으로 공급사에 돌려보낸 수량 · 재고·매입 금액에서 입고 단가로 빠져요</span>
      <button type="button" className="rd-btn is-ghost" onClick={() => setOpen(v => !v)}>{open ? '닫기' : '반품하기'}</button>
    </div>
    {open ? <>
      {data && !data.receipts.length ? <p className="rd-muted rd-fs-sm">재고에 들어간 입고 내역이 없어요.</p> : null}
      {data?.receipts.length ? <div className="rd-recv__table"><table>
        <thead><tr><th>상품</th><th>입고일</th><th className="is-num">입고</th><th className="is-num">이미 반품</th><th className="is-num">남은 재고(이 입고분)</th><th className="is-num">반품 수량</th></tr></thead>
        <tbody>{data.receipts.map(row => { const max = maxReturn(row); const qty = quantities[row.goods_receipt_item_id] || ''
          return <tr key={row.goods_receipt_item_id} className={Number(qty) > max ? 'is-diff' : ''}>
            <td><strong>{row.product_name}</strong><small className="rd-muted">{row.supplier_item_code}</small></td>
            <td>{row.receipt_date}</td>
            <td className="is-num">{qtyText(row.received_qty)} {row.order_unit}</td>
            <td className="is-num">{Number(row.returned_qty) > 0 ? `${qtyText(row.returned_qty)} ${row.order_unit}` : '—'}</td>
            <td className="is-num">{row.lot_remaining_base_qty == null ? '—' : `${qtyText(row.lot_remaining_base_qty)} ${row.base_unit}`}</td>
            <td className="is-num"><input className="rd-input rd-recv__qty" type="number" min="0" step="0.001" max={max} disabled={busy || max <= 0}
              aria-label={`${row.product_name} 반품 수량`} placeholder={max > 0 ? `최대 ${qtyText(max)}` : '불가'} value={qty}
              onChange={e => setQuantities(q => ({ ...q, [row.goods_receipt_item_id]: e.target.value }))} /> {row.order_unit}</td>
          </tr> })}</tbody>
      </table></div> : null}
      {data?.receipts.length ? <div className="rd-recv__return-form">
        <label className="rd-fs-sm">반품일<input className="rd-input" type="date" value={returnDate} onChange={e => setReturnDate(e.target.value)} /></label>
        <label className="rd-fs-sm">사유<input className="rd-input" maxLength={300} placeholder="예: 포장 파손, 신선도 불량" value={reason} onChange={e => setReason(e.target.value)} /></label>
        <button type="button" className="rd-btn is-primary" disabled={busy || !items.length} onClick={() => void submit()}>반품 확정{items.length ? ` · ${items.length}품목` : ''}</button>
      </div> : null}
      {data?.returns.length ? <div className="rd-recv__return-history">
        <b className="rd-fs-sm">반품 내역</b>
        <ul>{data.returns.map(r => <li key={r.goods_receipt_item_id} className="rd-fs-sm">{r.return_date} · {r.product_name} {qtyText(r.return_qty)}{r.order_unit} · {money(r.supply_amount)}원{r.reason ? ` · ${r.reason}` : ''}</li>)}</ul>
      </div> : null}
    </> : null}
    {message ? <p className="rd-fs-sm rd-text-warn" role="status">{message}</p> : null}
  </section>
}

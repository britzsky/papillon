import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { getMealOrderBasis, type MealOrderBasis } from '../../api/mealCancel'
import { formatQty } from '../../utils/formatQty'

/**
 * 끼니 취소 창(사유 필수, 2026-12-18 사용자 결정). 취소해도 지우지 않고 취소 이력에 남긴다.
 * 이 끼니 때문에 들어간 발주는 자동으로 취소하지 않고 보여만 준다(줄이거나 취소는 주문내역관리에서).
 */
const REASONS = ['고객사 요청으로 식사 취소', '행사·휴무로 식사 없음', '인원 없음']
const MAX = 200

export default function MealCancelDialog({ accountId, mealServiceId, label, menus, busy, onConfirm, onClose }: {
  accountId: string; mealServiceId: number; label: string; menus: string[]; busy: boolean; onConfirm: (reason: string) => void; onClose: () => void
}) {
  const [reason, setReason] = useState('')
  const [basis, setBasis] = useState<MealOrderBasis[] | null>(null)
  useEffect(() => {
    let alive = true
    getMealOrderBasis(accountId, mealServiceId).then(rows => { if (alive) setBasis(rows) }).catch(() => { if (alive) setBasis([]) })
    return () => { alive = false }
  }, [accountId, mealServiceId])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const ok = reason.trim().length > 0
  return createPortal(
    <div className="table-meals-modal-backdrop" role="presentation" onClick={onClose}>
      <section className="table-meals-modal tma-modal" role="dialog" aria-modal="true" aria-labelledby="meal-cancel-title" onClick={event => event.stopPropagation()}>
        <div className="table-meals-modal__header">
          <div>
            <p className="table-meals-modal__eyebrow">Cancel Meal</p>
            <h2 id="meal-cancel-title">{label} 끼니 취소</h2>
          </div>
          <span>지우지 않고 사유와 함께 취소 이력에 남깁니다.</span>
        </div>
        <div className="table-meals-modal__body">
          {menus.length ? <p className="tma-menus"><b>메뉴</b> {menus.join(' · ')}</p> : null}
          <label className="table-meals-modal__field">
            <span>취소 사유 <em className="tma-required">필수</em></span>
            <div className="tma-reasons" role="group" aria-label="자주 쓰는 사유">
              {REASONS.map(item => <button key={item} type="button" className={reason === item ? 'is-on' : undefined} onClick={() => setReason(item)}>{item}</button>)}
            </div>
            <textarea value={reason} maxLength={MAX} rows={3} placeholder="예) 고객사 요청으로 석식 취소" onChange={event => setReason(event.target.value)} />
            <small className="tma-count">{reason.length}/{MAX}</small>
          </label>
          <div className="tma-basis">
            <strong>이 끼니 때문에 발주한 품목</strong>
            {basis == null ? <p>확인하는 중…</p>
              : basis.length === 0 ? <p>이 끼니 기준으로 발주한 품목이 없어요.</p>
              : <>
                <p>발주는 자동으로 취소되지 않아요. 필요 없으면 주문내역관리에서 수량을 줄이거나 취소하세요(공급사에 바로 반영).</p>
                <ul>
                  {basis.map(row => <li key={`${row.purchase_order_id}-${row.client_ord_item}`}>
                    <span>{row.product_name || row.ingredient_name}</span>
                    <span>{formatQty(row.order_qty, row.order_unit)} · 입고일 {row.delivery_date ? row.delivery_date.slice(5, 10).replace('-', '/') : '-'}</span>
                  </li>)}
                </ul>
              </>}
          </div>
        </div>
        <div className="table-meals-modal__actions">
          <button type="button" className="table-meals-modal__button is-secondary tma-button" onClick={onClose}>닫기</button>
          <button type="button" className="table-meals-modal__button is-danger tma-button" disabled={!ok || busy} onClick={() => onConfirm(reason.trim())}>{busy ? '취소하는 중…' : '끼니 취소'}</button>
        </div>
      </section>
    </div>,
    document.body,
  )
}

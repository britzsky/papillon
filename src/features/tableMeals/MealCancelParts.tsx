import { Link } from 'react-router-dom'
import { mealLabel, type CancelCell, type useMealCancel } from './useMealCancel'

/** 끼니 취소(2026-12-18) 화면 조각: 켜는 버튼·안내 줄, 칸 위 [취소] 버튼, 오른쪽 '취소한 끼니' 이력 카드 */
type MealCancel = ReturnType<typeof useMealCancel>

export function MealCancelBar({ cancel }: { cancel: MealCancel }) {
  return (
    <div className="tmw-arrange no-print">
      <button type="button" className={`tmw-arrange__toggle${cancel.on ? ' is-on' : ''}`} aria-pressed={cancel.on} onClick={cancel.toggle}>
        {cancel.on ? '끼니 취소 끝내기' : '끼니 취소'}
      </button>
      {cancel.message ? <p className="tmw-arrange__hint" role="status"><span className="tmw-arrange__done">{cancel.message}</span></p>
        : cancel.on ? <p className="tmw-arrange__hint" role="status">취소할 끼니 칸의 <b>취소</b>를 누르고 사유를 적어 주세요. 지우지 않고 이력에 남아요. 사용 확정한 끼니는 <b>확정 취소</b>를 먼저 눌러 주세요.</p> : null}
    </div>
  )
}

/** 칸 맨 위: [취소] 버튼, 취소할 수 없는 칸은 이유 표시 */
export function MealCancelCellTools({ cancel, cell }: { cancel: MealCancel; cell: CancelCell }) {
  const state = cancel.cellState(cell)
  if (state.cancelable) return (
    <div className="tmw-cell-actions no-print">
      <button type="button" className="is-danger" disabled={cancel.busy} onClick={event => { event.stopPropagation(); cancel.ask(cell) }}>취소</button>
    </div>
  )
  if (state.unconfirmable) return (
    <div className="tmw-cell-actions no-print">
      <button type="button" disabled={cancel.busy} title="사용 확정을 풀고 차감한 재고를 되돌립니다" onClick={event => { event.stopPropagation(); void cancel.unconfirm(cell) }}>확정 취소</button>
    </div>
  )
  return null
}

export function CanceledMealsCard({ cancel }: { cancel: MealCancel }) {
  if (!cancel.canceled.length) return null
  return (
    <section className="tmw-card tmw-side-card tmw-canceled" aria-label="취소한 끼니">
      <h2 className="tmw-side-card__title">취소한 끼니 {cancel.canceled.length}개</h2>
      <ul className="tmw-canceled__list">
        {cancel.canceled.map(meal => (
          <li key={meal.meal_service_id} className="tmw-canceled__item">
            <div className="tmw-canceled__head">
              <strong>{mealLabel(meal.meal_date, meal.weekday, meal.meal_slot_name)}</strong>
              {meal.ordered_item_count > 0 ? <span className="tmw-canceled__ordered" title="이 끼니 기준으로 발주한 품목 — 주문내역관리에서 수량을 줄이거나 취소할 수 있어요">발주 {meal.ordered_item_count}품목</span> : null}
            </div>
            {meal.menu_names ? <p className="tmw-canceled__menus">{meal.menu_names}</p> : null}
            <p className="tmw-canceled__reason">사유: {meal.cancel_reason}</p>
            <div className="tmw-canceled__foot">
              <p className="tmw-canceled__when">{meal.canceled_at}{meal.canceled_by ? ` · ${meal.canceled_by}` : ''}</p>
              <button type="button" className="tmw-canceled__restore" disabled={cancel.busy} onClick={() => void cancel.restore(meal)}>되살리기</button>
            </div>
          </li>
        ))}
      </ul>
      {/* 2026-12-19 사용자 요청: 안내 짧게, '주문내역관리'는 눌러서 이동 */}
      <p className="tmw-side-card__note">
        같은 자리로 되돌리려면 되살리기를 클릭하세요.<br />
        발주한 재료는 <Link to={`/order_manager/order-history?${new URLSearchParams({ account_id: cancel.accountId })}`}>주문내역관리</Link>에서 줄이거나 취소하세요.
      </p>
    </section>
  )
}

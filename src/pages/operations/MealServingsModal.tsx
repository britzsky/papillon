import { createPortal } from 'react-dom'
import { mealServingsKey, type MealServings } from '../../features/tableMeals/useTableMealsWorkspace'

type Props = {
  /** 이번 주 날짜(값 2026-12-21, 표시 12/21 (월)) */
  days: Array<{ value: string; label: string }>
  /** 거래처가 제공하는 끼니 */
  slots: Array<{ id: string; label: string; code?: number }>
  /** 기본 식수(끼니에 따로 적지 않으면 이 값) */
  base: string
  onBaseChange: (value: string) => void
  overrides: MealServings
  onChange: (next: MealServings) => void
  onClose: () => void
}

const digits = (value: string) => value.replace(/[^0-9]/g, '').replace(/^0+/, '')

/** 끼니별 식수(2026-12-18 사용자 결정: 매일·끼니마다 식수가 다름). 비운 칸은 기본 식수 */
export default function MealServingsModal({ days, slots, base, onBaseChange, overrides, onChange, onClose }: Props) {
  const changed = Object.keys(overrides).length
  const set = (key: string, value: string) => {
    const next = { ...overrides }
    const clean = digits(value)
    if (!clean || clean === base) delete next[key]
    else next[key] = clean
    onChange(next)
  }
  const total = (day: string) => slots.reduce((sum, slot) => sum + Number(overrides[mealServingsKey(day, slot.code)] || base || 0), 0)
  return createPortal(
    <div className="table-meals-modal-backdrop table-meals-modal-backdrop--weekly" role="presentation" onClick={onClose}>
      <section className="table-meals-modal table-meals-modal--weekly" role="dialog" aria-modal="true" aria-labelledby="meal-servings-title" onClick={event => event.stopPropagation()}>
        <div className="table-meals-modal__header">
          <div>
            <p className="table-meals-modal__eyebrow">Servings</p>
            <h2 id="meal-servings-title">끼니별 식수</h2>
          </div>
          <span>{changed > 0 ? `기본 식수와 다른 끼니 ${changed}곳` : '모든 끼니가 기본 식수'}</span>
        </div>
        <div className="table-meals-weekly-settings__notice">
          <label className="table-meals-servings-field">
            <span>기본 식수</span>
            <input aria-label="기본 식수" inputMode="numeric" value={base} onChange={event => onBaseChange(digits(event.target.value))} placeholder="식수" style={{ width: 90 }} />
            <span>명</span>
          </label>
          칸을 비우면 기본 식수를 씁니다. 날짜·끼니마다 다르면 그 칸만 고치세요. 발주 필요량은 끼니마다 이 식수로 계산합니다.
        </div>
        <div className="table-meals-weekly-settings__scroll">
          <table className="table-meals-weekly-settings__table">
            <thead>
              <tr>
                <th>날짜</th>
                {slots.map(slot => <th key={slot.id}>{slot.label}</th>)}
                <th>하루 합계</th>
              </tr>
            </thead>
            <tbody>
              {days.map(day => (
                <tr key={day.value}>
                  <th>{day.label}</th>
                  {slots.map(slot => {
                    const key = mealServingsKey(day.value, slot.code)
                    const own = overrides[key]
                    return (
                      <td key={slot.id} className={own ? 'is-changed' : ''}>
                        <input aria-label={`${day.label} ${slot.label} 식수`} inputMode="numeric" value={own ?? ''} placeholder={base || '식수'}
                          onChange={event => set(key, event.target.value)} style={{ width: 80 }} /> 명
                      </td>
                    )
                  })}
                  <td>{total(day.value).toLocaleString('ko-KR')}명</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-meals-modal__actions">
          <button type="button" className="table-meals-modal__button is-secondary" disabled={changed === 0} onClick={() => onChange({})}>모두 기본 식수로</button>
          <button type="button" className="table-meals-modal__button is-primary" onClick={onClose}>적용</button>
        </div>
      </section>
    </div>,
    document.body,
  )
}

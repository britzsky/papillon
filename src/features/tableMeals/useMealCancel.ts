import { useCallback, useEffect, useState } from 'react'
import { cancelMeal, getCanceledMeals, restoreMeal, unconfirmMeal, type CanceledMeal } from '../../api/mealCancel'
import type { TableMealsDetailItem } from '../../api/operations'
import { confirmDialog, showAlert } from '../../utils/dialog'

/**
 * 저장된 식단표의 끼니 취소(사유 필수)·되살리기와 취소 이력(2026-12-18 사용자 결정: 옮기기·바꾸기는 하지 않음, 되살리기는 같은 자리로만).
 * '끼니 취소'를 켰을 때만 칸마다 [취소] 버튼이 보인다. 평소 화면·인쇄·메뉴 눌러 레시피 보기는 그대로.
 * 지난 날짜 끼니도 취소할 수 있다(2026-12-20 사용자 결정: 영양사·본사가 늦게 발견해도 취소할 수 있어야 함).
 * 사용 확정한 끼니는 칸에 [확정 취소]가 나오고, 확정을 풀면(재고 복원) 그 칸이 [취소]로 바뀐다(2026-12-20, 버튼을 늘리지 않으려고 같은 모드 안에서).
 */
export type CancelCell = { date: string; weekday: string; rowLabel: string; menus: TableMealsDetailItem[] }
export type CancelTarget = { mealServiceId: number; label: string; menus: string[] }

const WEEK = ['월', '화', '수', '목', '금', '토', '일']

export function mealLabel(date: string, weekday: string, rowLabel: string) {
  const short = `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`
  return `${short}(${weekday || WEEK[(new Date(`${date}T00:00:00`).getDay() + 6) % 7]}) ${rowLabel}`
}

export function useMealCancel({ accountId, tableId, onChanged }: { accountId: string; tableId: string; onChanged: () => void }) {
  const [on, setOn] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [canceled, setCanceled] = useState<CanceledMeal[]>([])
  const [target, setTarget] = useState<CancelTarget | null>(null)

  const reloadCanceled = useCallback(() => {
    if (!accountId || !tableId) { setCanceled([]); return }
    getCanceledMeals(accountId, tableId).then(setCanceled).catch(() => setCanceled([]))
  }, [accountId, tableId])
  useEffect(() => { reloadCanceled() }, [reloadCanceled])
  // 다른 식단표로 바꾸면 모드를 끈다
  useEffect(() => { setOn(false); setMessage('') }, [tableId])

  const cellState = (cell: CancelCell) => {
    const mealServiceId = cell.menus[0]?.meal_service_id
    const completed = cell.menus.some(menu => menu.service_status === 'COMPLETED')
    const filled = cell.menus.length > 0
    return { mealServiceId, completed, filled, cancelable: filled && !!mealServiceId && !completed, unconfirmable: filled && !!mealServiceId && completed }
  }

  /** 사용 확정 취소: 재고를 되돌리고 확정 전으로. 끝나면 칸이 [취소]로 바뀐다 */
  const unconfirm = async (cell: CancelCell) => {
    const state = cellState(cell)
    if (!state.unconfirmable || !state.mealServiceId) return
    const label = mealLabel(cell.date, cell.weekday, cell.rowLabel)
    if (!(await confirmDialog(`${label} 사용 확정을 취소할까요?\n\n차감했던 재고가 원래 상품·LOT로 돌아가요. 끼니까지 취소하려면 이어서 [취소]를 눌러 주세요.`, { title: '사용 확정 취소', confirmText: '확정 취소' }))) return
    setBusy(true)
    try {
      await unconfirmMeal(accountId, state.mealServiceId)
      setMessage(`${label} 사용 확정을 취소했어요. 재고가 되돌아갔고, 이제 [취소]로 끼니를 취소할 수 있어요.`)
      onChanged()
    } catch (error) {
      void showAlert('error', '사용 확정을 취소하지 못했습니다', error instanceof Error ? error.message : '')
    } finally { setBusy(false) }
  }

  const ask = (cell: CancelCell) => {
    const state = cellState(cell)
    if (!state.cancelable || !state.mealServiceId) return
    setTarget({ mealServiceId: state.mealServiceId, label: mealLabel(cell.date, cell.weekday, cell.rowLabel), menus: cell.menus.map(menu => menu.menu_name) })
  }

  const confirm = async (reason: string) => {
    if (!target) return
    setBusy(true)
    try {
      await cancelMeal(accountId, target.mealServiceId, reason)
      setMessage(`${target.label} 끼니를 취소했어요. 오른쪽 '취소한 끼니'에 사유와 함께 남아요.`)
      setTarget(null)
      reloadCanceled()
      onChanged()
    } catch (error) {
      void showAlert('error', '끼니를 취소하지 못했습니다', error instanceof Error ? error.message : '')
    } finally { setBusy(false) }
  }

  const restore = async (meal: CanceledMeal) => {
    const label = mealLabel(meal.meal_date, meal.weekday, meal.meal_slot_name)
    if (!(await confirmDialog(`${label} 끼니를 되살릴까요?\n\n취소 전 메뉴·식수 그대로 같은 자리에 돌아오고 필요량을 다시 계산해요. 그 자리에 다른 식단이 있으면 되살릴 수 없어요.`, { title: '끼니 되살리기', confirmText: '되살리기' }))) return
    setBusy(true)
    try {
      await restoreMeal(accountId, meal.meal_service_id)
      setMessage(`${label} 끼니를 되살렸어요. 필요하면 발주를 다시 확인하세요.`)
      reloadCanceled()
      onChanged()
    } catch (error) {
      void showAlert('error', '끼니를 되살리지 못했습니다', error instanceof Error ? error.message : '')
    } finally { setBusy(false) }
  }

  return { accountId, restore, on, toggle: () => { setOn(value => !value); setMessage('') }, busy, message, canceled, cellState, ask, unconfirm, target, close: () => setTarget(null), confirm }
}

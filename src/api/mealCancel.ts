import { buildApiUrl } from '../config/api'

/**
 * 저장된 식단표의 끼니(조·중·석식 등) 취소(사유 필수)·되살리기와 취소 이력(2026-12-18 사용자 결정 — 옮기기는 하지 않음, 되살리기는 같은 자리로만).
 * 서버: MealCancelService(/v2/meal-plans/services/cancel·restore·canceled·order-basis)
 */
export type CanceledMeal = {
  meal_service_id: number
  table_id: string
  meal_date: string
  weekday: string
  meal_slot: string
  meal_slot_name: string
  planned_servings: number
  cancel_reason: string
  canceled_at: string
  canceled_by: string
  menu_names: string
  /** 이 끼니를 근거로 발주한 품목 수(취소·실패 제외) */
  ordered_item_count: number
}

export type MealOrderBasis = {
  purchase_order_id: string
  client_ord_item: string
  delivery_date: string
  order_status: string
  item_status: string
  product_name: string
  order_qty: number
  order_unit: string
  received_order_qty: number
  ingredient_name: string
  required_base_qty: number
  base_unit: string
}

async function readJson<T>(response: Response, fallback: string): Promise<T> {
  const text = await response.text()
  let body: unknown = null
  try { body = text ? JSON.parse(text) : null } catch { body = null }
  if (!response.ok) throw new Error((body as { message?: string } | null)?.message || fallback)
  return body as T
}

const num = (value: unknown) => (value == null || value === '' ? 0 : Number(value))
const str = (value: unknown) => (value == null ? '' : String(value))

/** 사유를 받아 취소(지우지 않고 취소 이력에 남김) */
export async function cancelMeal(accountId: string, mealServiceId: number, reason: string) {
  return readJson<{ message: string }>(await fetch(buildApiUrl('/v2/meal-plans/services/cancel'), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ account_id: accountId, meal_service_id: mealServiceId, reason, user_id: localStorage.getItem('user_id') || '' }),
  }), '끼니를 취소하지 못했습니다.')
}

/**
 * 사용 확정 취소(2026-12-20): 차감했던 재고를 원래 상품·LOT로 되돌리고 끼니를 확정 전(DRAFT)으로.
 * 식사별 보기의 '확정 취소'(features/mealUsage/useMealUsage.cancelMeal)와 같은 서버 호출.
 */
export async function unconfirmMeal(accountId: string, mealServiceId: number) {
  return readJson<{ message: string }>(await fetch(buildApiUrl('/v2/meal-plans/services'), {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ account_id: accountId, meal_service_id: mealServiceId, status: 'DRAFT', user_id: localStorage.getItem('user_id') || '' }),
  }), '사용 확정을 취소하지 못했습니다.')
}

/** 잘못 취소한 끼니를 같은 날·끼니 자리로 되살린다(그 자리에 다른 식단이 있으면 서버가 막음) */
export async function restoreMeal(accountId: string, mealServiceId: number) {
  return readJson<{ message: string }>(await fetch(buildApiUrl('/v2/meal-plans/services/restore'), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ account_id: accountId, meal_service_id: mealServiceId, user_id: localStorage.getItem('user_id') || '' }),
  }), '끼니를 되살리지 못했습니다.')
}

export async function getCanceledMeals(accountId: string, tableId: string): Promise<CanceledMeal[]> {
  const query = new URLSearchParams({ account_id: accountId, table_id: tableId })
  const rows = await readJson<Record<string, unknown>[]>(await fetch(buildApiUrl(`/v2/meal-plans/services/canceled?${query}`)), '취소 이력을 불러오지 못했습니다.')
  return (rows ?? []).map((row) => ({
    meal_service_id: num(row.meal_service_id),
    table_id: str(row.table_id),
    meal_date: str(row.meal_date).slice(0, 10),
    weekday: str(row.weekday),
    meal_slot: str(row.meal_slot),
    meal_slot_name: str(row.meal_slot_name),
    planned_servings: num(row.planned_servings),
    cancel_reason: str(row.cancel_reason),
    canceled_at: str(row.canceled_at),
    canceled_by: str(row.canceled_by),
    menu_names: str(row.menu_names),
    ordered_item_count: num(row.ordered_item_count),
  }))
}

export async function getMealOrderBasis(accountId: string, mealServiceId: number): Promise<MealOrderBasis[]> {
  const query = new URLSearchParams({ account_id: accountId, meal_service_id: String(mealServiceId) })
  const rows = await readJson<Record<string, unknown>[]>(await fetch(buildApiUrl(`/v2/meal-plans/services/order-basis?${query}`)), '발주 내역을 불러오지 못했습니다.')
  return (rows ?? []).map((row) => ({
    purchase_order_id: str(row.purchase_order_id),
    client_ord_item: str(row.client_ord_item),
    delivery_date: str(row.delivery_date),
    order_status: str(row.order_status),
    item_status: str(row.item_status),
    product_name: str(row.product_name),
    order_qty: num(row.order_qty),
    order_unit: str(row.order_unit),
    received_order_qty: num(row.received_order_qty),
    ingredient_name: str(row.ingredient_name),
    required_base_qty: num(row.required_base_qty),
    base_unit: str(row.base_unit),
  }))
}

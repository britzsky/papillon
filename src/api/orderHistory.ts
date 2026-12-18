import { buildApiUrl } from '../config/api'
import type { OrderItem, PurchaseOrder } from '../features/order/usePurchaseOrders'

/**
 * 주문내역관리(2026-12-18 사용자 요청): 보낸 주문을 납품일 기간으로 보고, 수량 변경·품목 취소를 공급사에 바로 반영한다.
 * 서버: OrderChangeService(GET /Procurement/OrderHistory, POST /Procurement/OrderChange)
 */
export type OrderChange = {
  change_id: number
  purchase_order_id: string
  client_ord_item: string
  product_name: string
  change_type: 'QTY' | 'CANCEL'
  before_qty: number
  after_qty: number
  order_unit: string
  /** APPLIED 공급사 반영 · REJECTED 공급사 거절 · UNKNOWN 응답 확인 못함 */
  change_status: 'APPLIED' | 'REJECTED' | 'UNKNOWN'
  supplier_message?: string | null
  user_id?: string | null
  created_at: string
}

export type HistoryOrder = PurchaseOrder & {
  changes: OrderChange[]
  /** 지금 바꿀 수 있는지(공급사 연동·상태·검수·납품일) */
  changeable: boolean
  change_block_reason?: string | null
}

export type ChangeResult = {
  purchase_order_id: string
  applied: number
  rejected: number
  unknown: number
  message: string
  lines?: Array<{ client_ord_item: string; product_name: string; change_type: string; before_qty: number; after_qty: number; status: string; message: string }>
}

async function readJson<T>(response: Response, fallback: string): Promise<T> {
  const text = await response.text()
  let body: unknown = null
  try { body = text ? JSON.parse(text) : null } catch { body = null }
  if (!response.ok) throw new Error((body as { message?: string } | null)?.message || fallback)
  return body as T
}

export async function getOrderHistory(accountId: string, from: string, to: string, supplierId = ''): Promise<{ orders: HistoryOrder[]; today: string }> {
  const query = new URLSearchParams({ account_id: accountId, delivery_from: from, delivery_to: to, limit: '200' })
  if (supplierId) query.set('supplier_id', supplierId)
  const body = await readJson<{ orders: HistoryOrder[]; today: string }>(await fetch(buildApiUrl(`/Procurement/OrderHistory?${query}`)), '주문내역을 불러오지 못했습니다.')
  return { today: body.today, orders: (body.orders ?? []).map(order => ({ ...order, items: order.items ?? [], changes: order.changes ?? [] })) }
}

/** 수량 변경·취소(order_qty 0)를 공급사에 바로 보낸다 */
export async function changeOrder(accountId: string, purchaseOrderId: string, changes: Array<{ client_ord_item: string; order_qty: number }>): Promise<ChangeResult> {
  return readJson<ChangeResult>(await fetch(buildApiUrl('/Procurement/OrderChange'), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ account_id: accountId, purchase_order_id: purchaseOrderId, user_id: localStorage.getItem('user_id') || '', changes }),
  }), '주문을 바꾸지 못했습니다.')
}

/** 바꿀 수 있는 품목: 접수됐고 입고·결품이 없는 것 */
export const itemChangeable = (item: OrderItem) => ['ORDERED', 'CONFIRMED'].includes(item.item_status)
  && Number(item.received_order_qty || 0) === 0 && Number(item.shortage_order_qty || 0) === 0

import { buildApiUrl } from '../config/api'
import { getLocalUserId } from './inventory'

/**
 * 고객사 이익율(본사 전용, 2026-12-08). 서버: /v2/margin-rates (the-full-order-api MarginRateController).
 * 현장 화면 금액 = 공급가 × (1 + 이익율), 1원 반올림. 공급사 발주·내부 매입은 공급가. 발주서를 만들 때 이익율을 고정한다.
 * 찾는 순서(2026-12-10, 대분류에서 따로 정한 값이 거래처 '전체'보다 먼저): 거래처 대분류 → 유형 대분류 → 거래처 공급사 전체 → 거래처 전체 → 유형 공급사 전체 → 유형 기본값 → 0%.
 * 저장은 새 줄(이력). 빈 값으로 저장하면 그 설정을 해제한다.
 */
export type MarginScope = 'ACCOUNT_TYPE' | 'ACCOUNT'
export type MarginRateRow = {
  margin_rate_id: number; scope_type: MarginScope; account_type: number | null; account_id: string | null; account_name?: string | null
  supplier_id: number; supplier_name?: string | null; category_code: string; category_name?: string | null
  margin_rate: number | null; user_id?: string | null; created_at: string
}
export type MarginCategory = { supplier_id: number; supplier_code: string; supplier_name: string; category_code: string; category_name: string | null; product_count: number }
export type MarginAccount = { account_id: string; account_name: string; account_type: number }
export type MarginOverview = { current: MarginRateRow[]; categories: MarginCategory[]; accounts: MarginAccount[]; account_types: Array<{ account_type: number; name: string }> }
export type MarginSaveItem = {
  scope_type: MarginScope; account_type?: number; account_id?: string; supplier_id?: number; category_code?: string; category_name?: string | null
  /** 빈 값 = 해제 */
  margin_rate: string
}

async function readJson<T>(response: Response, fallback: string): Promise<T> {
  const text = await response.text()
  let body: unknown = null
  try { body = text ? JSON.parse(text) : null } catch { body = null }
  if (!response.ok || body == null) throw new Error((body as { message?: string } | null)?.message || fallback)
  return body as T
}
const num = (value: unknown) => (value == null || value === '' ? null : Number(value))

export async function getMarginOverview(): Promise<MarginOverview> {
  const body = await readJson<MarginOverview>(await fetch(buildApiUrl('/v2/margin-rates')), '이익율 설정을 불러오지 못했습니다.')
  return {
    current: (body.current ?? []).map(row => ({ ...row, supplier_id: Number(row.supplier_id ?? 0), account_type: num(row.account_type),
      category_code: String(row.category_code ?? ''), margin_rate: num(row.margin_rate) })),
    categories: (body.categories ?? []).map(row => ({ ...row, supplier_id: Number(row.supplier_id), product_count: Number(row.product_count ?? 0) })),
    accounts: (body.accounts ?? []).map(row => ({ ...row, account_id: String(row.account_id), account_type: Number(row.account_type) })),
    account_types: body.account_types ?? [],
  }
}

export async function getMarginHistory(params: { scope_type?: MarginScope; account_type?: number; account_id?: string } = {}): Promise<MarginRateRow[]> {
  const q = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => { if (value !== undefined && value !== '') q.set(key, String(value)) })
  const rows = await readJson<MarginRateRow[]>(await fetch(buildApiUrl(`/v2/margin-rates/history?${q.toString()}`)), '이익율 변경 이력을 불러오지 못했습니다.')
  return (Array.isArray(rows) ? rows : []).map(row => ({ ...row, supplier_id: Number(row.supplier_id ?? 0), account_type: num(row.account_type), margin_rate: num(row.margin_rate) }))
}

export async function saveMarginRates(items: MarginSaveItem[]): Promise<number> {
  const response = await fetch(buildApiUrl('/v2/margin-rates'), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items, user_id: getLocalUserId() }),
  })
  const body = await readJson<{ saved?: number }>(response, '이익율을 저장하지 못했습니다.')
  return Number(body.saved ?? 0)
}

/** 설정 한 줄의 키(현재 값 찾기·입력 초안용) */
export const marginKey = (scope: MarginScope, owner: string | number, supplierId = 0, category = '') => `${scope}|${owner}|${supplierId}|${category}`

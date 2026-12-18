/**
 * 한 장짜리 문서(검수서·주문내역서)를 공급사 영역으로 나눈다(2026-12-18 사용자 요청: 두 번 뽑지 않고 한 번에, 안에서 웰스토리·아워홈 구획).
 * 순서: 웰스토리 → 아워홈 → 그 밖(이름순). 영역 안은 사업장·납품일·발주번호 순.
 */
type VendorOrder = { supplier_code?: string; supplier_name: string; site_name?: string; requested_delivery_date?: string; client_ord?: string }

const rank = (code?: string) => code === 'WELSTORY' ? 0 : code === 'OURHOME' ? 1 : 2

export function vendorSections<T extends VendorOrder>(orders: T[]) {
  const sorted = [...orders].sort((a, b) => rank(a.supplier_code) - rank(b.supplier_code) || a.supplier_name.localeCompare(b.supplier_name, 'ko')
    || (a.site_name || '').localeCompare(b.site_name || '', 'ko') || (a.requested_delivery_date || '').localeCompare(b.requested_delivery_date || '')
    || (a.client_ord || '').localeCompare(b.client_ord || ''))
  const sections: Array<{ key: string; code: string; name: string; orders: T[] }> = []
  for (const order of sorted) {
    const key = order.supplier_code || order.supplier_name
    const last = sections[sections.length - 1]
    if (last && last.key === key) last.orders.push(order)
    else sections.push({ key, code: order.supplier_code || '', name: order.supplier_name, orders: [order] })
  }
  return sections
}

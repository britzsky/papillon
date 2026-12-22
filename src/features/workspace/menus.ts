import { matchesBase } from './workflow'
import { HQ_ONLY_PATHS, visibleForRole } from './roleScreens'
import { SHOW_MALL } from '../mall/mallVisibility'

/** PC 메뉴 정의 — 사이드 메뉴(SideMenuLayout)와 상단 메뉴(TopMenuLayout, 2026-11-09 홈)가 같이 쓴다 */
export type SubMenuItem = {
  label: string
  to?: string
  exact?: boolean
}

export type MajorMenu = {
  key: string
  label: string
  basePaths: string[]
  items: SubMenuItem[]
}

/**
 * 카테고리는 업무 순서대로(2026-10-16 사용자 결정: 식단표부터 발주까지 클릭 5번 안).
 * 운영관리(식단표) → 발주관리(발주하기·발주서) → 재고관리(재고) 순서이고, 각 카테고리 첫 메뉴가 그 단계의 화면이다.
 */
export const majorMenus: MajorMenu[] = [
  {
    key: 'operations',
    label: '운영관리',
    basePaths: ['/operations/table-meals', '/operations/menu', '/operations/account-menu', '/operations/meal-plan-templates'],
    items: [
      { label: '식단표 관리', to: '/operations/table-meals', exact: true },
      { label: '템플릿 관리', to: '/operations/meal-plan-templates', exact: true },
      // 2026-10-26: 거래처 메뉴 관리·본사 메뉴 가져오기는 메뉴에서 뺌(레시피 수정은 식단표에서 메뉴를 눌러 '이 업장 레시피 수정'). 주소는 당분간 열림
      { label: '메뉴 관리', to: '/operations/menu', exact: true },
    ],
  },
  {
    key: 'order',
    label: '발주관리',
    basePaths: ['/order_manager'],
    items: [
      { label: '발주하기', to: '/order_manager/order', exact: true },
      { label: '발주서 관리', to: '/order_manager/orders', exact: true },
      { label: '주문내역관리', to: '/order_manager/order-history', exact: true },
      { label: '공급사 연동', to: '/order_manager/suppliers', exact: true },
      { label: '공급사 매핑', to: '/order_manager/supplier-sites', exact: true },
    ],
  },
  {
    key: 'inventory',
    label: '재고관리',
    basePaths: ['/inventory'],
    items: [
      { label: '거래처 재고 관리', to: '/inventory/account', exact: true },
      { label: '재고 변동 이력', to: '/inventory/history', exact: true },
      { label: '식자재 관리', to: '/inventory/ingredients', exact: true },
    ],
  },
  {
    key: 'sanitation',
    label: '위생관리',
    basePaths: ['/sanitation'],
    items: [{ label: '위생 점검 관리', to: '/sanitation/vendor', exact: true }],
  },
  {
    // 콘텐츠 게시판(2026-12-16): 본사가 올린 메뉴 개발 영상·레시피 PDF. 보기는 본사·현장, 관리는 본사만(roleScreens)
    key: 'contents',
    label: '콘텐츠',
    basePaths: ['/contents'],
    items: [
      { label: '콘텐츠 보기', to: '/contents', exact: true },
      { label: '콘텐츠 관리', to: '/contents/manage', exact: true },
      { label: '콘텐츠 통계', to: '/contents/stats', exact: true },
    ],
  },
  {
    // 더채움몰(2026-11-02): 본사·현장 누구나 상품을 보고 주문. 내 주문(결제 안내·배송조회·취소)은 주문한 사람 본인 것만
    key: 'mall',
    label: '더채움몰',
    basePaths: ['/mall'],
    items: [
      { label: '상품 보기', to: '/mall', exact: true },
      { label: '장바구니·주문', to: '/mall/cart', exact: true },
      { label: '내 주문', to: '/mall/orders' },
    ],
  },
  // 2026-12-08 더채움몰과 함께 숨김(사용자 요청 — 주석 처리). 라우트(/distribution/**)는 그대로라 주소로는 열린다. 살리려면 주석만 풀면 된다.
  // {
  //   // 더채움 유통(2026-11-02): 본사가 유통 관리자로 협력사·상품을 관리
  //   key: 'distribution',
  //   label: '협력사 관리',
  //   basePaths: ['/distribution'],
  //   items: [
  //     { label: '주문 관리', to: '/distribution/orders', exact: true },
  //     { label: '상품 관리', to: '/distribution/products', exact: true },
  //     { label: '거래처 결제 설정', to: '/distribution/accounts', exact: true },
  //     { label: '협력사·기본 설정', to: '/distribution/partners', exact: true },
  //   ],
  // },
  {
    key: 'headquarters',
    label: '본사관리',
    basePaths: ['/operations/account', '/operations/initial-setup', '/operations/purchase-ledger', '/operations/margin-rates', '/operations/meal-slots', '/operations/search-analytics', '/operations/ai-usage', '/operations/batch-runs'],
    items: [
      { label: '고객사 관리', to: '/operations/account', exact: true },
      // 2026-11-19: 공급사 구매 이력 가져오기·식재료 연결·단가 이력(재고에는 안 넣음)
      { label: '고객사 초기 세팅', to: '/operations/initial-setup', exact: true },
      // 2026-11-23 ASP: 매입 관리(우선 본사만)
      { label: '매입 관리', to: '/operations/purchase-ledger', exact: true },
      // 2026-12-08 고객사 이익율(현장 화면은 이익율 포함가)
      { label: '고객사 이익율', to: '/operations/margin-rates', exact: true },
      { label: '끼니 종류 관리', to: '/operations/meal-slots', exact: true },
      { label: '검색어 관리', to: '/operations/search-analytics', exact: true },
      { label: 'AI 사용 이력', to: '/operations/ai-usage', exact: true },
      // 2026-12-22: 예약 작업(식사 자동 확정·구매 이력·상품 준비 등) 실행 결과 — 서버 접속 없이 확인
      { label: '배치 실행 기록', to: '/operations/batch-runs', exact: true },
    ],
  },
]

export function findActiveMenuKey(pathname: string) {
  // '/operations/account'는 '/operations/account-menu'의 앞부분이라 정확히 비교한다
  const matchedMenu = majorMenus.find((menu) => menu.basePaths.some((basePath) =>
    basePath === '/operations/account' ? pathname === basePath : matchesBase(pathname, basePath)))

  return matchedMenu?.key ?? ''
}

/** 지금 로그인한 역할이 볼 수 있는 대분류·메뉴(현장 계정은 본사관리·협력사 관리 없음) */
/** guest: 로그인 전 홈 머리 줄 — 현장 계정과 같은 공통 메뉴만 보여 준다(본사 전용·유통 메뉴는 안 보임, 2026-11-12) */
export function menusForRole({ guest = false }: { guest?: boolean } = {}): MajorMenu[] {
  const site = guest || localStorage.getItem('user_type') === '3'
  return majorMenus
    .filter(menu => SHOW_MALL || menu.key !== 'mall')
    .filter(menu => !site || (menu.key !== 'headquarters' && menu.key !== 'distribution'))
    .map(menu => ({ ...menu, items: menu.items.filter(item => guest ? !HQ_ONLY_PATHS.includes(item.to?.split('?')[0] ?? '') : visibleForRole(item.to)) }))
    .filter(menu => menu.items.length > 0)
}

import { HQ_ONLY_PATHS, visibleForRole } from '../features/workspace/roleScreens'
import { guestCanOpen, useSignedIn } from '../features/auth/session'
import { rememberWorkspaceAccount, workspaceAccountId } from '../features/workspace/workspaceAccount'
import { useEffect, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { logout } from '../api/auth'
import { getAccountOptions, type AccountOption } from '../api/operations'
import { useAccountSuppliers } from '../features/workspace/accountSuppliers'
import TouchAccountPicker from './TouchAccountPicker'
import TouchIcon, { type TouchIconName } from './TouchIcon'
import { useTouchBody } from './useTouchBody'
import logo from '../assets/logo/thefull.png'
import './TouchLayout.css'
import './TouchPcSkin.css'
import './TouchPcContent.css'
import { SHOW_MALL } from '../features/mall/mallVisibility'

type NavItem = { label: string; to: string; hint: string }
type NavGroup = { key: string; label: string; icon: TouchIconName; items: NavItem[]; hqOnly?: boolean }

/** 왼쪽 메뉴(휴대폰은 아래 탭). 화면이 하나인 묶음은 바로 이동, 여럿이면 펼쳐서 고른다. PC SideMenuLayout과 같은 주소를 쓴다. */
const NAV: NavGroup[] = [
  { key: 'home', label: '홈', icon: 'home', items: [{ label: '오늘 할 일', to: '/home', hint: '' }] },
  { key: 'meals', label: '식단', icon: 'meals', items: [
    { label: '식단표', to: '/operations/table-meals', hint: '요일별 메뉴 보기 · 사용 확정' },
    { label: '템플릿 식단표', to: '/operations/meal-plan-templates', hint: '본사 1일 식단가별 식단표' },
    { label: '메뉴 관리', to: '/operations/menu', hint: '본사 메뉴 등록' },
  ] },
  { key: 'order', label: '발주', icon: 'order', items: [
    { label: '발주하기', to: '/order_manager/order', hint: '부족한 식재료 주문' },
    { label: '발주서 · 입고', to: '/order_manager/orders', hint: '주문 결과 확인 · 입고 확정' },
    { label: '주문내역관리', to: '/order_manager/order-history', hint: '수량 변경 · 품목 취소 · 주문내역서' },
    { label: '공급사 연동', to: '/order_manager/suppliers', hint: '웰스토리 · 아워홈 연결 상태' },
    { label: '사업장 매핑', to: '/order_manager/supplier-sites', hint: '거래처별 공급사 사업장' },
  ] },
  { key: 'inventory', label: '재고', icon: 'inventory', items: [
    { label: '거래처별 재고관리', to: '/inventory/account', hint: '식재료별 재고 · 직접 구매 · 조정' },
    { label: '변동 이력', to: '/inventory/history', hint: '입고 · 사용 · 조정 기록' },
    { label: '식자재 관리', to: '/inventory/ingredients', hint: '본사 식자재 목록' },
  ] },
  { key: 'sanitation', label: '위생', icon: 'sanitation', items: [{ label: '위생 점검', to: '/sanitation/vendor', hint: '' }] },
  { key: 'contents', label: '콘텐츠', icon: 'video', items: [
    { label: '콘텐츠 보기', to: '/contents', hint: '메뉴 개발 영상 · 레시피 다운받기' },
    { label: '콘텐츠 관리', to: '/contents/manage', hint: '영상 · 레시피 PDF 따로 등록' },
    { label: '콘텐츠 통계', to: '/contents/stats', hint: '재생 · 다운로드 · 좋아요 순위' },
  ] },
  { key: 'mall', label: '더채움몰', icon: 'store', items: [
    { label: '상품 보기', to: '/mall', hint: '산지 직송 · 더채움 상품 주문' },
    { label: '장바구니·주문', to: '/mall/cart', hint: '담은 상품 주문' },
    { label: '내 주문', to: '/mall/orders', hint: '입금 안내 · 배송조회 · 취소' },
  ] },
  { key: 'hq', label: '본사', icon: 'hq', hqOnly: true, items: [
    { label: '고객사 관리', to: '/operations/account', hint: '고객사 · 식사 설정' },
    { label: '끼니 종류', to: '/operations/meal-slots', hint: '조식·중식·간식 등 끼니 추가' },
    { label: '매입 관리', to: '/operations/purchase-ledger', hint: '공급사별 매입 · 부가세 · 청구 대조' },
    { label: '고객사 이익율', to: '/operations/margin-rates', hint: '현장 표시 금액 = 공급가 × (1+이익율)' },
    // 2026-12-08 협력사 관리(더채움 유통)는 더채움몰과 함께 숨김(사용자 요청 — 주석 처리). 살리려면 주석만 풀면 된다.
    // { label: '유통 주문 관리', to: '/distribution/orders', hint: '입금 확인 · 발주서 · 송장 · 취소' },
    // { label: '유통 상품 관리', to: '/distribution/products', hint: '협력사 상품 · 가격 · 판매 상태' },
    // { label: '거래처 결제 설정', to: '/distribution/accounts', hint: '후불 허용 · 한도 · 기본 배송지' },
    // { label: '협력사 설정', to: '/distribution/partners', hint: '판매 주체 · 협력사 · 카테고리' },
    { label: '검색어 관리', to: '/operations/search-analytics', hint: '검색 기록 분석' },
    { label: 'AI 사용 이력', to: '/operations/ai-usage', hint: 'AI 토큰 · 예상 비용' },
  ] },
]

/**
 * 태블릿(700px 이상 — 아이패드 미니 744px 포함) 위 메뉴(2026-11-23 사용자 시안): 가운데 로고(=홈) 양옆에 물방울 아이콘.
 * 이름은 PC 위 메뉴와 같게, 묶음 안 화면은 누르면 아래로 펼침 창. 휴대폰은 예전처럼 아래 탭(.t-rail).
 */
const TOP_LABEL: Record<string, string> = { meals: '운영관리', order: '발주관리', inventory: '재고관리', sanitation: '위생관리', mall: '더채움몰', hq: '본사' }
const TOP_LEFT = ['meals', 'order']

/** 역할별로 숨기는 화면은 features/workspace/roleScreens(PC 메뉴·주소 직접 입력과 같은 목록) */
const isAccountUser = () => localStorage.getItem('user_type') === '3'

const todayLabel = () => new Date().toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' })

/**
 * 태블릿·휴대폰 공통 틀(POS 형태): 왼쪽 아이콘 메뉴 + 위 제목·거래처 + 본문 + 오른쪽 실행 패널(aside).
 * 휴대폰(700px 미만)은 메뉴가 아래 탭, 실행 패널은 본문 아래로 내려간다.
 * PC 전용 전역 스타일(body.workspace-ui)은 이 틀이 있는 동안 끈다.
 */
export default function TouchLayout({ title, subtitle, toolbar, aside, asideNarrow = false, children, onAccountChange, hideAccount = false, pcContent = false, eyebrow }: {
  title: string
  subtitle?: string
  /** 제목 옆 조회 조건(월 이동 등) */
  toolbar?: ReactNode
  /** 오른쪽 실행 패널(요약·확정 버튼) */
  aside?: ReactNode
  /** 오른쪽 패널을 좁게(본문을 넓게) — 식단표처럼 패널 내용이 짧은 화면 */
  asideNarrow?: boolean
  children: ReactNode
  /** 위 거래처 선택이 바뀔 때. 없으면 주소의 account_id만 바꾼다 */
  onAccountChange?: (accountId: string) => void
  /** 거래처와 무관한 본사 화면(식자재 관리·고객사 관리 등)은 거래처 선택을 숨긴다 */
  hideAccount?: boolean
  /** 본문이 PC 화면 부품(발주하기 등) — PC 전역 스타일을 켜 두고 본문을 PC 모양 그대로 그린다 */
  pcContent?: boolean
  /** 휴대폰 제목 위 작은 초록 글씨(기본 = 지금 묶음 이름, 홈은 거래처 이름 등) */
  eyebrow?: string
}) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [openGroup, setOpenGroup] = useState('')
  const [accounts, setAccounts] = useState<AccountOption[]>([])
  // 관리 거래처(PC와 같은 규칙: 거래처 계정 고정, 본사는 주소 → 마지막 선택)
  const accountId = workspaceAccountId(searchParams)
  const accountUser = isAccountUser()
  // 로그인 전(손님, 2026-11-12): 메뉴는 보이지만 홈·더채움몰 말고는 누를 수 없고, 거래처 선택·사용자·로그아웃이 없다
  const signedIn = useSignedIn()
  // 공급사 사업장 매핑 색(왼쪽 웰스토리 주황 · 오른쪽 아워홈 파랑) — 본사만
  const suppliers = useAccountSuppliers(!accountUser && signedIn)

  useTouchBody(pcContent)

  useEffect(() => {
    if (accountUser || !signedIn) return
    let alive = true
    getAccountOptions().then(rows => { if (alive) setAccounts(rows) }).catch(() => { if (alive) setAccounts([]) })
    return () => { alive = false }
  }, [accountUser, signedIn])

  const groups = NAV.filter(group => SHOW_MALL || group.key !== 'mall')
    .filter(group => !((accountUser || !signedIn) && group.hqOnly))
    .map(group => ({ ...group, items: group.items.filter(item => signedIn ? visibleForRole(item.to) : !HQ_ONLY_PATHS.includes(item.to)) }))
    .filter(group => group.items.length > 0)
  const activeGroup = groups.find(group => group.items.some(item => pathname === item.to || pathname.startsWith(`${item.to}/`)))?.key || ''
  const flyout = groups.find(group => group.key === openGroup)
  // 넓은 메뉴(1100px 이상)에서 펼친 묶음. 처음엔 지금 화면이 든 묶음
  const [expandedChoice, setExpandedChoice] = useState<string | null>(null)
  const expanded = expandedChoice ?? activeGroup

  const canOpen = (to: string) => signedIn || to === '/home' || guestCanOpen(to)
  const go = (to: string) => {
    if (!canOpen(to)) return
    setOpenGroup('')
    navigate(accountId ? `${to}?${new URLSearchParams({ account_id: accountId })}` : to)
  }
  const pressGroup = (group: NavGroup) => {
    if (group.items.length === 1) { if (canOpen(group.items[0].to)) go(group.items[0].to) }
    else if (window.matchMedia('(min-width: 1100px)').matches) setExpandedChoice(expanded === group.key ? '' : group.key)
    else setOpenGroup(current => current === group.key ? '' : group.key)
  }
  const changeAccount = (value: string) => {
    // 로그인한 사람의 거래처 정보(account_id·account_name)는 건드리지 않고 '관리 거래처'만 바꾼다(비우면 전체 거래처)
    rememberWorkspaceAccount(value)
    const next = new URLSearchParams(searchParams)
    if (value) next.set('account_id', value); else next.delete('account_id')
    setSearchParams(next, { replace: true })
    onAccountChange?.(value)
  }
  const accountName = accounts.find(option => option.value === accountId)?.text || localStorage.getItem('account_name') || ''

  const userName = localStorage.getItem('user_name') || ''
  const topGroups = groups.filter(group => group.key !== 'home')
  const homeGroup = groups.find(group => group.key === 'home')
  const pressTop = (group: NavGroup) => {
    if (group.items.length === 1) { if (canOpen(group.items[0].to)) go(group.items[0].to) }
    else setOpenGroup(current => current === group.key ? '' : group.key)
  }
  const topItem = (group: NavGroup, index: number) => {
    const locked = group.items.length === 1 && !canOpen(group.items[0].to)
    return <button key={group.key} type="button"
      className={`t-topnav__item is-${index % 2 ? 'blue' : 'orange'}${activeGroup === group.key ? ' is-active' : ''}${openGroup === group.key ? ' is-open' : ''}${locked ? ' is-locked' : ''}`}
      aria-current={activeGroup === group.key ? 'page' : undefined} aria-disabled={locked || undefined}
      aria-expanded={group.items.length > 1 ? openGroup === group.key : undefined} onClick={() => pressTop(group)}>
      <i className="t-topnav__blob" aria-hidden="true" />
      <span>{TOP_LABEL[group.key] || group.label}</span>
    </button>
  }
  // 휴대폰(700px 미만, 2026-11-23 사용자 시안): 위 로고 · ☰(전체 메뉴), 아래 물방울 메뉴(모든 화면 고정, 선택한 묶음은 주황으로 떠오름)
  const [menuOpen, setMenuOpen] = useState(false)
  const groupLabel = activeGroup && activeGroup !== 'home' ? (TOP_LABEL[activeGroup] || '') : '홈'
  const leftTop = topGroups.filter(group => TOP_LEFT.includes(group.key))
  const rightTop = topGroups.filter(group => !TOP_LEFT.includes(group.key))

  return <div className={`t-app${pcContent ? ' is-pc-content' : ''}${aside ? ' has-aside' : ''}${aside && asideNarrow ? ' is-aside-narrow' : ''}`}>
    <nav className="t-rail" aria-label="메뉴">
      <div className="t-rail__brand">
        <img className="t-rail__logo" src={logo} alt="더채움" />
      </div>
      <div className="t-rail__items">
        {groups.map(group => {
          const expandedHere = group.items.length > 1 && expanded === group.key
          return <div key={group.key} className="t-rail__group">
            <button type="button"
              className={`t-rail__item${activeGroup === group.key ? ' is-active' : ''}${openGroup === group.key ? ' is-open' : ''}${group.items.length === 1 && !canOpen(group.items[0].to) ? ' is-locked' : ''}`}
              aria-disabled={group.items.length === 1 && !canOpen(group.items[0].to) ? true : undefined}
              aria-expanded={group.items.length > 1 ? expandedHere || openGroup === group.key : undefined}
              onClick={() => pressGroup(group)}>
              <TouchIcon name={group.icon} />
              <span>{group.label}</span>
            </button>
            {/* 넓은 화면: 묶음 안 화면을 메뉴 아래에 펼친다(좁은 화면은 펼침 창) */}
            {expandedHere && <ul className="t-rail__sub">
              {group.items.map(item => <li key={item.to}>
                <button type="button" className={`${pathname === item.to ? 'is-active' : ''}${canOpen(item.to) ? '' : ' is-locked'}`} aria-disabled={canOpen(item.to) ? undefined : true} onClick={() => go(item.to)}>{item.label}</button>
              </li>)}
            </ul>}
          </div>
        })}
      </div>
      {signedIn && <div className="t-rail__foot">
        {userName && <span className="t-rail__user"><i>{userName.slice(0, 1)}</i><span>{userName}</span></span>}
        <button type="button" className="t-rail__item t-rail__logout" onClick={logout}>
          <TouchIcon name="logout" />
          <span>로그아웃</span>
        </button>
      </div>}
    </nav>

    {/* 태블릿 위 메뉴(휴대폰에서는 숨김) */}
    <header className="t-topnav" aria-label="메뉴">
      <span className="t-topnav__glow" aria-hidden="true" />
      <nav className="t-topnav__side is-left">{leftTop.map((group, i) => topItem(group, i))}</nav>
      <button type="button" className="t-topnav__brand" aria-label="홈으로" onClick={() => homeGroup ? go(homeGroup.items[0].to) : go('/home')}>
        <img src={logo} alt="더채움 THE CHAEWOOM" />
      </button>
      <nav className="t-topnav__side is-right">{rightTop.map((group, i) => topItem(group, i + 1))}</nav>
      {signedIn && <button type="button" className="t-topnav__logout" aria-label="로그아웃" title={userName ? `${userName} · 로그아웃` : '로그아웃'} onClick={logout}><TouchIcon name="logout" size={20} /></button>}
    </header>

    {/* 휴대폰 위 머리: 로고(=홈) · ☰ 전체 메뉴 */}
    <header className="t-mhead">
      <button type="button" className="t-mhead__brand" aria-label="홈으로" onClick={() => homeGroup ? go(homeGroup.items[0].to) : go('/home')}><img src={logo} alt="더채움 THE CHAEWOOM" /></button>
      <button type="button" className="t-mhead__menu" aria-label="전체 메뉴" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}>
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
      </button>
    </header>
    {/* 휴대폰 아래 물방울 메뉴(모든 화면) */}
    <nav className={`t-mnav${openGroup ? ' has-open' : ''}`} aria-label="메뉴">
      {topGroups.map(group => {
        const locked = group.items.length === 1 && !canOpen(group.items[0].to)
        return <button key={group.key} type="button" className={`t-mnav__item${activeGroup === group.key ? ' is-active' : ''}${openGroup === group.key ? ' is-open' : ''}${locked ? ' is-locked' : ''}`}
          aria-current={activeGroup === group.key ? 'page' : undefined} aria-disabled={locked || undefined} aria-expanded={group.items.length > 1 ? openGroup === group.key : undefined}
          title={TOP_LABEL[group.key] || group.label} onClick={() => pressTop(group)}>
          <i className="t-mnav__blob" aria-hidden="true" /><span>{TOP_LABEL[group.key] || group.label}</span>
        </button>
      })}
    </nav>
    {menuOpen && <div className="t-flyout-backdrop t-mdrawer-backdrop" role="presentation" onClick={() => setMenuOpen(false)}>
      <section className="t-mdrawer" role="dialog" aria-label="전체 메뉴" onClick={e => e.stopPropagation()}>
        <header className="t-mdrawer__head"><strong>{userName ? `${userName} 님` : '메뉴'}</strong>
          <button type="button" className="t-mhead__menu" aria-label="메뉴 닫기" onClick={() => setMenuOpen(false)}><TouchIcon name="close" size={18} /></button></header>
        <div className="t-mdrawer__body">
          {groups.map(group => <div key={group.key} className="t-mdrawer__group">
            <h3>{group.key === 'home' ? '홈' : TOP_LABEL[group.key] || group.label}</h3>
            <ul>{group.items.map(item => <li key={item.to}><button type="button" className={`${pathname === item.to ? 'is-active' : ''}${canOpen(item.to) ? '' : ' is-locked'}`}
              aria-disabled={canOpen(item.to) ? undefined : true} onClick={() => { setMenuOpen(false); go(item.to) }}>{item.label}</button></li>)}</ul>
          </div>)}
        </div>
        {signedIn && <button type="button" className="t-btn is-block t-mdrawer__logout" onClick={logout}><TouchIcon name="logout" size={18} />로그아웃</button>}
      </section>
    </div>}

    {flyout && <div className="t-flyout-backdrop" role="presentation" onClick={() => setOpenGroup('')}>
      <section className="t-flyout" role="dialog" aria-label={`${flyout.label} 메뉴`} onClick={e => e.stopPropagation()}>
        <h2>{flyout.label}</h2>
        <ul>
          {flyout.items.map(item => <li key={item.to}>
            <button type="button" className={`${pathname === item.to ? 'is-active' : ''}${canOpen(item.to) ? '' : ' is-locked'}`} aria-disabled={canOpen(item.to) ? undefined : true} onClick={() => go(item.to)}>
              <strong>{item.label}</strong>
              {canOpen(item.to) ? item.hint && <small>{item.hint}</small> : <small>로그인 후 이용할 수 있어요</small>}
            </button>
          </li>)}
        </ul>
      </section>
    </div>}

    <div className="t-page">
      <header className="t-top">
        <div className="t-top__title">
          <p><span className="t-top__date">{todayLabel()}</span><span className="t-top__group">{eyebrow ?? groupLabel}</span></p>
          <h1>{title}</h1>
          {subtitle && <span>{subtitle}</span>}
        </div>
        {toolbar && <div className="t-top__toolbar">{toolbar}</div>}
        {!hideAccount && signedIn && <div className="t-top__account">
          {accountUser
            ? <span className="t-chip"><TouchIcon name="store" />{accountName || '내 거래처'}</span>
            : <TouchAccountPicker accounts={accounts} accountId={accountId} suppliers={suppliers} onChange={changeAccount} />}
        </div>}
      </header>
      <div className="t-body">
        {/* PC 본문: PC 틀(TopMenuLayout)과 같은 감싸는 칸(rd top-layout · top-page)을 둬서 PC 화면 규칙이 그대로 먹게 */}
        <main className="t-main">{pcContent ? <div className="rd top-layout is-work t-pc-frame" data-theme="light"><div className="top-page">{children}</div></div> : children}</main>
        {aside && <aside className="t-aside">{aside}</aside>}
      </div>
    </div>
  </div>
}

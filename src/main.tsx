import WorkspaceBoundary from './components/WorkspaceBoundary'
import OrderWorkspace from './pages/order/OrderWorkspace'
import InventoryHistory from './pages/inventory/InventoryHistory'
import { installWorkspaceSession } from './api/workspaceSession'
import { installRequestLoading } from './api/requestLoading'
import GlobalLoading from './components/GlobalLoading'
import PurchaseOrderManager from './pages/order/PurchaseOrderManager'
import OrderHistoryManager from './pages/order/OrderHistoryManager'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import './index.css'
import Home from './pages/Home.tsx'
import HomeClassic from './pages/HomeClassic.tsx'
import AccountInventoryManager from './pages/inventory/AccountInventoryManager.tsx'
import IngredientMasterManager from './pages/inventory/IngredientMasterManager.tsx'
import OrderManager from './pages/order/OrderManager.tsx'
import AccountMenuManager from './pages/operations/AccountMenuManager.tsx'
import AccountMenuImport from './pages/operations/AccountMenuImport.tsx'
import AccountManager from './pages/operations/AccountManager.tsx'
import MenuManager from './pages/operations/MenuManager.tsx'
import TableMealsManager from './pages/operations/TableMealsManager.tsx'
import Payment from './pages/Payment.tsx'
import PaymentResult from './pages/PaymentResult.tsx'
import VendorSanitation from './pages/sanitation/VendorSanitation.tsx'
import WelstoryOrder from './pages/order/WelstoryOrder.tsx'
import SupplierIntegrationDashboard from './pages/order/SupplierIntegrationDashboard.tsx'
import SupplierSiteMapping from './pages/order/SupplierSiteMapping.tsx'
import SearchAnalytics from './pages/operations/SearchAnalytics.tsx'
import AiUsage from './pages/operations/AiUsage.tsx'
import BatchRuns from './pages/operations/BatchRuns.tsx'
import MealPlanTemplates from './pages/operations/MealPlanTemplates.tsx'
import MealSlots from './pages/operations/MealSlots.tsx'
import InitialSetup from './pages/operations/InitialSetup.tsx'
import PurchaseLedger from './pages/operations/PurchaseLedger.tsx'
import MarginRates from './pages/operations/MarginRates.tsx'
import ContentBoard from './pages/contents/ContentBoard.tsx'
import ContentManager from './pages/contents/ContentManager.tsx'
import ContentStats from './pages/contents/ContentStats.tsx'
import DistProducts from './pages/distribution/DistProducts.tsx'
import DistPartners from './pages/distribution/DistPartners.tsx'
import DistOrders from './pages/distribution/DistOrders.tsx'
import DistAccounts from './pages/distribution/DistAccounts.tsx'
import MallProducts from './pages/mall/MallProducts.tsx'
import MallCheckout from './pages/mall/MallCheckout.tsx'
import MallOrders from './pages/mall/MallOrders.tsx'
import { MallSignedInOnly } from './pages/mall/MallLayout.tsx'
import { DeviceRoute } from './mobile/deviceMode'
import OrderWorkspaceTouch from './mobile/pages/OrderWorkspaceTouch'
import HomeTouch from './mobile/pages/HomeTouch'
import TableMealsTouch from './mobile/pages/TableMealsTouch'
import InventoryTouch from './mobile/pages/InventoryTouch'
import OrdersTouch from './mobile/pages/OrdersTouch'
import HistoryTouch from './mobile/pages/HistoryTouch'
import IngredientMasterTouch from './mobile/pages/IngredientMasterTouch'
import SiteMappingTouch from './mobile/pages/SiteMappingTouch'
import SupplierTouch from './mobile/pages/SupplierTouch'
import AccountConfigTouch from './mobile/pages/AccountConfigTouch'
import SearchAnalyticsTouch from './mobile/pages/SearchAnalyticsTouch'
import AiUsageTouch from './mobile/pages/AiUsageTouch'
import MenuManagerTouch from './mobile/pages/MenuManagerTouch'
import AccountMenuTouch from './mobile/pages/AccountMenuTouch'
import WelstoryRawTouch from './mobile/pages/WelstoryRawTouch'
import SanitationTouch from './mobile/pages/SanitationTouch'
import MealPlanTemplatesTouch from './mobile/pages/MealPlanTemplatesTouch'

import './styles/WorkspaceTheme.css'
import './styles/UserTypography.css'
import './styles/QueryAndTableLayout.css'
import './styles/ResponsiveWorkspace.css'
import './styles/ControlSizing.css'
import './styles/ProcurementRefresh.css'
import './styles/Readability.css'
import './styles/PosTheme.css'
import './styles/Redesign.css'
import './styles/RedesignOrder.css'
import './styles/RedesignPages.css'

installWorkspaceSession()
// 모든 화면의 조회·저장 요청에 로딩 표시(세션 래퍼 다음에 설치해 전체 요청 시간을 잰다)
installRequestLoading()
document.body.classList.add('workspace-ui')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <GlobalLoading />
      <WorkspaceBoundary><Routes>
        {/* 발주 화면 통합: 예전 주소는 발주하기의 해당 탭으로 이동(쿼리 유지) */}
        <Route path="/order_manager/order" element={<DeviceRoute pc={<OrderWorkspace />} touch={<OrderWorkspaceTouch />} />} />
        <Route path="/order_manager/recommended" element={<DeviceRoute pc={<OrderWorkspace initialTab="recommended" />} touch={<OrderWorkspaceTouch initialTab="recommended" />} />} />
        <Route path="/inventory/history" element={<DeviceRoute pc={<InventoryHistory />} touch={<HistoryTouch />} />} />
        {/* 따로 로그인 화면 없이 홈으로 — 로그인은 홈 접속자 카드에서(PC·터치 모두, 2026-11-12 사용자 요청, features/auth/session) */}
        <Route path="/" element={<Navigate to="/home" replace />} />
        <Route path="/payment" element={<Payment />} />
        <Route path="/payment/success" element={<PaymentResult />} />
        <Route path="/payment/fail" element={<PaymentResult />} />
        <Route path="/billing/success" element={<PaymentResult />} />
        <Route path="/billing/fail" element={<PaymentResult />} />
        <Route path="/home" element={<DeviceRoute pc={<Home />} touch={<HomeTouch />} />} />
        <Route path="/search" element={<Navigate to={`/home${window.location.search}`} replace />} />
        <Route path="/home/sidebar" element={<DeviceRoute pc={<HomeClassic />} touch={<HomeTouch />} />} />
        <Route path="/home/sidebar/food-order" element={<DeviceRoute pc={<OrderWorkspace initialTab="shortage" />} touch={<OrderWorkspaceTouch initialTab="shortage" />} />} />
        <Route path="/order_manager/orders" element={<DeviceRoute pc={<PurchaseOrderManager />} touch={<OrdersTouch />} />} />
        <Route path="/order_manager/order-history" element={<DeviceRoute pc={<OrderHistoryManager />} touch={<OrderHistoryManager shell="tablet" />} />} />
        <Route path="/order_manager" element={<DeviceRoute pc={<OrderManager />} touch={<OrderWorkspaceTouch />} />} />
        <Route path="/order_manager/product-order" element={<DeviceRoute pc={<OrderWorkspace initialTab="products" />} touch={<OrderWorkspaceTouch initialTab="products" />} />} />
        <Route path="/order_manager/food_order" element={<DeviceRoute pc={<OrderWorkspace initialTab="shortage" />} touch={<OrderWorkspaceTouch initialTab="shortage" />} />} />
        <Route path="/order_manager/food_order/:menuId" element={<DeviceRoute pc={<OrderWorkspace initialTab="shortage" />} touch={<OrderWorkspaceTouch initialTab="shortage" />} />} />
        <Route path="/order_manager/welstory" element={<DeviceRoute pc={<WelstoryOrder />} touch={<WelstoryRawTouch />} />} />
        <Route path="/order_manager/suppliers" element={<DeviceRoute pc={<SupplierIntegrationDashboard />} touch={<SupplierTouch />} />} />
        <Route path="/order_manager/supplier-sites" element={<DeviceRoute pc={<SupplierSiteMapping />} touch={<SiteMappingTouch />} />} />
        <Route path="/inventory/account" element={<DeviceRoute pc={<AccountInventoryManager />} touch={<InventoryTouch />} />} />
        {/* 거래처 식재료-상품 연결 화면은 없어짐(2026-10-22: 재고는 식재료 단위). 예전 주소는 재고로 */}
        <Route path="/inventory/account-ingredients" element={<Navigate to={`/inventory/account${window.location.search}`} replace />} />
        <Route path="/inventory/ingredients" element={<DeviceRoute pc={<IngredientMasterManager />} touch={<IngredientMasterTouch />} />} />
        <Route path="/operations/menu" element={<DeviceRoute pc={<MenuManager />} touch={<MenuManagerTouch />} />} />
        <Route path="/operations/account" element={<DeviceRoute pc={<AccountManager />} touch={<AccountConfigTouch />} />} />
        <Route path="/operations/account-menu" element={<DeviceRoute pc={<AccountMenuManager />} touch={<AccountMenuTouch />} />} />
        <Route path="/operations/account-menu/import" element={<DeviceRoute pc={<AccountMenuImport />} touch={<AccountMenuTouch />} />} />
        <Route path="/operations/meal-plan-templates" element={<DeviceRoute pc={<MealPlanTemplates />} touch={<MealPlanTemplatesTouch />} />} />
        <Route path="/operations/meal-slots" element={<MealSlots />} />
        <Route path="/operations/initial-setup" element={<InitialSetup />} />
        <Route path="/operations/purchase-ledger" element={<PurchaseLedger />} />
        <Route path="/operations/margin-rates" element={<MarginRates />} />
        {/* 콘텐츠 게시판(2026-12-16): 보기는 본사·현장, 관리는 본사(HQ_ONLY_PATHS) */}
        <Route path="/contents" element={<ContentBoard />} />
        <Route path="/contents/manage" element={<ContentManager />} />
        <Route path="/contents/stats" element={<ContentStats />} />
        {/* 더채움 유통 협력사 관리(본사 전용, 2026-11-02) */}
        <Route path="/distribution/products" element={<DistProducts />} />
        <Route path="/distribution/partners" element={<DistPartners />} />
        <Route path="/distribution/orders" element={<DistOrders />} />
        <Route path="/distribution/accounts" element={<DistAccounts />} />
        {/* 더채움몰(본사·현장 누구나 주문, 내 주문은 본인 것만) */}
        <Route path="/mall" element={<MallProducts />} />
        <Route path="/mall/cart" element={<MallSignedInOnly what="장바구니 금액 확인·주문"><MallCheckout /></MallSignedInOnly>} />
        <Route path="/mall/orders" element={<MallSignedInOnly what="내 주문 보기"><MallOrders /></MallSignedInOnly>} />
        <Route path="/mall/orders/:orderId" element={<MallSignedInOnly what="내 주문 보기"><MallOrders /></MallSignedInOnly>} />
        <Route path="/operations/table-meals" element={<DeviceRoute pc={<TableMealsManager />} touch={<TableMealsTouch />} />} />
        <Route path="/operations/search-analytics" element={<DeviceRoute pc={<SearchAnalytics />} touch={<SearchAnalyticsTouch />} />} />
        <Route path="/operations/ai-usage" element={<DeviceRoute pc={<AiUsage />} touch={<AiUsageTouch />} />} />
        <Route path="/operations/batch-runs" element={<BatchRuns />} />
        <Route path="/sanitation/vendor" element={<DeviceRoute pc={<VendorSanitation />} touch={<SanitationTouch />} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes></WorkspaceBoundary>
    </BrowserRouter>
  </StrictMode>,
)

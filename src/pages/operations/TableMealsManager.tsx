import { isMainSlot, slotKindOf } from '../../api/mealSlots'
import MealPlanImpact from '../../components/MealPlanImpact'
import { formatQty } from '../../utils/formatQty'
import MealUsageControls from '../../components/MealUsageControls'
import MenuOrigins from './MenuOrigins'
import PdfMenuLine, { SlotCalories } from './PdfMenuLine'
import { similarMenus } from './menuSimilarity'
import PdfMenuRegisterModal from './PdfMenuRegisterModal'
import PdfUnmatchedBulkModal from './PdfUnmatchedBulkModal'
import AccountRecipeEditModal from './AccountRecipeEditModal'
import { getAccountMenuDetailList, getAccountMenuManagerList, menuBudgetOf } from '../../api/operations'
import type { RecipeRequest } from '../../api/recipe'
import { createPortal } from 'react-dom'
import MenuRecommendations from './MenuRecommendations'
import MenuSearchSuggest from './MenuSearchSuggest'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import LoadingScreen from '../../components/LoadingScreen'
import TopMenuLayout from '../../components/TopMenuLayout'
import TouchLayout from '../../mobile/TouchLayout'
import type { ReactNode } from 'react'
import DeadlineAlertSlot from '../../components/DeadlineAlertSlot'
import AppAlert from '../../components/AppAlert'
import RecipeActionMenu from '../../components/RecipeActionMenu'
import RecipeRegisterModal from '../../components/RecipeRegisterModal'
import RecipeViewModal from '../../components/RecipeViewModal'
import { createAiRecipeGestureHandlers } from '../../components/aiRecipeGesture'
import { mealPlanTypeOptions } from './menuManagerShared'
import { CopyPlanDialog, TemplatePickerDialog, WeekBudgetBar, SavedBudgetCard, SaveTemplateDialog } from './TableMealsExtras'
import { isHeadquarters } from '../../features/workspace/workspaceAccount'
import sheetLogo from '../../assets/logo/thefull-mark.png'
import './TableMealsManager.css'
import './TableMealsWeek.css'

/** 원가 미산정 사유 요약. 서버 사유는 '식재료: 단가 미등록, …'처럼 식재료마다 이어져 길어서 개수만 보여 준다('레시피 없음' 등은 그대로) */
const costReasonSummary = (reason?: string) => !reason ? '' : reason.includes(':') ? ` · 단가 없는 식재료 ${reason.split(', ').length}개` : ` (${reason})`
import { getAverageUsage, getIngredientStockStatus } from '../../utils/ingredientStockStatus'
import { DETAIL_MEAL_SLOT_ORDER, formatDateValue, getTableMealsQueryPeriod, parseMonthValue, weekOfDate, weekRangeLabel, type MealSlotKey } from '../../features/tableMeals/tableMealsView'
import { ActionMenu, DownloadMenu, QuickMenuCard, WeekCaloriesCard, WeekNavigator, type ActionItem, type QuickItem } from '../../features/tableMeals/TableMealsWeekParts'
import { QUICK_ICONS } from '../../features/tableMeals/tableMealsQuickIcons'
import { useShortcutLinks } from '../../features/home/shortcuts'
import { downloadBlankTemplate, downloadConfiguredTemplate } from '../../features/tableMeals/mealPlanTemplateFile'
import MealCalories from '../../features/tableMeals/MealCalories'
import MealConfigDialog from '../../features/tableMeals/MealConfigDialog'
import MealServingsModal from './MealServingsModal'
import MealCancelDialog from './MealCancelDialog'
import { useMealCancel } from '../../features/tableMeals/useMealCancel'
import { MealCancelBar, MealCancelCellTools, CanceledMealsCard } from '../../features/tableMeals/MealCancelParts'
import MenuCostMissing from '../../features/tableMeals/MenuCostMissing'
import SpecialMenuInput, { SpecialMenuDatalist } from '../../components/SpecialMenuInput'
import { useTableMealsWorkspace, AUTO_WEEKDAY_LABELS, MANUAL_FOOD_TYPE_OPTIONS, MANUAL_MENU_TYPE_OPTIONS, normalizeMenuText, formatDateLabel, getMenuFoodTypeCode, getAutoMenuCost, getMealBudgetSummary, mergeManualEveningSnacks, PDF_EXCLUDED, PDF_UNLINKED } from '../../features/tableMeals/useTableMealsWorkspace'


/** 식단 유형 이름(일반식·가성비식단…) */
const planTypeName = (type: number) => mealPlanTypeOptions.find(option => Number(option.value) === type)?.text ?? `유형 ${type}`

/** 직접 편집기 메뉴 목록에 한 번에 그리는 개수(본사 메뉴 수천 개를 다 그리면 화면이 느려진다) */
const MANUAL_MENU_LIMIT = 200

/**
 * shell: 'tablet'이면 태블릿 틀(TouchLayout, 위 물방울 메뉴) 안에 같은 본문을 그린다(2026-11-23 사용자 결정: 태블릿 식단표 = 브라우저).
 * 태블릿 배치(시안): 이번 주 식단가 = 위 오른쪽 말풍선(닫기), 주간 칼로리 = 판 아래 가로 카드, 원산지 맨 아래, 빠른메뉴는 위 메뉴가 대신해서 숨김.
 */
function TableMealsManager({ shell = 'pc' }: { shell?: 'pc' | 'tablet' }) {
  const tablet = shell === 'tablet'
  const [budgetOpen, setBudgetOpen] = useState(true)
  const frame = (children: ReactNode) => tablet
    ? <TouchLayout title="식단표 관리" pcContent>{children}</TouchLayout>
    : <TopMenuLayout title="식단표 관리">{children}</TopMenuLayout>
  const { mealServings, setMealServings, editingWeek, manualMessage, editorMenus, planMenus, favoriteOnly, setFavoriteOnly, toggleFavoriteMenu, isFavoriteMenu, templatePicker, setTemplatePicker, openTemplatePicker, applyTemplate, applyOtherAccountPlan, accountOptions, openSavedPlanEditor, editingTable, toggleSpecialMenu, specialReplace, startSpecialReplace, cancelSpecialReplace, saveDraftAsTemplate, pdfMenuOverrides, rememberPdfLinks, setRememberPdfLinks, pdfLinkMessage, fileInputRef, selectedAccountId, selectedTableMonth, setSelectedTableMonth, selectedMealPlanType, setSelectedMealPlanType, accountMealConfiguration, reloadMealConfiguration, weeklyMealSettings, setWeeklyMealSettings, isWeeklySettingsOpen, setIsWeeklySettingsOpen, tableMeals, accountMenuItems, menuError, tableError, isTableLoading, isAccountMenuLoading, isPdfParsing, pdfError, uploadedFileName, registerTarget, setRegisterTarget, originRevision, setOriginRevision, selectedTableMeal, setSelectedTableMeal, tableMealDetailItems, tableMealDetailError, isTableMealDetailLoading, selectedDetailMenu, setSelectedDetailMenu, detailItems, setDetailItems, menuShortageById, tableMealShortageById, detailError, isDetailLoading, recipeMenuState, setRecipeMenuState, recipeViewRequest, setRecipeViewRequest, recipeViewMode, setRecipeViewMode, recipeRegisterRequest, setRecipeRegisterRequest, autoWeekValue, setAutoWeekValue, autoGeneratedResult, isTableSaving, plannedServings, setPlannedServings, savedStockCheck, setSavedStockCheck, persistPlan, saveAndOrder, saveCurrentAndOrder, preparePlan, isManualEditorOpen, mealEditorSource, manualDays, manualEveningSnackItems, manualTarget, setManualTarget, manualSearchText, setManualSearchText, manualFoodTypeFilter, setManualFoodTypeFilter, manualMenuTypeFilter, setManualMenuTypeFilter, alert, parsedPdfResult, updateWeeklyMealSetting, selectedAutoWeek, displayedMealResult, selectedAccountName, configuredMealSlotRows, matchedCount, tableMealDetailDays, manualSelectedDay, filteredManualMenus, closeAlert, handleUploadClick, openTableMealDetail, closeTableMealDetail, tableMealAccountName, printTableMealDetail, handleFileChange, transferPdfToEditor, setPdfOverride, openRegisterModal, handleRegisteredMenu, rawParsedResult, excelSheetOptions, excelSheetName, setExcelSheetName, excludedCourses, setExcludedCourses, unmatchedPdfMenus, handleBulkLinkedMenus, excludePdfTexts, closeManualEditor, getManualMealItems, addManualMenu, removeManualMenu, clearManualMeal, saveManualTableMeals, getMenuShortageClass, getTableMealShortageClass, goToFoodOrder, checkCurrentDraftStock, createShortageOrder, buildRecipeRequest, setAccountMenuItems, setAlert, expectedPlanTypeOf, planTypeMismatches } = useTableMealsWorkspace()
  // 메뉴 추가 목록: 검색·필터가 바뀌면 맨 위로(전엔 스크롤 위치가 남았음, 2026-11-25)
  const manualMenuListRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => { manualMenuListRef.current?.scrollTo({ top: 0 }) }, [manualSearchText, manualFoodTypeFilter, manualMenuTypeFilter, favoriteOnly, selectedMealPlanType])
  // 검색 연관 메뉴: 분류·유형 필터와 상관없이 같은 식단 유형 전체에서
  const suggestMenus = useMemo(() => editorMenus.filter(menu => (menu.meal_plan_type ?? 0) === selectedMealPlanType), [editorMenus, selectedMealPlanType])
  // 본문 보기: 저장된 식단 / 새로 만드는 식단(PDF·자동). 새 결과가 생기면 그쪽으로, 저장된 식단을 고르면 그쪽으로
  const [view, setView] = useState<'saved' | 'draft'>('saved')
  // 식단표 편집 창 위쪽 접는 판(원산지·도움말) — 2026-12-18 화면 정리: 평소엔 접어 식단 칸을 넓게
  const [manualPanel, setManualPanel] = useState<'' | 'origins' | 'help'>('')
  const [isMealConfigOpen, setIsMealConfigOpen] = useState(false)
  /** 끼니별 식수 창(2026-12-18) */
  const [isServingsOpen, setIsServingsOpen] = useState(false)
  /** 본사: 편집 중인 식단을 금액대 템플릿으로 저장하는 창 */
  const [isSaveTemplateOpen, setIsSaveTemplateOpen] = useState(false)
  const [isCopyOpen, setIsCopyOpen] = useState(false)
  /** PDF 미등록 메뉴 한꺼번에 정리 창 */
  const [isBulkOpen, setIsBulkOpen] = useState(false)
  /** 표준 양식 받기: 빈 양식 / 설정 양식(거래처·주차 날짜·식사 구성) 고르기 */
  const [templateChoice, setTemplateChoice] = useState(false)
  const [templateError, setTemplateError] = useState('')
  const configuredTemplateBlocker = !selectedAccountId ? "위 '관리 거래처'에서 거래처를 먼저 고르세요."
    : !selectedAutoWeek ? '주차를 먼저 고르세요.'
    : configuredMealSlotRows.length === 0 ? "이 거래처는 '식사 구성'이 아직 없습니다. 식사 구성을 먼저 정해 주세요." : ''
  const downloadConfigured = async () => {
    if (configuredTemplateBlocker || !selectedAutoWeek) return
    setTemplateError('')
    try {
      await downloadConfiguredTemplate({ accountName: selectedAccountName || selectedAccountId, week: selectedAutoWeek, slots: configuredMealSlotRows,
        mealPlanTypeName: mealPlanTypeOptions.find(option => Number(option.value) === selectedMealPlanType)?.text })
      setTemplateChoice(false)
    } catch (error) { setTemplateError(error instanceof Error ? error.message : '양식을 만들지 못했습니다.') }
  }
  /** 이 업장 레시피 수정 창(메뉴 누르면 나오는 메뉴에서 연다) */
  const [recipeEditRequest, setRecipeEditRequest] = useState<RecipeRequest | null>(null)
  // 레시피를 고치면 메뉴 원가·부족량 표시와, 열려 있는 식자재 상세 창을 새 레시피로 다시 읽는다
  const reloadAfterRecipeChange = () => {
    if (!selectedAccountId) return
    void getAccountMenuManagerList(selectedAccountId).then(setAccountMenuItems).catch(() => {})
    const menuId = selectedDetailMenu?.menu_id
    if (menuId) void getAccountMenuDetailList(menuId, selectedAccountId).then(setDetailItems).catch(() => {})
  }
  /** 처리 창이 열린 메뉴 줄(한 번에 하나) */
  const [openLineKey, setOpenLineKey] = useState('')
  useEffect(() => { if (displayedMealResult) setView('draft') }, [displayedMealResult])
  const showDraft = Boolean(displayedMealResult) && (view === 'draft' || !selectedTableMeal)
  const shortageMenuCount = selectedTableMeal ? Object.keys(tableMealShortageById).length : 0
  const hq = isHeadquarters()

  // ---- 주 이동(2026-11-23): 몇월 몇주차 앞뒤 화살표·달력. 주는 월~일, 월요일이 속한 달의 주차(조회월·주차 상태를 함께 바꾼다)
  const goToDate = (date: Date) => {
    const week = weekOfDate(formatDateValue(date))
    if (!week) return
    setSelectedTableMonth(week.month)
    setAutoWeekValue(week.week)
  }
  // 처음엔 오늘이 든 주(이어서 만들던 식단이 있으면 그 주를 그대로 둔다)
  useEffect(() => {
    let hasDraft = false
    try { hasDraft = Boolean(sessionStorage.getItem(`plan-editor:${selectedAccountId}`)) } catch { /* 저장소를 못 읽으면 이번 주로 */ }
    if (!hasDraft) goToDate(new Date())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  /** 고른 주의 저장된 식단표(최근 것부터). 주를 옮기면 그 주 식단표가 바로 열린다(예전 '저장된 식단표' 목록 대신) */
  const weekTables = useMemo(() => {
    const { year, month } = parseMonthValue(selectedTableMonth)
    const week = Number(autoWeekValue) + 1
    return tableMeals
      .filter(item => { const period = getTableMealsQueryPeriod(item, selectedTableMonth); return period.table_year === year && period.table_month === month && period.table_week === week })
      .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
  }, [tableMeals, selectedTableMonth, autoWeekValue])
  /** 달력에 표시할 식단표 있는 주(월요일 날짜) — 불러온 달만 안다 */
  const savedWeeks = useMemo(() => new Set(tableMeals.map(item => getTableMealsQueryPeriod(item, selectedTableMonth).start_date)), [tableMeals, selectedTableMonth])
  useEffect(() => {
    if (isTableLoading) return
    if (selectedTableMeal && weekTables.some(item => item.table_id === selectedTableMeal.table_id)) return
    if (weekTables[0]) openTableMealDetail(weekTables[0])
    else if (selectedTableMeal) closeTableMealDetail()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekTables, isTableLoading])
  const todayValue = formatDateValue(new Date())
  /** 식단표 줄(식사). 이 거래처 식단이면 거래처 식사 구성, 아니면 기본 줄 */
  const sheetRows: Array<{ id: string; key: string; label: string; code?: number; kind?: string }> =
    selectedTableMeal?.account_id === selectedAccountId && configuredMealSlotRows.length > 0 ? configuredMealSlotRows : DETAIL_MEAL_SLOT_ORDER
  /** 본식 줄(조식·중식·석식 등 — 식사 이름을 주황으로, 칼로리 표 열) */
  const mainRowIds = new Set(sheetRows.filter(row => row.code != null ? isMainSlot(row.code, row.kind) : ['breakfast', 'lunch', 'dinner'].includes(row.id)).map(row => row.id))
  /** 저장된 식단의 끼니 취소(사유 필수)·취소 이력(2026-12-18). 옮기기는 하지 않음 */
  const mealCancel = useMealCancel({
    accountId: selectedTableMeal?.account_id || selectedAccountId,
    tableId: selectedTableMeal && !showDraft ? selectedTableMeal.table_id : '',
    onChanged: () => { setOriginRevision(r => r + 1); if (selectedTableMeal) setSelectedTableMeal({ ...selectedTableMeal }) },
  })

  // 본사 '동작'(동그란 버튼 → 아래로 펼침). 예전 조회 줄 버튼들과 같은 조건
  const actionItems: ActionItem[] = hq ? [
    ...(selectedAccountId ? [{ key: 'config', label: '식사 구성', hint: configuredMealSlotRows.length === 0 ? '제공할 식사를 먼저 정해 주세요' : configuredMealSlotRows.map(slot => slot.label).join(' · '), onClick: () => setIsMealConfigOpen(true) }] : []),
    ...(selectedAccountId && selectedAutoWeek && configuredMealSlotRows.length > 0 ? [{ key: 'weekly', label: `편성 설정${Object.keys(weeklyMealSettings).length > 0 ? ` · ${Object.keys(weeklyMealSettings).length}` : ''}`, hint: '이번 주만 날짜·식사별 식사분류·식단유형·특식 메뉴 바꾸기', onClick: () => setIsWeeklySettingsOpen(true) }] : []),
    { key: 'template-file', label: '표준 양식 받기', hint: '빈 양식 또는 이 거래처·주차·식사 구성이 들어간 양식', onClick: () => setTemplateChoice(true) },
    { key: 'upload', label: '식단표 불러오기', hint: '식단표 PDF·엑셀(.xlsx)을 읽어 요일·식사별로 불러옵니다(파일은 서버에 저장하지 않음)', onClick: handleUploadClick },
    { key: 'template', label: '템플릿 식단표 불러오기', hint: '거래처 1일 식단가와 같은 금액대의 본사 템플릿을 선택한 주차로 불러옵니다', disabled: selectedAccountId === '' || isAccountMenuLoading, onClick: () => void openTemplatePicker() },
    { key: 'copy', label: '다른 거래처 식단표 가져오기', hint: '다른 거래처의 저장된 식단표를 선택한 주차로 가져와 예정 식수를 넣고 저장합니다', disabled: selectedAccountId === '' || isAccountMenuLoading, onClick: () => setIsCopyOpen(true) },
  ] : []
  const shortcutLinks = useShortcutLinks(['order', 'inventory', 'menu'])
  const quickItems: QuickItem[] = [
    hq ? { key: 'edit', label: '식단표 수정', icon: QUICK_ICONS.edit, onClick: openSavedPlanEditor, disabled: !selectedTableMeal || isTableMealDetailLoading || tableMealDetailItems.length === 0 }
      : { key: 'print', label: '인쇄', icon: QUICK_ICONS.print, onClick: printTableMealDetail, disabled: !selectedTableMeal || showDraft },
    ...shortcutLinks.map(link => ({ key: link.key, label: link.key === 'menu' ? '레시피 바로가기' : link.key === 'order' ? '발주하기' : '재고 관리', icon: link.icon, to: link.to })),
  ]
  /** 끼니별 식수: 편집 중이면 그 식단표 주, 아니면 고른 주 */
  const servingsWeek = isManualEditorOpen && editingWeek ? editingWeek : selectedAutoWeek
  const servingsDays = (servingsWeek?.dates ?? []).map(date => ({ value: formatDateValue(date), label: `${formatDateLabel(date)} (${AUTO_WEEKDAY_LABELS[(date.getDay() + 6) % 7]})` }))
  const servingsButton = selectedAccountId && servingsWeek && configuredMealSlotRows.length > 0
    ? <button type="button" className="table-meals-modal__button is-secondary" onClick={() => setIsServingsOpen(true)}>끼니별 식수{Object.keys(mealServings).length > 0 ? ` · ${Object.keys(mealServings).length}곳 다름` : ''}</button> : null
  /** 판 위쪽: 왼쪽 위 장식 · 가운데 몇월 몇주차 · 오른쪽 예정 식수·다운로드·(본사)동작 */
  const sheetTop = <div className="tmw-sheet__top no-print">
    {/* 2026-11-23 시안 모서리 그대로: 위 초록 잎, 그 아래 파랑 초승달, 왼쪽 주황(파랑 → 주황 → 초록 순으로 겹침) */}
    <svg className="tmw-sheet__deco" viewBox="0 0 126 108" aria-hidden="true">
      <path d="M0 0H102C94 44 66 70 34 80L0 70Z" fill="#1797CC" />
      <path d="M0 48C14 42 32 39 48 38C44 58 40 74 33 80C24 92 12 102 0 108Z" fill="#FE9E2A" />
      <path d="M0 0H126C108 18 92 29 64 36C38 42 12 40 0 58Z" fill="#639740" />
    </svg>
    <WeekNavigator weekDates={selectedAutoWeek?.dates ?? []} label={selectedAutoWeek?.label ?? '-'}
      rangeLabel={selectedAutoWeek ? `${selectedAutoWeek.dates[0].getFullYear()}. ${weekRangeLabel(selectedAutoWeek)}` : ''} savedWeeks={savedWeeks} onPick={goToDate} />
    <div className="tmw-sheet__tools">
      <label className="tmw-servings"><span>기본 식수</span><input aria-label="기본 식수" type="number" min="1" step="1" value={plannedServings} onChange={event => setPlannedServings(event.target.value)} placeholder="식수" /><span>명</span></label>
      {servingsButton}
      <DownloadMenu accountId={selectedTableMeal?.account_id || selectedAccountId} tableId={showDraft ? '' : selectedTableMeal?.table_id ?? ''} onPrint={printTableMealDetail} />
      {hq ? <ActionMenu items={actionItems} extra={<label className="tmw-action__type"><span>식단 유형</span>
        <select value={selectedMealPlanType} onChange={event => setSelectedMealPlanType(Number(event.target.value))}>
          {mealPlanTypeOptions.map(option => <option key={option.value} value={option.value}>{option.text}</option>)}
        </select></label>} /> : null}
    </div>
    {selectedTableMeal && displayedMealResult ? <div className="rd-seg tmw-sheet__view" role="tablist" aria-label="보기">
      <button type="button" role="tab" aria-selected={!showDraft} className={!showDraft ? 'is-active' : ''} onClick={() => setView('saved')}>저장된 식단</button>
      <button type="button" role="tab" aria-selected={showDraft} className={showDraft ? 'is-active' : ''} onClick={() => setView('draft')}>새로 만드는 식단</button>
    </div> : null}
  </div>

  return (
    <div className="table-meals-page">
      {savedStockCheck ? createPortal(<div style={{ position: 'fixed', inset: 0, zIndex: 3000, background: '#0008', display: 'grid', placeItems: 'center', padding: 24 }}><section className="draft-stock-check" role="dialog" aria-modal="true" aria-label="등록 전 식단의 부족재고" style={{ background: 'white', padding: 24, borderRadius: 12, width: 'min(1100px, 95vw)', maxHeight: '85vh', overflow: 'auto' }}>
        <h2>등록 전 식단의 부족재고 확인</h2><p>아직 식단표를 저장하지 않았습니다. 발주는 식단을 저장한 뒤 그 식단 기준으로 합니다(어느 끼니 때문에 발주했는지 남깁니다). 현재고와 기발주 미입고량은 한 번씩 차감합니다.</p>
        {savedStockCheck.loading ? <p>식단 필요량과 재고를 확인하고 있습니다.</p> : savedStockCheck.error ? <p role="alert">부족량 확인 실패: {savedStockCheck.error}</p> : <>
          {savedStockCheck.result?.missing_recipe_menus?.length ? <div className="draft-stock-check__missing" role="alert">
            <strong>1인분 식재료(레시피)가 없는 메뉴 {savedStockCheck.result.missing_recipe_menus.length}개 · 이대로는 식단표를 저장할 수 없어요</strong>
            <span>메뉴를 눌러 식재료를 넣거나, 사서 그대로 내는 완제품이면 '완제품', 발주·재고와 무관하면 '레시피 없는 메뉴'를 체크한 뒤 '재고 다시 확인'을 누르세요.</span>
            <ul>{savedStockCheck.result.missing_recipe_menus.map(menu => <li key={menu.menu_id}><button type="button" className="table-meals-modal__button is-secondary"
              onClick={() => setRecipeEditRequest({ menu_id: menu.menu_id, menu_name: menu.menu_name || menu.menu_id, account_id: savedStockCheck.criteria.account_id, account_name: selectedAccountName, source: 'table-meals', ingredients: [] })}>{menu.menu_name || menu.menu_id} · 레시피 넣기</button></li>)}</ul>
          </div> : null}
          <h3>① 부족 식재료 <small>식단 기간 전체 필요량 기준 · 식재료별 합계</small></h3>
          <p>{savedStockCheck.result?.ingredients.length ? `부족 또는 확인이 필요한 식재료 ${savedStockCheck.result.ingredients.length}개입니다.` : '이 식단의 추가 발주가 필요한 식재료가 없습니다.'}</p>
          <div className="workspace-table-scroll" tabIndex={0} role="region" aria-label="부족 식재료 테이블"><table style={{ width: '100%' }}><thead><tr><th>식재료</th><th>필요량</th><th>안전재고</th><th>현재고</th><th>기발주 미입고</th><th>부족량</th></tr></thead><tbody>{savedStockCheck.result?.ingredients.map(row => <tr key={row.ingredient_id}><td><strong>{row.ingredient_name}</strong>{row.issues.map(issue => <small key={issue} className="draft-stock-check__issue">{issue}</small>)}</td>{[row.required_qty, row.safe_stock_qty, row.current_qty, row.incoming_qty, row.shortage_qty].map((quantity, index) => <td key={index} className={index === 4 ? 'draft-stock-check__shortage' : undefined}>{formatQty(quantity, row.base_unit)}</td>)}</tr>)}</tbody></table></div>
        </>}
        <MealPlanImpact impact={savedStockCheck.impact} /><div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 12, marginTop: 20 }}><button className="table-meals-modal__button is-secondary" onClick={() => setSavedStockCheck(null)}>닫기</button><button className="table-meals-modal__button is-secondary" disabled={savedStockCheck.loading} onClick={() => void preparePlan(savedStockCheck.payload, savedStockCheck.saveWhenSufficient)}>재고 다시 확인</button>
          {savedStockCheck.result?.ingredients.length ? <>
            <button className="table-meals-modal__button is-secondary" disabled={savedStockCheck.loading || isTableSaving || !!savedStockCheck.error || !!savedStockCheck.result?.missing_recipe_menus?.length || savedStockCheck.result?.ingredients.some(row => row.issues.length > 0)} onClick={() => void persistPlan(savedStockCheck.payload)}>발주는 나중에 · 식단만 저장</button>
            {/* 업무 순서 ①→②: 저장하고 바로 그 식단 기준 발주(바로 시킬 수 있는 품목은 미리 선택됨) */}
            <button className="table-meals-modal__button is-primary table-meals-next" disabled={savedStockCheck.loading || isTableSaving || !!savedStockCheck.error || !!savedStockCheck.result?.missing_recipe_menus?.length} onClick={() => void saveAndOrder(savedStockCheck.payload)}>{isTableSaving ? '저장 중…' : `저장하고 발주하기 · ${savedStockCheck.result.ingredients.length}품목 →`}</button>
          </> : <button className="table-meals-modal__button is-primary table-meals-next" disabled={savedStockCheck.loading || isTableSaving || !!savedStockCheck.error || !!savedStockCheck.result?.missing_recipe_menus?.length} onClick={() => void persistPlan(savedStockCheck.payload)}>{isTableSaving ? '저장 중…' : '식단 저장 · 추가 발주 없음'}</button>}</div>
      </section></div>, document.body) : null}
      {isTableSaving ? <LoadingScreen overlay message="식단표를 저장하고 있습니다." /> : null}
      <div className="table-meals-content">
        {/* 2026-11-10 사용자 요청: 홈화면에 맞춰 상단 메뉴 틀(사이드 메뉴·경로 머리 줄 → 홈과 같은 머리 줄·가운데 판) */}
        {frame(<>
          {/* 2026-11-23 개편(사용자 시안): 가운데 판 = 몇월 몇주차(앞뒤 주·달력) + 주간식단표, 아래 원산지 카드, 오른쪽 이번 주 식단가·빠른메뉴·주간 식사 칼로리.
              저장된 식단표 목록 대신 주를 옮기면 그 주 식단표가 바로 열린다. 본사 버튼(식사 구성·양식·불러오기·가져오기)은 '동작' 하나로 묶음 */}
          <div className={`rd rd-meals tmw${tablet ? ' tmw--tablet' : ''}`}>
          <header className="rd-meals__head">
            <h1 className="rd-sr-only">식단표 관리</h1>
            <DeadlineAlertSlot />
          </header>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf,.xlsx,.xlsm,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="table-meals-hidden-input"
            onChange={handleFileChange}
          />
          {/* 파일을 읽지 못하면 결과 칸이 숨겨지므로 안내를 여기에 보여 준다 */}
          {!isPdfParsing && pdfError && !displayedMealResult ? <p className="rd-alert table-meals-file-error" role="alert">{pdfError}</p> : null}
          <div className="tmw__grid">
            <div className="tmw__left">
              {showDraft ? <section className="tmw-card tmw-sheet" aria-label="새로 만드는 식단">
                {sheetTop}
                <div className="rd-meals__draft">
                <div className="rd-meals__saved-head"><div><h2 className="rd-h2">새로 만드는 식단</h2><span className="rd-muted rd-fs-sm">{uploadedFileName || selectedAutoWeek?.label || ''}</span></div></div>
              <div className={`table-meals-analysis${autoGeneratedResult ? ' table-meals-analysis--auto' : ''}`}>
                {menuError ? <div className="table-meals-empty">{menuError}</div> : null}
                {isPdfParsing ? <LoadingScreen compact message="식단표 파일을 분석하는 중입니다." /> : null}
                {!isPdfParsing && pdfError ? <div className="table-meals-empty">{pdfError}</div> : null}

                {!isPdfParsing && !pdfError && displayedMealResult ? (
                  <>
                    {/* 2026-10-26: 분석 요약 | 편집·저장·연결 기억을 한 줄 반반으로 — 식단표 내용이 더 보이게 */}
                    <div className={`table-meals-draft-top${parsedPdfResult ? ' is-split' : ''}`}>
                    <section className="table-meals-summary-card">
                      <strong>분석 요약</strong>
                      <p>
                        {autoGeneratedResult ? selectedAutoWeek?.label ?? '자동 식단표' : displayedMealResult.source === 'excel' ? `엑셀 시트 '${displayedMealResult.sheetName}'` : `PDF ${displayedMealResult.pageCount}페이지`}에서{' '}
                        {displayedMealResult.source === 'excel' ? '칸' : '텍스트'} {displayedMealResult.textItemCount}건을 읽었고,
                        메뉴 매핑 {matchedCount}건을 확인했습니다.
                      </p>
                      <p>요일별 식단표 구조를 유지하면서 `/`로 연결된 메뉴는 각각 분리해 매핑합니다.</p>
                      {planTypeMismatches.length > 0 ? <div className="table-meals-type-warn" role="alert">
                        <strong>식단 유형이 다른 메뉴 {planTypeMismatches.length}개 — 이대로는 저장되지 않습니다</strong>
                        <span>{[...new Map(planTypeMismatches.map(row => [row.menuName, `${row.menuName}(${planTypeName(row.menuType)})`])).values()].slice(0, 6).join(', ')}{new Set(planTypeMismatches.map(row => row.menuName)).size > 6 ? ' 외' : ''}</span>
                        <small>아래 빨간 줄 메뉴를 눌러 {planTypeName(planTypeMismatches[0].expectedType)} 메뉴로 바꾸거나 빼 주세요.</small>
                      </div> : null}
                      {parsedPdfResult && unmatchedPdfMenus.length > 0 ? <p className="table-meals-bulk-cta">본사 메뉴에 없는 표기 {unmatchedPdfMenus.length}종 <button type="button" onClick={() => setIsBulkOpen(true)}>미등록 메뉴 한꺼번에 정리</button> <small>본사 메뉴 가져오기 · 비슷한 메뉴 연결 · AI 초안으로 새로 등록</small></p> : null}
                      {!autoGeneratedResult && excelSheetOptions.length > 1 ? <p className="table-meals-excel-pick"><label>시트 <select value={excelSheetName} onChange={event => setExcelSheetName(event.target.value)}>
                        {excelSheetOptions.map(option => <option key={option.name} value={option.name}>{option.name}{option.dates.length ? ` (${option.dates[0]} ~ ${option.dates[option.dates.length - 1]})` : ''}</option>)}
                      </select></label> <small>식단표로 읽힌 시트 {excelSheetOptions.length}개</small></p> : null}
                      {!autoGeneratedResult && rawParsedResult?.courses?.length ? <p className="table-meals-excel-pick"><span>가져올 코스</span>
                        {rawParsedResult.courses.map(course => <label key={course}><input type="checkbox" checked={!excludedCourses.includes(course)} onChange={event => setExcludedCourses(current => event.target.checked ? current.filter(item => item !== course) : [...current, course])} /> {course}</label>)}
                        <small>같은 식사의 코스를 모두 고르면 메뉴가 한 식사에 합쳐집니다.</small></p> : null}
                      {displayedMealResult.unconfiguredSlots?.length ? <p role="alert">식단표의 {displayedMealResult.unconfiguredSlots.join(', ')} 칸은 이 거래처 식사 설정에 없어 빠집니다. 위 '식사 구성'에서 식사구분을 확인해주세요.</p> : null}
                    </section>

                    {parsedPdfResult && <div className="table-meals-pdf-transfer">
                      <button type="button" onClick={() => void transferPdfToEditor()}>선택한 식단 편집·저장</button>
                      <label><input type="checkbox" checked={rememberPdfLinks} onChange={event => setRememberPdfLinks(event.target.checked)} /> 직접 고른 메뉴 연결을 기억 (다음 파일부터 같은 표기는 자동 연결)</label>
                      {pdfLinkMessage && <small>{pdfLinkMessage}</small>}
                    </div>}
                    </div>
                    <MenuOrigins accountId={selectedAccountId} menuIds={displayedMealResult.days.flatMap(day => Object.values(day.meals).flatMap(items => items.flatMap(item => item.matchedMenu ? [item.matchedMenu.menu_id] : [])))} />

                    {parsedPdfResult ? <p className="pdf-legend" aria-label="메뉴 색 안내">
                      <span><i />메뉴로 연결됨</span>
                      <span><i className="is-unmatched" />미등록 — 눌러서 추천·등록·제외</span>
                      <span><i className="is-excluded" />이번 식단에서 뺌</span>
                    </p> : null}
                    <div className="table-meals-week-grid">
                      {displayedMealResult.days.map((day) => (
                        <article key={day.id} className="table-meals-day-card">
                          <header>
                            <strong>{day.label}</strong>
                            <span>{day.date || '-'}</span>
                          </header>
                          <dl>
                            {configuredMealSlotRows.map(({ key: mealKey, label: mealLabel }) => {
                              const mealItems = day.meals[mealKey as MealSlotKey] ?? []
                              if (mealItems.length === 0) {
                                return null
                              }

                              const slotCode = configuredMealSlotRows.find(s => s.key === mealKey)?.code
                              const profile = accountMealConfiguration?.profiles.find(p => p.meal_slot_code === slotCode)
                              // 이 날짜·식사에 저장될 식단 유형(주간 편성 → 식사 구성 → 화면). 다른 유형 메뉴는 불러온 즉시 빨간 줄로 알린다
                              const expectedType = slotCode == null ? selectedMealPlanType : expectedPlanTypeOf(day.date, slotCode)
                              const slotMenus = () => planMenus.filter(m => (m.meal_plan_type ?? 0) === expectedType)
                              return (
                                <div key={mealKey} className="pdf-slot">
                                  <div className="pdf-slot__head">
                                    <dt>{mealLabel}</dt>
                                    <SlotCalories menus={mealItems.filter(item => !item.excluded).map(item => item.matchedMenu)} />
                                  </div>
                                  <dd>
                                    <ul className="pdf-lines">
                                    {mealItems.map((item, itemIndex) => {
                                      const matchedMenu = item.matchedMenu
                                      const lineKey = `${day.id}/${mealKey}/${itemIndex}`
                                      const pdfOverride = pdfMenuOverrides[`${selectedAccountId}/${day.id}/${mealKey}/${itemIndex}`]
                                      const known = mealItems.filter(i => i !== item && i.matchedMenu && !i.excluded).map(i => i.matchedMenu!)
                                      const menuBudget = menuBudgetOf(profile)
                                      const remainingBudget = menuBudget != null && known.every(m => getAutoMenuCost(m) > 0) ? menuBudget - known.reduce((sum, m) => sum + getAutoMenuCost(m), 0) : undefined
                                      const usedIds = new Set(known.map(m => m.menu_id))
                                      const relinked = Boolean(matchedMenu && (item.aliasMatched || pdfOverride) && normalizeMenuText(item.text) !== normalizeMenuText(matchedMenu.menu_name))
                                      const typeMismatch = matchedMenu && (matchedMenu.meal_plan_type ?? 0) !== expectedType
                                        ? `'${matchedMenu.menu_name}'은(는) ${planTypeName(matchedMenu.meal_plan_type ?? 0)} 메뉴인데, 이 식사는 ${planTypeName(expectedType)}입니다.` : undefined
                                      return (
                                        <PdfMenuLine
                                          key={lineKey}
                                          text={item.text}
                                          matchedMenu={matchedMenu}
                                          excluded={item.excluded}
                                          linkSource={relinked ? (item.aliasMatched ? 'alias' : 'picked') : undefined}
                                          shortage={Boolean(matchedMenu && getMenuShortageClass(matchedMenu))}
                                          open={openLineKey === lineKey}
                                          onToggle={open => setOpenLineKey(open ? lineKey : '')}
                                          nameProps={matchedMenu ? createAiRecipeGestureHandlers(buildRecipeRequest(item.text, matchedMenu), setRecipeMenuState) : undefined}
                                          onShowDetail={matchedMenu ? () => setSelectedDetailMenu(matchedMenu) : undefined}
                                          // 비슷한 메뉴·식단가 추천은 본사 메뉴 수천 개와 비교하므로 처리 창을 연 줄만 계산한다
                                          typeMismatch={typeMismatch}
                                          similar={(matchedMenu && !typeMismatch) || openLineKey !== lineKey ? undefined : similarMenus(item.text, slotMenus().filter(m => !usedIds.has(m.menu_id)), 5).map(entry => entry.menu)}
                                          budgetPicks={matchedMenu || remainingBudget == null || openLineKey !== lineKey ? undefined : slotMenus()
                                            .filter(m => !usedIds.has(m.menu_id) && m.menu_cost_complete !== false && Number(m.menu_cost_per_person) > 0 && Number(m.menu_cost_per_person) <= remainingBudget)
                                            .sort((a, b) => Number(a.menu_cost_per_person) - Number(b.menu_cost_per_person)).slice(0, 6)}
                                          remainingBudget={matchedMenu ? undefined : remainingBudget}
                                          onPick={menu => setPdfOverride(day.id, mealKey, itemIndex, menu.menu_id)}
                                          onRegister={() => openRegisterModal(item.text, day, mealKey)}
                                          onExclude={() => setPdfOverride(day.id, mealKey, itemIndex, PDF_EXCLUDED)}
                                          onRestore={parsedPdfResult ? () => setPdfOverride(day.id, mealKey, itemIndex, null) : undefined}
                                          onUnlink={parsedPdfResult ? () => setPdfOverride(day.id, mealKey, itemIndex, typeMismatch || item.aliasMatched ? PDF_UNLINKED : null) : undefined}
                                        />
                                      )
                                    })}
                                    </ul>
                                  </dd>
                                </div>
                              )
                            })}
                          </dl>
                        </article>
                      ))}
                    </div>

                  </>
                ) : null}

                {!isPdfParsing && !pdfError && !displayedMealResult ? (
                  <section className="table-meals-summary-card">
                    <strong>식단표 분석 대기</strong>
                    <p>식단표 PDF나 엑셀(.xlsx)을 올리면 요일별 식단표 모양으로 결과를 보여줍니다. 엑셀이 읽히지 않으면 '표준 양식 받기'의 양식에 옮겨 올려주세요.</p>
                    <p>빨간 메뉴를 누르면 빠르게 메뉴를 등록할 수 있습니다.</p>
                  </section>
                ) : null}
              </div>
                </div>
              </section> : selectedTableMeal ? <div className="table-meals-print-area tmw__print">
                <div className="table-meals-hangyeol tmw__stack">
                  <section className="tmw-card tmw-sheet" aria-label="주간식단표">
                    {sheetTop}
                    <div className="table-meals-hangyeol__title tmw-sheet__title">
                      {/* 인쇄할 때만 보이는 더채움 그릇 로고(화면은 왼쪽 위 장식) */}
                      <img className="table-meals-hangyeol__logo" src={sheetLogo} alt="더채움" />
                      <h3>주간식단표</h3>
                      <p><strong className="table-meals-hangyeol__account">{tableMealAccountName}</strong>{selectedTableMeal.table_name ? ` · ${selectedTableMeal.table_name}` : ''}</p>
                      {weekTables.length > 1 ? <div className="tmw-sheet__tables no-print" role="group" aria-label="이 주의 식단표">
                        {weekTables.map(item => <button key={item.table_id} type="button" aria-pressed={item.table_id === selectedTableMeal.table_id}
                          className={item.table_id === selectedTableMeal.table_id ? 'is-on' : undefined} onClick={() => { openTableMealDetail(item); setView('saved') }}>{item.table_name}</button>)}
                      </div> : null}
                    </div>
                    <div className="tmw-sheet__usage no-print">
                      <MealUsageControls accountId={selectedTableMeal.account_id || selectedAccountId} tableId={selectedTableMeal.table_id} onChanged={() => { setOriginRevision(r => r + 1); setSelectedTableMeal({ ...selectedTableMeal }) }} />
                    </div>
                    <MealCancelBar cancel={mealCancel} />
                    <div className="table-meals-sheet tmw-sheet__body">
                      {isTableMealDetailLoading ? <LoadingScreen compact message="식단표 상세를 불러오는 중입니다." /> : null}
                      {!isTableMealDetailLoading && tableMealDetailError ? <div className="table-meals-empty">{tableMealDetailError}</div> : null}
                      {!isTableMealDetailLoading && !tableMealDetailError && tableMealDetailDays.length > 0 ? <>
                        <div className="tmw-sheet__scroll">
                        <table className="table-meals-hangyeol__table tmw-table">
                          <thead>
                            <tr>
                              <th className="table-meals-hangyeol__meal-head"><span className="rd-sr-only">식사</span></th>
                              {tableMealDetailDays.map((day) => (
                                <th key={day.key} className={day.date === todayValue ? 'is-today' : undefined}>
                                  <strong>{day.weekday || '-'}</strong>
                                  <span>{day.date || '-'}</span>
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {sheetRows.map((mealRow) => (
                              <tr key={mealRow.id} className={`table-meals-hangyeol__row table-meals-hangyeol__row--${mealRow.id}${mainRowIds.has(mealRow.id) ? ' is-main' : ' is-snack'}`}>
                                <th scope="row">{mealRow.label}</th>
                                {tableMealDetailDays.map((day) => {
                                  const menus = mealRow.id === 'snack-evening' ? [] : day.meals[mealRow.key] ?? []
                                  const cell = mealCancel.on && mealRow.id !== 'snack-evening' ? { date: day.date, weekday: day.weekday, rowLabel: mealRow.label, menus } : null
                                  return (
                                    <td key={`${day.key}-${mealRow.id}`} className={[day.date === todayValue ? 'is-today' : '', cell && mealCancel.cellState(cell).filled && !mealCancel.cellState(cell).cancelable ? 'tma-cell is-locked' : ''].filter(Boolean).join(' ') || undefined}>
                                      {cell ? <MealCancelCellTools cancel={mealCancel} cell={cell} /> : null}
                                      <MealCalories menus={menus} />
                                      {menus.length > 0 ? (
                                        <ul>
                                          {menus.map((menu) => (
                                            <li
                                              key={`${day.key}-${mealRow.id}-${menu.sort_order}-${menu.menu_id || menu.menu_name}`}
                                              className={`${getTableMealShortageClass(menu)}${menu.special_yn === 'Y' ? ' is-special' : ''}`}
                                              {...(menu.menu_id
                                                ? {
                                                    ...createAiRecipeGestureHandlers(
                                                      buildRecipeRequest(menu.menu_name || '-', menu),
                                                      setRecipeMenuState,
                                                      tableMealShortageById[menu.menu_id] ? { orderMenuId: menu.menu_id } : undefined,
                                                    ),
                                                    // 저장된 식단은 눌러도 레시피 메뉴(보기·이 업장 레시피 수정)가 열린다
                                                    onClick: (event: { stopPropagation: () => void; clientX: number; clientY: number }) => {
                                                      event.stopPropagation()
                                                      setRecipeMenuState({ request: buildRecipeRequest(menu.menu_name || '-', menu), x: event.clientX, y: event.clientY,
                                                        orderMenuId: tableMealShortageById[menu.menu_id] ? menu.menu_id : undefined })
                                                    },
                                                    title: '눌러서 레시피 보기 · 이 업장 레시피 수정',
                                                    style: { cursor: 'pointer' },
                                                  }
                                                : {})}
                                            >
                                              {menu.menu_name || '-'}
                                            </li>
                                          ))}
                                        </ul>
                                      ) : (
                                        <span>-</span>
                                      )}
                                    </td>
                                  )
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        </div>
                        <p className="table-meals-hangyeol__notice"><span>* 상기메뉴는 식당 수급사정에 따라 변경될 수 있습니다.</span><span>* 열량은 현재 거래처 메뉴에 등록된 1인분 칼로리의 합계입니다. 미등록 메뉴가 있으면 등록분만 표시합니다.</span></p>
                      </> : null}
                      {!isTableMealDetailLoading && !tableMealDetailError && tableMealDetailDays.length === 0 ? <div className="table-meals-empty">조회된 식단표 상세가 없습니다.</div> : null}
                    </div>
                  </section>
                  <section className="tmw-card table-meals-hangyeol__origin tmw-origin" aria-label="원산지">
                    <strong>원산지</strong>
                    <div>
                      <MenuOrigins key={`${selectedTableMeal.table_id}-${originRevision}`} tableId={selectedTableMeal.table_id} accountId={selectedTableMeal?.account_id || selectedAccountId} menuIds={tableMealDetailItems.map(item => item.menu_id)} />
                    </div>
                  </section>
                </div>
              </div> : <section className="tmw-card tmw-sheet" aria-label="주간식단표">
                {sheetTop}
                <div className="tmw-sheet__empty">
                  {isTableLoading ? <LoadingScreen compact message="식단표를 불러오는 중입니다." />
                    : tableError ? <p role="alert">{tableError}</p>
                    : selectedAccountId === '' ? <p>위 '거래처'에서 거래처를 먼저 고르세요.</p>
                    : <><strong>{selectedAutoWeek?.label ?? '이 주'} 식단표가 아직 없어요</strong>
                      <p>{hq ? "오른쪽 위 '동작'에서 식단표 불러오기(PDF·엑셀)나 템플릿 식단표 불러오기로 만드세요." : '식단표는 본사에서 만들어 올립니다. 달력이나 화살표로 다른 주를 볼 수 있어요.'}</p></>}
                </div>
              </section>}
            </div>

            <aside className="tmw__side" aria-label="이번 주 요약과 빠른메뉴">
              {selectedTableMeal && !showDraft && (!tablet || budgetOpen) ? <div className="tmw-budget">
                {tablet ? <button type="button" className="tmw-budget__close" aria-label="이번 주 식단가 닫기" onClick={() => setBudgetOpen(false)}>×</button> : null}
                <SavedBudgetCard accountId={selectedTableMeal.account_id || selectedAccountId} tableId={selectedTableMeal.table_id} revision={originRevision} />
              </div> : null}
              {tablet && selectedTableMeal && !showDraft && !budgetOpen ? <button type="button" className="rd-btn tmw-budget__open" onClick={() => setBudgetOpen(true)}>이번 주 식단가</button> : null}
              {selectedTableMeal && shortageMenuCount > 0 ? <section className="tmw-card tmw-side-card tmw-shortage">
                <h2 className="tmw-side-card__title">재료가 모자란 메뉴 {shortageMenuCount}개</h2>
                <p className="tmw-side-card__note">재고·입고예정 빼고 계산 · 식단표의 빨간 메뉴</p>
                <button type="button" className="rd-btn is-primary" onClick={() => goToFoodOrder('')}>이 식단 기준으로 발주하기</button>
              </section> : null}
              {selectedTableMeal && !showDraft ? <CanceledMealsCard cancel={mealCancel} /> : null}
              {tablet ? null : <QuickMenuCard items={quickItems} />}
              {!showDraft ? <WeekCaloriesCard days={selectedTableMeal ? tableMealDetailDays : []} slots={sheetRows} mainSlots={sheetRows.filter(row => mainRowIds.has(row.id))}
                wide={tablet} /> : null}
            </aside>
          </div>
          </div>
        </>)}
      </div>

      {isManualEditorOpen ? (
        <div className="table-meals-modal-backdrop table-meals-modal-backdrop--manual" role="presentation" onClick={closeManualEditor}>
          <section
            className="table-meals-modal table-meals-modal--manual"
            role="dialog"
            aria-modal="true"
            aria-labelledby="table-meals-manual-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="table-meals-modal__header table-meals-manual-header">
              <div>
                <p className="table-meals-modal__eyebrow">Meal Table</p>
                <h2 id="table-meals-manual-modal-title">
                  {editingTable ? '식단표 수정' : mealEditorSource === 'template' ? '템플릿으로 식단 만들기' : mealEditorSource === 'pdf' ? '불러온 식단 편집' : '식단표 편집'}
                </h2>
              </div>
              <div className="table-meals-manual-header__side">
                <span>{selectedAccountName || selectedAccountId} · {editingTable?.table_name ?? selectedAutoWeek?.label ?? '-'}</span>
                <div className="table-meals-manual-header__toggles" role="group" aria-label="편집 도움">
                  <button type="button" aria-pressed={manualPanel === 'origins'} className={manualPanel === 'origins' ? 'is-on' : ''} onClick={() => setManualPanel(current => current === 'origins' ? '' : 'origins')}>원산지 확인</button>
                  <button type="button" aria-pressed={manualPanel === 'help'} className={manualPanel === 'help' ? 'is-on' : ''} onClick={() => setManualPanel(current => current === 'help' ? '' : 'help')}>도움말</button>
                </div>
              </div>
            </div>

            {manualPanel === 'origins' ? <div className="table-meals-manual__origins">
              <MenuOrigins accountId={selectedAccountId} menuIds={mergeManualEveningSnacks(manualDays, manualEveningSnackItems).flatMap(day => Object.values(day.meals).flatMap(items => items.flatMap(item => item.matchedMenu ? [item.matchedMenu.menu_id] : [])))} />
            </div> : null}

            {manualPanel === 'help' ? <div className="table-meals-manual__guide">
              <strong>주간 식단 편집</strong>
              <span>날짜·식사 칸 선택 → 오른쪽 본사 메뉴를 눌러 추가</span>
              <span>금액은 1인 기준 · 끼니별 식단가는 넘어도 되고 주 합계로 맞추면 됩니다 · 특식은 메뉴 옆 '특'을 눌러 표시</span>
            <span>[특]·[삭제]는 메뉴에 마우스를 올리면 보여요</span>
            </div> : null}
            {manualMessage ? <p className="table-meals-manual__message" role="status">{manualMessage}</p> : null}
            <WeekBudgetBar days={manualDays} slots={configuredMealSlotRows} items={getManualMealItems} configuration={accountMealConfiguration} />
            <div className="table-meals-manual">
              <section className="table-meals-manual__grid" aria-label="주간 식단표 편집" style={{ gridTemplateColumns: `64px repeat(${Math.max(manualDays.length, 1)}, minmax(160px, 1fr))` }}>
                <div className="table-meals-manual__corner" style={{ gridColumn: 1, gridRow: 1 }}>
                  구분
                </div>
                {manualDays.map((day, dayIndex) => (
                  <div key={day.id} className="table-meals-manual__day-head" style={{ gridColumn: dayIndex + 2, gridRow: 1 }}>
                    <strong>{day.label}</strong>
                    <span>{day.date}</span>
                  </div>
                ))}

                {configuredMealSlotRows.map((mealSlot, mealRowIndex) => (
                  <Fragment key={mealSlot.id}>
                    <div
                      key={`${mealSlot.id}-label`}
                      className={`table-meals-manual__meal-head table-meals-manual__meal-head--${mealSlot.id}`}
                      style={{ gridColumn: 1, gridRow: mealRowIndex + 2 }}
                    >
                      {mealSlot.label}
                    </div>
                    {manualDays.map((day, dayIndex) => {
                      const isSelected = manualTarget?.dayId === day.id && manualTarget.rowId === mealSlot.id
                      const mealItems = getManualMealItems(day, mealSlot)
                      const budgetSummary = getMealBudgetSummary(mealItems, mealSlot.code, accountMealConfiguration)
                      // 특식 메뉴 원가만큼은 식단가를 넘어도 이 칸을 '초과'로 보지 않는다(일반 메뉴로 넘은 것만 초과)
                      const specialCost = mealItems.reduce((sum, item) => sum + (item.special && item.matchedMenu ? getAutoMenuCost(item.matchedMenu) : 0), 0)
                      const overByNormal = budgetSummary.budget != null && budgetSummary.cost - specialCost > budgetSummary.budget

                      return (
                        <button
                          key={`${day.id}-${mealSlot.id}`}
                          type="button"
                          className={`table-meals-manual__cell table-meals-manual__cell--${mealSlot.id}${
                            isSelected ? ' is-selected' : ''
                          }`}
                          style={{ gridColumn: dayIndex + 2, gridRow: mealRowIndex + 2 }}
                          aria-label={`${day.date} ${day.label} ${mealSlot.label} 메뉴 편집`}
                          aria-pressed={isSelected}
                          onClick={() => setManualTarget({ dayId: day.id, rowId: mealSlot.id, mealKey: mealSlot.key })}
                        >
                          {/* 칸 머리: 식단가 막대 + 현재/목표 + 칼로리 한 줄(2026-12-18 화면 정리) */}
                          <span className="table-meals-manual__cell-head">
                            <span className={`table-meals-budget table-meals-budget--cell${budgetSummary.isOverBudget && overByNormal ? ' is-over' : ''}${budgetSummary.hasUnpricedMenu ? ' is-unpriced' : ''}`}
                              title={`현재 ${Math.round(budgetSummary.cost).toLocaleString('ko-KR')}원 / 목표 ${budgetSummary.budget == null ? '미설정' : `${Math.round(budgetSummary.budget).toLocaleString('ko-KR')}원`}`}>
                              {budgetSummary.budget != null && budgetSummary.budget > 0
                                ? <i className="table-meals-budget__bar" aria-hidden="true"><b style={{ width: `${Math.min(100, Math.round(budgetSummary.cost / budgetSummary.budget * 100))}%` }} /></i> : null}
                              {Math.round(budgetSummary.cost).toLocaleString('ko-KR')}{budgetSummary.budget == null ? '원 · 목표 미설정' : ` / ${Math.round(budgetSummary.budget).toLocaleString('ko-KR')}원`}
                            </span>
                            <MealCalories menus={mealItems.map(item => item.matchedMenu)} />
                          </span>
                          {mealItems.length > 0 ? (
                            <ul>
                              {mealItems.map((item, index) => (
                                <li key={`${item.text}-${index}`} className={item.special ? 'is-special' : undefined}>
                                  <span
                                    className={getMenuShortageClass(item.matchedMenu)}
                                    {...(item.matchedMenu
                                      ? createAiRecipeGestureHandlers(
                                          buildRecipeRequest(item.text, item.matchedMenu),
                                          setRecipeMenuState,
                                          {
                                            orderMenuId: menuShortageById[item.matchedMenu.menu_id] ? item.matchedMenu.menu_id : undefined,
                                            extraAction: { label: '★ 특식으로 바꾸기', run: () => startSpecialReplace(day.id, mealSlot.id, mealSlot.key, index, item.text) },
                                          },
                                        )
                                      : {})}
                                  >
                                    {item.text}
                                    <small className="table-meals-menu-cost">
                                      {item.matchedMenu && getAutoMenuCost(item.matchedMenu) > 0
                                        ? `${Math.round(getAutoMenuCost(item.matchedMenu)).toLocaleString('ko-KR')}원`
                                        : <MenuCostMissing reason={item.matchedMenu?.menu_cost_reason} />}
                                    </small>
                                  </span>
                                  {/* 특·삭제를 한 줄에(2026-10-28 사용자 요청) */}
                                  <span className="table-meals-manual__line-actions">
                                  <span role="button" tabIndex={0} aria-pressed={Boolean(item.special)} aria-label={item.special ? '특식 해제' : '특식으로 표시'} className={`table-meals-special${item.special ? ' is-on' : ''}`}
                                    title={item.special ? '특식 메뉴입니다 · 누르면 해제' : '특식으로 표시: 이 메뉴 원가만큼은 식단가를 넘어도 이번 주 합계에서 빼고 따로 보여줍니다'}
                                    onClick={(event) => { event.stopPropagation(); toggleSpecialMenu(day.id, mealSlot.id, mealSlot.key, index) }}
                                    onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); toggleSpecialMenu(day.id, mealSlot.id, mealSlot.key, index) } }}>
                                    특
                                  </span>
                                  <span
                                    role="button"
                                    tabIndex={0}
                                    className="table-meals-manual__remove"
                                    onClick={(event) => {
                                      event.stopPropagation()
                                      removeManualMenu(day.id, mealSlot.id, mealSlot.key, index)
                                    }}
                                    onKeyDown={(event) => {
                                      if (event.key === 'Enter' || event.key === ' ') {
                                        event.preventDefault()
                                        event.stopPropagation()
                                        removeManualMenu(day.id, mealSlot.id, mealSlot.key, index)
                                      }
                                    }}
                                  >
                                    삭제
                                  </span>
                                  </span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <span className="table-meals-manual__empty">메뉴 추가</span>
                          )}
                        </button>
                      )
                    })}
                  </Fragment>
                ))}
              </section>

              <aside className="table-meals-manual__palette" aria-label="선택한 식사에 메뉴 추가">
                <h3 className="table-meals-manual__palette-title">메뉴 추가</h3>
                <div className="table-meals-manual__target">
                  <strong>
                    {manualSelectedDay
                      ? `${manualSelectedDay.label} ${manualSelectedDay.date} · ${
                          configuredMealSlotRows.find((slot) => slot.id === manualTarget?.rowId)?.label ?? ''
                        }`
                      : '칸을 선택해주세요'}
                  </strong>
                  <button
                    type="button"
                    className="table-meals-modal__button is-secondary"
                    disabled={!manualTarget}
                    onClick={() => {
                      if (manualTarget) {
                        clearManualMeal(manualTarget.dayId, manualTarget.rowId, manualTarget.mealKey)
                      }
                    }}
                  >
                    칸 비우기
                  </button>
                </div>

                <div className="table-meals-manual__filters">
                  <MenuSearchSuggest value={manualSearchText} onChange={setManualSearchText} menus={suggestMenus}
                    onPick={(menu) => {
                      setManualFoodTypeFilter(String(getMenuFoodTypeCode(menu)))
                      setManualMenuTypeFilter(MANUAL_MENU_TYPE_OPTIONS.some(option => option.value === menu.menu_type) ? menu.menu_type : '')
                      if (favoriteOnly && menu.like !== 'Y') setFavoriteOnly(false)
                      setManualSearchText(menu.menu_name)
                    }} />
                  <select aria-label="음식 분류" value={manualFoodTypeFilter} onChange={(event) => setManualFoodTypeFilter(event.target.value)}>
                    {MANUAL_FOOD_TYPE_OPTIONS.map((option) => (
                      <option key={option.value || 'all-food'} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <select aria-label="메뉴 유형" value={manualMenuTypeFilter} onChange={(event) => setManualMenuTypeFilter(event.target.value)}>
                    {MANUAL_MENU_TYPE_OPTIONS.map((option) => (
                      <option key={option.value || 'all-menu'} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <label className="table-meals-manual__favorite"><input type="checkbox" checked={favoriteOnly} onChange={(event) => setFavoriteOnly(event.target.checked)} /> 나만의 메뉴만</label>
                </div>

                <details className="table-meals-manual__recommendations"><summary>추천 메뉴 보기</summary>
                <MenuRecommendations accountId={selectedAccountId} mealDate={manualSelectedDay?.id.replace(/^manual-/, '') || (selectedAutoWeek?.dates[0] ? formatDateValue(selectedAutoWeek.dates[0]) : undefined)} disabled={!manualTarget} recipeProps={item => createAiRecipeGestureHandlers(buildRecipeRequest(item.menu_name, item), setRecipeMenuState)} onSelect={id => { const menu = editorMenus.find(item => item.menu_id === id) ?? accountMenuItems.find(item => item.menu_id === id); if (menu) addManualMenu(menu) }} />
                </details>
                {specialReplace ? <p className="table-meals-special-replace" role="status">★ 특식으로 바꾸기 · <b>{specialReplace.text}</b> 대신 넣을 메뉴를 아래에서 누르세요
                  <button type="button" onClick={cancelSpecialReplace}>취소</button></p> : null}
                <p className="table-meals-manual__count">본사 메뉴 {filteredManualMenus.length}개{filteredManualMenus.length > MANUAL_MENU_LIMIT ? ` 중 ${MANUAL_MENU_LIMIT}개 표시 · 검색·분류로 좁혀주세요` : ''} · 누르면 선택한 식사에 추가 · 우클릭은 레시피 보기 · ♥는 나만의 메뉴</p>
                <div className="table-meals-manual__menu-list" ref={manualMenuListRef}>
                  {filteredManualMenus.length > 0 ? (
                    filteredManualMenus.slice(0, MANUAL_MENU_LIMIT).map((menu) => (
                      <div key={menu.menu_id} className="table-meals-manual__menu-row" {...createAiRecipeGestureHandlers(buildRecipeRequest(menu.menu_name, menu), setRecipeMenuState)}>
                      <button
                        type="button"
                        className="table-meals-manual__menu"
                        disabled={!manualTarget}
                        onClick={() => addManualMenu(menu)}
                      >
                        <strong>{menu.menu_name}</strong>
                        {/* 음식 종류 · 메뉴 유형 · 원가만. 원가 미산정 사유(식재료별 단가 미등록 목록)는 길어서 개수만, 전체는 마우스를 올리면 */}
                        <span title={getAutoMenuCost(menu) > 0 ? undefined : menu.menu_cost_reason}>
                          {MANUAL_FOOD_TYPE_OPTIONS.find((option) => option.value === String(getMenuFoodTypeCode(menu)))?.label ?? '기타'} ·{' '}
                          {MANUAL_MENU_TYPE_OPTIONS.find((option) => option.value === menu.menu_type)?.label ?? '기타'} ·{' '}
                          {getAutoMenuCost(menu) > 0 ? `1인 원가 ${Math.round(getAutoMenuCost(menu)).toLocaleString('ko-KR')}원` : `원가 미산정${costReasonSummary(menu.menu_cost_reason)}`}
                        </span>
                      </button>
                      <button type="button" className={`table-meals-heart${menu.like === 'Y' ? ' is-on' : ''}`} aria-pressed={menu.like === 'Y'}
                        aria-label={`${menu.menu_name} 나만의 메뉴${menu.like === 'Y' ? ' 해제' : ' 지정'}`} onClick={() => void toggleFavoriteMenu(menu)}>{menu.like === 'Y' ? '♥' : '♡'}</button>
                      </div>
                    ))
                  ) : (
                    <div className="table-meals-empty">{favoriteOnly ? '나만의 메뉴가 없습니다. 메뉴 옆 ♡를 눌러 지정하세요.' : '조건에 맞는 본사 메뉴가 없습니다.'}</div>
                  )}
                </div>
              </aside>
            </div>

            <div className="table-meals-modal__actions table-meals-manual__actions"><label className="table-meals-servings-field"><span>기본 식수</span><input aria-label="기본 식수" type="number" min="1" step="1" value={plannedServings} onChange={event => setPlannedServings(event.target.value)} placeholder="식수 입력" style={{ width: 100 }} /><span>명</span>{servingsButton}</label>
              {/* 자주 안 쓰는 버튼은 [더보기]로(2026-12-18 화면 정리) */}
              <details className="table-meals-manual__more">
                <summary className="table-meals-modal__button is-secondary">더보기</summary>
                <div className="table-meals-manual__more-menu" role="menu">
                  <button type="button" role="menuitem" disabled={isTableSaving} onClick={event => { event.currentTarget.closest('details')?.removeAttribute('open'); void checkCurrentDraftStock() }}>부족재고 확인</button>
                  {isHeadquarters() ? <button type="button" role="menuitem" onClick={event => { event.currentTarget.closest('details')?.removeAttribute('open'); setIsSaveTemplateOpen(true) }}>템플릿으로 저장</button> : null}
                </div>
              </details>
              <button type="button" className="table-meals-modal__button is-secondary" onClick={closeManualEditor}>
                닫기
              </button>
              <button
                type="button"
                className="table-meals-modal__button is-secondary"
                disabled={isTableSaving}
                onClick={() => void saveManualTableMeals()}
              >
                {isTableSaving ? '저장 중' : '식단만 저장'}
              </button>
              <button type="button" className="table-meals-modal__button is-primary table-meals-next" disabled={isTableSaving} onClick={() => void saveCurrentAndOrder()}>
                {isTableSaving ? '저장 중…' : '저장하고 발주하기 →'}
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {isCopyOpen ? <CopyPlanDialog accountOptions={accountOptions} currentAccountId={selectedAccountId} initialMonth={selectedTableMonth}
        weekLabel={selectedAutoWeek?.label ?? '선택한 주차'} onClose={() => setIsCopyOpen(false)}
        onApply={async (plan, items) => { const message = await applyOtherAccountPlan(plan, items); if (!message) setIsCopyOpen(false); return message }} /> : null}
      {templatePicker ? <TemplatePickerDialog state={templatePicker} weekLabel={selectedAutoWeek?.label ?? '선택한 주차'} onPick={template => void applyTemplate(template)} onClose={() => setTemplatePicker(null)} /> : null}
      {isSaveTemplateOpen ? <SaveTemplateDialog mealPlanType={selectedMealPlanType}
        defaultTier={Math.ceil(((accountMealConfiguration?.profiles ?? []).filter(profile => isMainSlot(profile.meal_slot_code, profile.slot_kind)).reduce((sum, profile) => sum + (profile.budget_per_person ?? 0), 0)) / 1000) * 1000}
        onSave={saveDraftAsTemplate} onClose={() => setIsSaveTemplateOpen(false)} /> : null}
      {isMealConfigOpen && selectedAccountId ? (
        <MealConfigDialog accountId={selectedAccountId} accountName={selectedAccountName} onClose={() => setIsMealConfigOpen(false)} onSaved={reloadMealConfiguration} />
      ) : null}

      {mealCancel.target ? <MealCancelDialog accountId={selectedTableMeal?.account_id || selectedAccountId} mealServiceId={mealCancel.target.mealServiceId}
        label={mealCancel.target.label} menus={mealCancel.target.menus} busy={mealCancel.busy} onConfirm={reason => void mealCancel.confirm(reason)} onClose={mealCancel.close} /> : null}
      {isServingsOpen && servingsDays.length > 0 ? <MealServingsModal days={servingsDays} slots={configuredMealSlotRows} base={plannedServings} onBaseChange={setPlannedServings}
        overrides={mealServings} onChange={setMealServings} onClose={() => setIsServingsOpen(false)} /> : null}
      {isWeeklySettingsOpen && selectedAutoWeek ? (
        <div className="table-meals-modal-backdrop table-meals-modal-backdrop--weekly" role="presentation" onClick={() => setIsWeeklySettingsOpen(false)}>
          <section className="table-meals-modal table-meals-modal--weekly" role="dialog" aria-modal="true" aria-labelledby="table-meals-weekly-modal-title" onClick={(event) => event.stopPropagation()}>
            <div className="table-meals-modal__header">
              <div>
                <p className="table-meals-modal__eyebrow">Weekly Schedule</p>
                <h2 id="table-meals-weekly-modal-title">주간 식사 편성</h2>
              </div>
              <span>{selectedAutoWeek.label}</span>
            </div>

            <div className="table-meals-weekly-settings__notice">
              고객사 기본값으로 채워져 있습니다. 특별한 날짜의 식사분류나 식단유형만 변경하세요.
            </div>
            <div className="table-meals-weekly-settings__scroll">
              <SpecialMenuDatalist id="weekly-special-menus" menus={planMenus} />
              <p className="table-meals-weekly-settings__special-hint">★ 특식: 메뉴를 정해 두면 식단을 만들 때(자동·템플릿·직접) 그 끼니 주메뉴 자리에 넣고 특식으로 표시해요. 식단가를 넘은 금액은 주 합계에서 빼고 따로 보여요.</p>
              <table className="table-meals-weekly-settings__table">
                <thead>
                  <tr>
                    <th>날짜</th>
                    {configuredMealSlotRows.map((slot) => <th key={slot.id}>{slot.label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {selectedAutoWeek.dates.map((date) => (
                    <tr key={formatDateValue(date)}>
                      <th>{formatDateLabel(date)} ({AUTO_WEEKDAY_LABELS[(date.getDay() + 6) % 7]})</th>
                      {configuredMealSlotRows.map((slot) => {
                        const key = `${formatDateValue(date)}:${slot.code}`
                        const profile = accountMealConfiguration?.profiles.find((item) => item.meal_slot_code === slot.code)
                        const isSnack = slotKindOf(slot.code, profile?.slot_kind) === 'SNACK'
                        const setting = weeklyMealSettings[key]
                        const foodType = setting?.food_type ?? profile?.default_food_type ?? (isSnack ? 6 : 1)
                        const planType = setting?.meal_plan_type ?? profile?.default_meal_plan_type ?? selectedMealPlanType
                        return (
                          <td key={slot.id} className={setting ? 'is-changed' : ''}>
                            <select aria-label={`${formatDateLabel(date)} ${slot.label} 식사분류`} value={foodType} onChange={(event) => updateWeeklyMealSetting(date, slot, { food_type: Number(event.target.value) })}>
                              {MANUAL_FOOD_TYPE_OPTIONS.filter((option) => option.value).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                            </select>
                            <select aria-label={`${formatDateLabel(date)} ${slot.label} 식단유형`} value={planType} onChange={(event) => updateWeeklyMealSetting(date, slot, { meal_plan_type: Number(event.target.value) })}>
                              {mealPlanTypeOptions.map((option) => <option key={option.value} value={option.value}>{option.text}</option>)}
                            </select>
                            <SpecialMenuInput listId="weekly-special-menus" menus={planMenus} menuId={setting?.special_menu_id} menuName={setting?.special_menu_name} label={`${formatDateLabel(date)} ${slot.label} 특식 메뉴`}
                              onChange={(menu) => updateWeeklyMealSetting(date, slot, { special_menu_id: menu?.menu_id, special_menu_name: menu?.menu_name })} />
                            <small>{profile?.budget_per_person == null ? '단가 서버 계산' : `${Math.round(profile.budget_per_person).toLocaleString('ko-KR')}원${profile.seasoning_cost_per_person ? ` (양념 ${Math.round(profile.seasoning_cost_per_person).toLocaleString('ko-KR')}원 포함)` : ''}`}</small>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="table-meals-modal__actions">
              <button type="button" className="table-meals-modal__button is-secondary" onClick={() => setWeeklyMealSettings({})}>고객사 기본값으로 초기화</button>
              <button type="button" className="table-meals-modal__button is-primary" onClick={() => setIsWeeklySettingsOpen(false)}>편성 적용</button>
            </div>
          </section>
        </div>
      ) : null}

      {registerTarget ? (
        <PdfMenuRegisterModal
          accountId={selectedAccountId}
          accountName={selectedAccountName}
          pdfText={registerTarget.text}
          context={registerTarget.context}
          slotCode={registerTarget.slotCode}
          mealPlanType={selectedMealPlanType}
          accountMenus={accountMenuItems}
          onClose={() => setRegisterTarget(null)}
          onLinked={handleRegisteredMenu}
        />
      ) : null}

      {isBulkOpen && parsedPdfResult ? (
        <PdfUnmatchedBulkModal
          accountId={selectedAccountId}
          accountName={selectedAccountName}
          mealPlanType={selectedMealPlanType}
          unmatched={unmatchedPdfMenus}
          accountMenus={accountMenuItems}
          onClose={() => setIsBulkOpen(false)}
          onLinked={handleBulkLinkedMenus}
          onExclude={excludePdfTexts}
        />
      ) : null}

      {selectedDetailMenu ? (
        <div className="table-meals-modal-backdrop" role="presentation" onClick={() => setSelectedDetailMenu(null)}>
          <section
            className="table-meals-modal table-meals-modal--detail"
            role="dialog"
            aria-modal="true"
            aria-labelledby="table-meals-detail-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="table-meals-modal__header">
              <div>
                <p className="table-meals-modal__eyebrow">Menu Ingredients</p>
                <h2 id="table-meals-detail-modal-title">메뉴 식자재 상세</h2>
              </div>
              <span>{selectedDetailMenu.menu_name}</span>
            </div>

            <div className="table-meals-detail-table-scroll">
              {isDetailLoading ? <LoadingScreen compact message="식자재 상세를 불러오는 중입니다." /> : null}
              {!isDetailLoading && detailError ? <div className="table-meals-empty">{detailError}</div> : null}

              {!isDetailLoading && !detailError && detailItems.length > 0 ? (
                <>
                {detailItems.some((item) => item.recipe_source === 'HQ') ? <p className="table-meals-detail-note">아직 이 거래처 메뉴가 아니라 본사 레시피로 보여줍니다. 식단표를 저장하면 이 레시피가 거래처 메뉴로 복사됩니다.</p> : null}
                <table className="table-meals-table table-meals-detail-table">
                  <thead>
                    <tr>
                      <th>식자재</th>
                      <th>1인 필요량</th>
                      <th>현재고</th>
                      <th>부족</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailItems.map((detail) => {
                      const status = getIngredientStockStatus(detail)
                      const unit = detail.base_unit || ''
                      const average = getAverageUsage(detail)
                      return (
                        <tr key={`${detail.menu_id}-${detail.ingredient_id}`}>
                          <td title={status.label}>
                            <span className="table-meals-detail-table__name">{status.emoji} {detail.product_name || detail.ingredient_name || '-'}</span>
                            {/* 현장은 공급가 원가를 모른다(2026-12-09) — 단가는 본사만 */}
                            {hq ? <small>{detail.cost_unit_cost == null ? '단가 미확인' : `${Number(detail.cost_unit_cost).toLocaleString('ko-KR')}원/${detail.cost_base_unit || unit}`}</small> : null}
                          </td>
                          <td className="is-num">{formatQty(Number(detail.required_qty), unit)}</td>
                          <td className="is-num">
                            {formatQty(Number(detail.current_qty), unit)}
                            {average > 0 ? <small>평균 {formatQty(average, unit)}</small> : null}
                          </td>
                          <td className={`is-num${Number(detail.shortage_qty) > 0 ? ' is-short' : ''}`}>{Number(detail.shortage_qty) > 0 ? formatQty(Number(detail.shortage_qty), unit) : '-'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                </>
              ) : null}

              {!isDetailLoading && !detailError && detailItems.length === 0 ? (
                <div className="table-meals-empty">선택한 메뉴의 식자재 상세 정보가 없습니다.</div>
              ) : null}
            </div>

            <div className="table-meals-modal__actions">
              {/* 발주·레시피 수정·닫기를 한 줄에(2026-10-28 사용자 요청) */}
              {!isDetailLoading && !detailError && detailItems.some((item) => getIngredientStockStatus(item).needsOrder) ? (
                <button
                  type="button"
                  className="table-meals-modal__button is-primary"
                  onClick={() => createShortageOrder(selectedDetailMenu.menu_id)}
                >
                  부족 식자재 발주하기
                </button>
              ) : null}
              {/* 이 거래처에서만 식재료·양을 바꾼다(본사 레시피는 그대로). 저장 전 본사 메뉴면 창을 열 때 이 업장 메뉴로 가져온다 */}
              {selectedAccountId ? (
                <button
                  type="button"
                  className="table-meals-modal__button"
                  onClick={() => setRecipeEditRequest(buildRecipeRequest(selectedDetailMenu.menu_name, selectedDetailMenu))}
                >
                  이 업장 레시피 수정
                </button>
              ) : null}
              <button
                type="button"
                className="table-meals-modal__button is-secondary"
                onClick={() => setSelectedDetailMenu(null)}
              >
                닫기
              </button>
            </div>
          </section>
        </div>
      ) : null}
      {templateChoice ? createPortal(<div className="tmt-backdrop" role="presentation" onClick={() => setTemplateChoice(false)}>
        <section className="tmt" role="dialog" aria-modal="true" aria-labelledby="tmt-title" onClick={event => event.stopPropagation()}>
          <h2 id="tmt-title">표준 양식 받기</h2>
          <p className="tmt__hint">어떤 양식을 받을까요? 채운 뒤 '식단표 불러오기'로 올리면 됩니다.</p>
          <button type="button" className="tmt__option" onClick={() => { downloadBlankTemplate(); setTemplateChoice(false) }}>
            <strong>빈 양식</strong><small>지금까지 쓰던 양식 그대로(거래처·날짜·식사를 직접 적음)</small>
          </button>
          <button type="button" className="tmt__option is-recommended" disabled={Boolean(configuredTemplateBlocker)} onClick={() => void downloadConfigured()}>
            <strong>설정 양식</strong>
            <small>{configuredTemplateBlocker || `${selectedAccountName || selectedAccountId} · ${selectedAutoWeek?.label} ${selectedAutoWeek ? weekRangeLabel(selectedAutoWeek) : ''} · ${configuredMealSlotRows.map(slot => slot.label).join('·')}`}</small>
          </button>
          {templateError ? <p className="tmt__error" role="alert">{templateError}</p> : null}
          <button type="button" className="tmt__close" onClick={() => setTemplateChoice(false)}>닫기</button>
        </section>
      </div>, document.body) : null}
      <RecipeActionMenu
        state={recipeMenuState}
        onClose={() => setRecipeMenuState(null)}
        onViewAi={(request) => {
          setRecipeViewMode('ai')
          setRecipeViewRequest(request)
        }}
        onViewBasic={(request) => {
          setRecipeViewMode('basic')
          setRecipeViewRequest(request)
        }}
        onRegister={setRecipeRegisterRequest}
        onOrder={goToFoodOrder}
        onEditAccountRecipe={setRecipeEditRequest}
        isFavorite={isFavoriteMenu}
        onToggleFavorite={menuId => void toggleFavoriteMenu({ menu_id: menuId })}
      />
      {recipeEditRequest?.menu_id && recipeEditRequest.account_id ? (
        <AccountRecipeEditModal
          accountId={recipeEditRequest.account_id}
          accountName={recipeEditRequest.account_name}
          menuId={recipeEditRequest.menu_id}
          menuName={recipeEditRequest.menu_name}
          onClose={() => setRecipeEditRequest(null)}
          onSaved={(message) => {
            setAlert({ type: 'success', title: '레시피 저장', message })
            reloadAfterRecipeChange()
          }}
          onChanged={reloadAfterRecipeChange}
        />
      ) : null}
      <RecipeViewModal
        request={recipeViewRequest}
        mode={recipeViewMode}
        onClose={() => setRecipeViewRequest(null)}
        onRegister={(request) => {
          setRecipeViewRequest(null)
          setRecipeRegisterRequest(request)
        }}
      />
      <RecipeRegisterModal request={recipeRegisterRequest} onClose={() => setRecipeRegisterRequest(null)} />
      {alert ? createPortal(<div style={{ position: 'relative', zIndex: 5000 }}><AppAlert alert={alert} onClose={closeAlert} /></div>, document.body) : null}
    </div>
  )
}

export default TableMealsManager

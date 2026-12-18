import { API_ORIGIN, buildApiUrl } from '../config/api'
import { slotKindOf, type MealSlotKind } from './mealSlots'

export type MealCategory = '한식' | '중식' | '일식' | '양식' | '분식' | '간식' | '기타'

export type AccountOption = {
  value: string
  text: string
  /** 거래처 유형 이름(요양원·도소매·프랜차이즈·산업체·학교·본사) — /Account/AccountList가 글자로 준다 */
  type?: string
}

export type AccountMealSlot = {
  meal_slot_code: number
  meal_slot_name: string
  /** 본식/간식(본사 끼니 종류 관리). 예전 서버면 조·중·석식만 본식 */
  slot_kind: MealSlotKind
  display_order: number
  selected_yn: 'Y' | 'N'
}

export type AccountMealSlotSavePayload = {
  account_id: string
  user_id: string
  meal_slots: Array<{ meal_slot_code: number; display_order: number }>
}

export type AccountMealSlotProfile = {
  meal_slot_code: number
  meal_slot_name?: string
  slot_kind: MealSlotKind
  default_food_type: number
  default_meal_plan_type: number
  template_id?: number | null
  template_name?: string
  budget_per_person?: number | null
  budget_source?: string
  /** 끼니당 양념 단가(본식만: 요양원 150원, 산업체·학교 300원, 서버 계산) */
  seasoning_cost_per_person?: number
  /** 메뉴에 쓸 수 있는 금액 = 끼니 단가 − 양념 */
  menu_budget_per_person?: number | null
}

/** 메뉴 원가와 비교할 끼니 예산(양념 몫을 뺀 금액). 서버 값이 없으면 끼니 단가 그대로 */
export function menuBudgetOf(profile: AccountMealSlotProfile | null | undefined): number | null | undefined {
  if (!profile) return undefined
  return profile.menu_budget_per_person ?? profile.budget_per_person
}

export type AccountMealConfiguration = {
  account_id: string
  account_type: number
  account_type_name: string
  price_source: 'ELDERLY' | 'DIET_PRICE' | 'SNACK' | 'OVERRIDE' | 'UNSUPPORTED'
  price_source_amount?: number | null
  main_meal_count: number
  profiles: AccountMealSlotProfile[]
}

export type AccountMealConfigurationSavePayload = {
  account_id: string
  user_id: string
  meal_slots: Array<{
    meal_slot_code: number
    display_order: number
    default_food_type: number
    default_meal_plan_type: number
    template_id?: number | null
  }>
}

export type MenuManagerItem = {
  /** 검색용: 레시피 식재료의 원문·표준 이름을 띄어쓰기로 이은 글자(같은 단어는 한 번만) */
  recipe_ingredient_names?: string
  /** 화면 표시용: 레시피 식재료 이름 목록(식재료당 하나, 중복 없음) */
  recipe_ingredient_list?: string[]
  menu_id: string
  menu_name: string
  food_type?: number
  food_type_reason?: string
  meal_category: string
  menu_type: string
  menu_gubun: string
  account_id: string
  account_name: string
  created_at?: string
  menu_img?: string | File
  image_url?: string
  image_file_id?: string
  like?: string
  meal_plan_type: number
  calories_per_serving?: number
  /** 레시피 없는 메뉴 표시(발주·재고와 무관, 식재료 없이 식단 저장 가능) */
  no_recipe_yn?: 'Y' | 'N'
  menu_cost_per_person?: number
  menu_cost_reason?: string
  menu_cost_complete?: boolean
}

export type MenuIngredientItem = {
  recipe_id?: string
  menu_id: string
  ingredient_seq?: number
  ingredient_id: string
  location_id?: string
  ingredient_name: string
  ingredient_name_raw?: string
  ingredient_name_std?: string
  category_name?: string
  required_qty: number
  qty_num?: number
  qty_unit?: string
  qty_raw?: string
  review_flag?: string
  current_qty: number
  shortage_qty: number
  order_needed_qty: number
  base_unit: string
  order_unit: string
  convert_value: number
  storage_type?: string
  menu_usage_count?: number
  needs_review?: number
  note?: string
  safe_stock_qty?: number
  average_usage_qty?: number
  total_capacity_qty?: number
  last_used_at?: string
  like?: string
  supplier_product_id?: number
  supplier_id?: number
  supplier_name?: string
  supplier_item_code?: string
  cost_unit_cost?: number
  cost_base_unit?: string
  cost_source?: string
  cost_source_date?: string
  cost_reason?: string
  /** 'HQ' = 거래처에 아직 없는 본사 메뉴라 본사 레시피로 보여준 줄(저장하면 거래처로 복사) */
  recipe_source?: string
  cost_per_person?: number
  purchase_price?: number
  origin_name?: string
  incoming_qty?: number
  stock_status?: string
  product_name?: string
  package_qty?: number
  package_unit?: string
  base_qty?: number
}

export type IngredientOption = {
  ingredient_id: string
  ingredient_name: string
  ingredient_name_std?: string
  category_name: string
  base_unit: string
  order_unit?: string
  convert_value?: number
  storage_type?: string
  menu_usage_count: number
  needs_review?: number
  note?: string
  safe_stock_qty?: number
  like?: string
}

export type TableMealsItem = {
  table_id: string
  account_id: string
  account_name: string
  table_name: string
  table_year?: number
  table_month?: number
  table_week?: number
  source?: 'auto' | 'pdf' | 'manual' | 'template'
  file_name: string
  created_at?: string
  meal_plan_type: number
}

export type TableMealsDetailItem = {
  calories_per_serving?: number
  table_id: string
  account_id: string
  account_name: string
  table_name: string
  meal_date: string
  weekday: string
  meal_slot: string
  sort_order: number
  menu_id: string
  menu_name: string
  food_type: number
  menu_type: number
  menu_gubun: number
  /** 식사구분 코드(조식 0·중식 2·석식 5 …) */
  meal_slot_code?: number
  /** 특식 메뉴 여부(메뉴 단위, 2026-10-27). 끼니 특식 메모는 special_note */
  special_yn?: 'Y' | 'N'
  special_note?: string
  /** 그 끼니 예정 식수 */
  planned_servings?: number
  /** 끼니(날짜·식사) ID — 옮기기·취소(2026-12-18) */
  meal_service_id?: number
  /** 끼니 상태 DRAFT/COMPLETED(사용 확정) */
  service_status?: string
}

export type MealPlanAnalysisItem = {
  menu_id: string
  menu_name: string
  ingredient_id: string
  required_qty: number
  current_qty: number
  shortage_qty: number
  ingredient_name?: string
  average_usage_qty?: number
  total_capacity_qty?: number
  last_used_at?: string
  menu_usage_count?: number
}

export type MealPlanShortageItem = {
  menu_id: string
  menu_name: string
  ingredient_id: string
  ingredient_name: string
  required_qty: number
  total_required_qty: number
  current_qty: number
  shortage_qty: number
  base_unit: string
}

export type TableMealsQueryPeriod = {
  table_year: number
  table_month: number
  table_week: number
  start_date: string
  end_date: string
}

export type TableMealsSavePayload = {
  /** 기본 식수(끼니에 따로 적지 않은 곳에 쓴다) */
  planned_servings?: number
  /** 저장된 식단표를 고쳐 다시 저장할 때 그 식단표 ID(없으면 거래처·연·월·주차·출처·유형으로 만든다) */
  table_id?: string
  account_id: string
  account_name: string
  table_name: string
  table_year: number
  table_month: number
  table_week: number
  source: 'auto' | 'pdf' | 'manual' | 'template'
  meal_plan_type: number
  meals: Array<{
    /** 특식(Y): 식단가 초과분을 주 합계에서 빼고 따로 보여준다 */
    special_yn?: 'Y' | 'N'
    /** 특식 메모(무슨 특식인지, 예: 삼계탕) */
    special_note?: string
    /** 이 끼니 예정 식수(2026-12-18: 끼니마다 다름). 없으면 기본 식수 */
    planned_servings?: number
    meal_date: string
    weekday: string
    meal_slot: string
    meal_slot_code?: number
    food_type?: number
    meal_plan_type?: number
    template_id?: number | null
    meal_budget_per_person?: number | null
    menu_count: number
    menus: Array<{
      sort_order: number
      menu_id: string
      menu_name: string
      food_type: number
      menu_type: number
      menu_gubun: number
      /** 특식 메뉴(끼니 special_yn은 이 값 중 하나라도 Y) */
      special_yn?: 'Y' | 'N'
    }>
  }>
  table_meals: Array<{
    meal_date: string
    weekday: string
    meal_slot: string
    sort_order: number
    menu_id: string
    menu_name: string
    food_type: number
    menu_type: number
    menu_gubun: number
  }>
}

export type MenuSavePayload = {
  menus: Array<{
    sort_order: number
    menu_id: string
    menu_name: string
    food_type: number
    menu_type: string
    menu_gubun: string
    created_at: string
    menu_img?: string | File
    image_file_id?: string
    meal_plan_type: number
    calories_per_serving?: number
    /** 레시피 없는 메뉴(발주·재고와 무관, 2026-12-02 메뉴 관리에서도 지정) */
    no_recipe_yn?: 'Y' | 'N'
  }>
  menu_details: Array<{
    recipe_id?: string
    menu_id: string
    ingredient_seq: number
    ingredient_id: string
    ingredient_name: string
    category_name: string
    qty_num: number
    qty_unit: string
    qty_raw: string
    review_flag: string
    current_qty: number
    shortage_qty: number
    order_needed_qty: number
    base_unit: string
    order_unit: string
    convert_value: number
    menu_usage_count: number
  }>
}

export type AccountMenuSavePayload = {
  account_id: string
  account_name: string
  meal_category: string
  menu_ids: string[]
  added_menus: Array<{
    sort_order: number
    menu_id: string
    menu_name: string
    meal_category: string
    food_type: number
    menu_type: string
    menu_gubun: string
    del_yn?: string
    meal_plan_type: number
    calories_per_serving?: number
  }>
  removed_menu_ids: string[]
  removed_menus?: Array<{
    sort_order: number
    menu_id: string
    menu_name: string
    meal_category: string
    food_type: number
    menu_type: string
    menu_gubun: string
    del_yn: string
    meal_plan_type: number
    calories_per_serving?: number
  }>
  menu_details: Array<{
    recipe_id: string
    menu_id: string
    ingredient_id: string
    location_id?: string
    ingredient_seq: number
    ingredient_name_raw: string
    qty_raw: string
    qty_num: number
    qty_unit: string
    recipe_yield_servings: number
    qty_base: number
    base_unit: string
    qty_per_person: number
    review_flag: string
    ingredient_name_std: string
    category_name: string
    storage_type: string
  }>
  ingredient_detail: Array<{
    ingredient_id: string
    ingredient_name_raw: string
    ingredient_name_std: string
    category_name: string
    base_unit: string
    order_unit: string
    convert_value: number
    storage_type: string
    menu_usage_count: number
    needs_review: number
    note: string
    safe_stock_qty: number
    created_at: string
  }>
}

type RawRecord = Record<string, unknown>

function withLocalUserId<T extends Record<string, unknown>>(payload: T) {
  return {
    ...payload,
    user_id: getLocalUserId(),
  }
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(reader.error ?? new Error('이미지 파일을 읽지 못했습니다.'))
    reader.readAsDataURL(file)
  })
}

function getLocalUserId() {
  return typeof window !== 'undefined' ? localStorage.getItem('user_id') ?? '' : ''
}

function getLocalAccountId() {
  return typeof window !== 'undefined' ? localStorage.getItem('account_id') ?? '' : ''
}

function withAccountMenuSaveMetadata(payload: AccountMenuSavePayload) {
  const userId = getLocalUserId()

  return {
    ...payload,
    user_id: userId,
    added_menus: payload.added_menus.map((menu) => ({
      ...menu,
      user_id: userId,
      account_id: payload.account_id,
    })),
    removed_menus: (payload.removed_menus ?? []).map((menu) => ({
      ...menu,
      user_id: userId,
      account_id: payload.account_id,
    })),
    menu_details: payload.menu_details.map((detail) => ({
      ...detail,
      user_id: userId,
      account_id: payload.account_id,
    })),
    ingredient_detail: payload.ingredient_detail.map((detail) => ({
      ...detail,
      user_id: userId,
      account_id: payload.account_id,
    })),
  }
}

const mealCategoryByFoodType: Record<number, MealCategory> = {
  1: '한식',
  2: '중식',
  3: '일식',
  4: '양식',
  5: '분식',
  6: '간식',
  7: '기타',
}

const menuTypeValueByText: Record<string, string> = {
  주메뉴: '0',
  부메뉴: '1',
  '후식/간식': '2',
  음료: '3',
  기타: '4',
}

const menuGubunValueByText: Record<string, string> = {
  '밥류/덮밥': '0',
  '탕/찌개/국': '1',
  '무침/생채/겉절이': '2',
  '튀김/까스/강정': '3',
  '구이/스테이크': '4',
  '찜/수육': '5',
  '전/계란/부침': '6',
  면류: '7',
  조림: '8',
  볶음: '9',
  나물: '10',
  샐러드: '11',
  '분식/간식': '12',
  '후식/간식': '13',
  '절임/피클': '14',
  '소스/드레싱': '15',
  음료: '16',
  '기타 부찬': '17',
  기타: '18',
}

function asText(value: unknown, fallback = '') {
  if (typeof value === 'string') {
    return value.trim()
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value)
  }

  return fallback
}

function asNumber(value: unknown, fallback = 0) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }

  if (typeof value === 'string') {
    const parsed = Number(value.replace(/[^0-9.-]/g, ''))
    return Number.isFinite(parsed) ? parsed : fallback
  }

  return fallback
}

function asOptionValue(value: unknown, textMap: Record<string, string>, validValues: string[]) {
  const text = asText(value)
  if (validValues.includes(text)) {
    return text
  }

  return textMap[text] ?? ''
}

export function toBackendAssetUrl(value: unknown) {
  const path = asText(value)
  if (path === '' || path === '/image/menu/' || path === 'image/menu/') {
    return ''
  }

  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(path)) {
    return path
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  return `${API_ORIGIN}${normalizedPath}`
}

function readArray(payload: unknown) {
  if (Array.isArray(payload)) {
    return payload
  }

  if (payload && typeof payload === 'object' && Array.isArray((payload as { data?: unknown }).data)) {
    return (payload as { data: unknown[] }).data
  }

  if (payload && typeof payload === 'object' && Array.isArray((payload as { value?: unknown }).value)) {
    return (payload as { value: unknown[] }).value
  }

  if (payload && typeof payload === 'object' && Array.isArray((payload as { Value?: unknown }).Value)) {
    return (payload as { Value: unknown[] }).Value
  }

  return []
}

async function parseResponseBody(response: Response) {
  const text = await response.text()
  if (text.trim() === '') {
    return null
  }

  try {
    return JSON.parse(text) as unknown
  } catch {
    return text
  }
}

function toMealCategory(record: RawRecord): string {
  const foodType = asNumber(record.food_type ?? record.foodType, Number.NaN)
  if (Number.isFinite(foodType) && mealCategoryByFoodType[foodType]) {
    return mealCategoryByFoodType[foodType]
  }

  const text = asText(
    record.food_type_name ??
      record.foodTypeName ??
      record.category ??
      record.menuCategory ??
      record.categoryName ??
      record.cuisineType ??
      record.cuisine ??
      record.meal_category ??
      record.mealCategory,
  )

  if (text === '한식' || text === '중식' || text === '일식' || text === '양식' || text === '분식' || text === '간식' || text === '기타') {
    return text
  }

  return '기타'
}

function normalizeAccountOption(record: RawRecord): AccountOption {
  return {
    value: asText(record.account_id ?? record.accountId),
    text: asText(record.account_name ?? record.accountName),
    type: asText(record.account_type ?? record.accountType) || undefined,
  }
}

/** JSON 배열 글자('["a","b"]') 또는 배열 → 글자 목록 */
function readNameArray(value: unknown): string[] {
  let items: unknown = value
  if (typeof value === 'string') {
    const text = value.trim()
    if (!text) return []
    try { items = text.startsWith('[') ? JSON.parse(text) : [text] } catch { items = [text] }
  }
  return Array.isArray(items) ? items.map((item) => asText(item).trim()).filter(Boolean) : []
}

/**
 * 메뉴 목록의 레시피 식재료. 서버의 recipe_ingredient_names는 검색 키라 식재료마다 '원문 표준 원문' 이름을 이어 붙여
 * ["고추장 고추장 고추장", …]처럼 온다 → 검색용은 단어 중복을 빼고, 표시용은 recipe_ingredient_list(식재료당 이름 하나)를 쓴다.
 * recipe_ingredient_list가 없는 서버(배포 전)면 각 항목에서 반복된 단어를 빼서 표시한다.
 */
function recipeIngredientNames(namesValue: unknown, listValue: unknown) {
  const entries = readNameArray(namesValue)
  const dedupeWords = (text: string) => Array.from(new Set(text.split(/\s+/).filter(Boolean))).join(' ')
  const list = readNameArray(listValue)
  const display = list.length > 0 ? list : entries.map(dedupeWords)
  return {
    recipe_ingredient_names: dedupeWords(entries.join(' ')),
    recipe_ingredient_list: Array.from(new Set(display)),
  }
}

function normalizeMenu(record: RawRecord, index: number): MenuManagerItem {
  const menuImg = asText(record.menu_img ?? record.menuImg ?? record.image_url ?? record.imageUrl)
  const menuCostComplete = record.menu_cost_complete ?? record.menuCostComplete

  return {
    menu_id: asText(record.menu_id ?? record.menuId, `row-${index + 1}`),
    menu_name: asText(record.menu_name ?? record.menuName, `메뉴 ${index + 1}`),
    food_type: asNumber(record.food_type ?? record.foodType, Number.NaN),
    ...recipeIngredientNames(record.recipe_ingredient_names, record.recipe_ingredient_list),
    food_type_reason: asText(record.food_type_reason ?? record.foodTypeReason),
    meal_category: toMealCategory(record),
    menu_type: asOptionValue(record.menu_type ?? record.menuType, menuTypeValueByText, ['0', '1', '2', '3', '4']),
    menu_gubun: asOptionValue(
      record.menu_gubun ?? record.menuGubun,
      menuGubunValueByText,
      ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18'],
    ),
    account_id: asText(record.account_id ?? record.accountId),
    account_name: asText(record.account_name ?? record.accountName),
    created_at: asText(record.created_at ?? record.createdAt),
    menu_img: menuImg,
    image_url: toBackendAssetUrl(menuImg),
    image_file_id: asText(record.image_file_id ?? record.imageFileId),
    like: asText(record.like ?? record.LIKE ?? record.is_like ?? record.isLike, 'N'),
    meal_plan_type: asNumber(record.meal_plan_type ?? record.mealPlanType, 0),
    calories_per_serving: asNumber(record.calories_per_serving ?? record.caloriesPerServing),
    no_recipe_yn: asText(record.no_recipe_yn) === 'Y' ? 'Y' : 'N',
    menu_cost_reason: asText(record.menu_cost_reason),
    menu_cost_per_person: asNumber(record.menu_cost_per_person ?? record.menuCostPerPerson),
    menu_cost_complete:
      menuCostComplete == null ? undefined : ['1', 'true', 'Y'].includes(String(menuCostComplete)),
  }
}

function normalizeIngredient(record: RawRecord): MenuIngredientItem {
  const qtyNum = asNumber(record.qty_num ?? record.qtyNum ?? record.required_qty ?? record.requiredQty) / Math.max(asNumber(record.recipe_yield_servings, 1), 1)
  const ingredientNameRaw = asText(
    record.ingredient_name_raw ?? record.ingredientNameRaw ?? record.ingredient_name ?? record.ingredientName,
  )

  return {
    recipe_id: asText(record.recipe_id ?? record.recipeId),
    menu_id: asText(record.menu_id ?? record.menuId),
    ingredient_seq: asNumber(record.ingredient_seq ?? record.ingredientSeq),
    ingredient_id: asText(record.ingredient_id ?? record.ingredientId),
    location_id: asText(record.location_id ?? record.locationId),
    ingredient_name: asText(record.ingredient_name ?? record.ingredientName, ingredientNameRaw),
    ingredient_name_raw: ingredientNameRaw,
    ingredient_name_std: asText(record.ingredient_name_std ?? record.ingredientNameStd ?? record.ingredient_name ?? record.ingredientName),
    category_name: asText(record.category_name ?? record.categoryName),
    required_qty: qtyNum,
    qty_num: qtyNum,
    qty_unit: asText(record.qty_unit ?? record.qtyUnit ?? record.base_unit ?? record.baseUnit ?? record.order_unit ?? record.orderUnit),
    qty_raw: asText(record.qty_raw ?? record.qtyRaw),
    review_flag: asText(record.review_flag ?? record.reviewFlag),
    current_qty: asNumber(record.current_qty ?? record.currentQty),
    shortage_qty: asNumber(record.shortage_qty ?? record.shortageQty),
    order_needed_qty: asNumber(record.order_needed_qty ?? record.orderNeededQty),
    base_unit: asText(record.base_unit ?? record.baseUnit),
    order_unit: asText(record.order_unit ?? record.orderUnit),
    convert_value: asNumber(record.convert_value ?? record.convertValue),
    storage_type: asText(record.storage_type ?? record.storageType),
    menu_usage_count: asNumber(record.menu_usage_count ?? record.menuUsageCount),
    needs_review: asNumber(record.needs_review ?? record.needsReview),
    note: asText(record.note),
    safe_stock_qty: asNumber(record.safe_stock_qty ?? record.safeStockQty),
    average_usage_qty: asNumber(record.average_usage_qty ?? record.averageUsageQty ?? record.avg_usage_qty ?? record.avgUsageQty),
    total_capacity_qty: asNumber(record.total_capacity_qty ?? record.totalCapacityQty ?? record.total_qty ?? record.totalQty ?? record.capacity_qty ?? record.capacityQty),
    last_used_at: asText(record.last_used_at ?? record.lastUsedAt ?? record.last_usage_date ?? record.lastUsageDate),
    like: asText(record.like ?? record.LIKE ?? record.is_like ?? record.isLike, 'N'),
    supplier_product_id: asNumber(record.supplier_product_id ?? record.supplierProductId),
    supplier_id: asNumber(record.supplier_id ?? record.supplierId),
    supplier_name: asText(record.supplier_name ?? record.supplierName),
    supplier_item_code: asText(record.supplier_item_code ?? record.supplierItemCode),
    cost_unit_cost: record.cost_unit_cost == null ? undefined : asNumber(record.cost_unit_cost),
    cost_base_unit: asText(record.cost_base_unit),
    cost_source: asText(record.cost_source),
    cost_source_date: asText(record.cost_source_date),
    cost_reason: asText(record.cost_reason),
    recipe_source: asText(record.recipe_source),
    cost_per_person: record.cost_per_person == null ? undefined : asNumber(record.cost_per_person),
    purchase_price: record.purchase_price == null ? undefined : asNumber(record.purchase_price),
    origin_name: asText(record.origin_name),
    incoming_qty: asNumber(record.incoming_qty),
    stock_status: asText(record.stock_status),
    product_name: asText(record.product_name ?? record.productName),
    package_qty: asNumber(record.package_qty ?? record.packageQty),
    package_unit: asText(record.package_unit ?? record.packageUnit),
    base_qty: asNumber(record.base_qty ?? record.baseQty),
  }
}

function normalizeIngredientOption(record: RawRecord): IngredientOption {
  return {
    ingredient_id: asText(record.ingredient_id ?? record.ingredientId),
    ingredient_name: asText(
      record.ingredient_name_raw ?? record.ingredientNameRaw ?? record.ingredient_name ?? record.ingredientName,
    ),
    ingredient_name_std: asText(record.ingredient_name_std ?? record.ingredientNameStd ?? record.ingredient_name ?? record.ingredientName),
    category_name: asText(record.category_name ?? record.categoryName),
    base_unit: asText(record.base_unit ?? record.baseUnit),
    order_unit: asText(record.order_unit ?? record.orderUnit),
    convert_value: asNumber(record.convert_value ?? record.convertValue, 1),
    storage_type: asText(record.storage_type ?? record.storageType),
    menu_usage_count: asNumber(record.menu_usage_count ?? record.menuUsageCount),
    needs_review: asNumber(record.needs_review ?? record.needsReview),
    note: asText(record.note),
    safe_stock_qty: asNumber(record.safe_stock_qty ?? record.safeStockQty),
    like: asText(record.like ?? record.LIKE ?? record.is_like ?? record.isLike, 'N'),
  }
}

function normalizeTableMealsItem(record: RawRecord, index: number): TableMealsItem {
  return {
    table_id: asText(record.table_id ?? record.tableId, `table-${index + 1}`),
    account_id: asText(record.account_id ?? record.accountId),
    account_name: asText(record.account_name ?? record.accountName),
    table_name: asText(record.table_name ?? record.tableName ?? record.title, `식단표 ${index + 1}`),
    table_year: asNumber(record.table_year ?? record.tableYear, Number.NaN),
    table_month: asNumber(record.table_month ?? record.tableMonth, Number.NaN),
    table_week: asNumber(record.table_week ?? record.tableWeek, Number.NaN),
    source: asText(record.source) as TableMealsItem['source'],
    file_name: asText(record.file_name ?? record.fileName ?? record.org_file_name ?? record.orgFileName),
    created_at: asText(record.created_at ?? record.createdAt),
    meal_plan_type: asNumber(record.meal_plan_type ?? record.mealPlanType, 0),
  }
}

function normalizeTableMealsDetailItem(record: RawRecord, index: number): TableMealsDetailItem {
  return {
    calories_per_serving: asNumber(record.calories_per_serving ?? record.caloriesPerServing),
    table_id: asText(record.table_id ?? record.tableId),
    account_id: asText(record.account_id ?? record.accountId),
    account_name: asText(record.account_name ?? record.accountName),
    table_name: asText(record.table_name ?? record.tableName ?? record.title),
    meal_date: asText(record.meal_date ?? record.mealDate ?? record.date),
    weekday: asText(record.weekday ?? record.week_day ?? record.weekDay ?? record.day),
    meal_slot: asText(record.meal_slot ?? record.mealSlot ?? record.meal_type ?? record.mealType),
    sort_order: asNumber(record.sort_order ?? record.sortOrder, index + 1),
    menu_id: asText(record.menu_id ?? record.menuId),
    menu_name: asText(record.menu_name ?? record.menuName, `메뉴 ${index + 1}`),
    food_type: asNumber(record.food_type ?? record.foodType),
    menu_type: asNumber(record.menu_type ?? record.menuType),
    menu_gubun: asNumber(record.menu_gubun ?? record.menuGubun),
    meal_slot_code: record.meal_slot_code == null ? undefined : asNumber(record.meal_slot_code),
    special_yn: record.special_yn === 'Y' ? 'Y' : 'N',
    special_note: record.special_note == null ? undefined : asText(record.special_note),
    planned_servings: record.planned_servings == null ? undefined : asNumber(record.planned_servings),
    meal_service_id: record.meal_service_id == null ? undefined : asNumber(record.meal_service_id),
    service_status: record.service_status == null ? undefined : asText(record.service_status),
  }
}

function normalizeMealPlanAnalysisItem(record: RawRecord): MealPlanAnalysisItem {
  return {
    menu_id: asText(record.menu_id ?? record.menuId),
    menu_name: asText(record.menu_name ?? record.menuName),
    ingredient_id: asText(record.ingredient_id ?? record.ingredientId),
    required_qty: asNumber(record.required_base_qty ?? record.requiredBaseQty ?? record.required_qty ?? record.requiredQty),
    current_qty: asNumber(record.current_base_qty ?? record.currentBaseQty ?? record.current_qty ?? record.currentQty),
    shortage_qty: asNumber(record.shortage_base_qty ?? record.shortageBaseQty ?? record.shortage_qty ?? record.shortageQty),
    ingredient_name: asText(record.ingredient_name ?? record.ingredientName ?? record.product_name ?? record.productName),
    average_usage_qty: asNumber(record.average_usage_qty ?? record.averageUsageQty ?? record.avg_usage_qty ?? record.avgUsageQty),
    total_capacity_qty: asNumber(record.total_capacity_qty ?? record.totalCapacityQty ?? record.total_qty ?? record.totalQty ?? record.capacity_qty ?? record.capacityQty),
    last_used_at: asText(record.last_used_at ?? record.lastUsedAt ?? record.last_usage_date ?? record.lastUsageDate),
    menu_usage_count: asNumber(record.menu_usage_count ?? record.menuUsageCount),
  }
}

function readMealPlanAnalysisItems(payload: unknown) {
  const directItems = readArray(payload)
  if (directItems.length > 0) {
    return directItems
  }

  if (!payload || typeof payload !== 'object') {
    return []
  }

  const record = payload as RawRecord
  const data = record.data && typeof record.data === 'object' ? (record.data as RawRecord) : undefined
  const candidates = [record.ingredients, record.items, record.analysis, data?.ingredients, data?.items, data?.analysis]
  return candidates.find(Array.isArray) ?? []
}

export async function getAccountOptions(): Promise<AccountOption[]> {
  const response = await fetch(buildApiUrl('/Account/AccountList'), {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error('거래처 목록을 불러오지 못했습니다.')
  }

  const payload = (await response.json()) as unknown
  return readArray(payload)
    .map((item) => normalizeAccountOption(item as RawRecord))
    .filter((item) => item.value !== '' || item.text !== '')
}

// 선택한 고객사의 전체 식사구분과 설정 여부를 조회한다.
export async function getAccountMealSlots(accountId: string): Promise<AccountMealSlot[]> {
  const searchParams = new URLSearchParams({ account_id: accountId })
  const response = await fetch(`${buildApiUrl('/Account/MealSlotList')}?${searchParams.toString()}`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  })

  if (!response.ok) throw new Error('고객사 식사구분 설정을 불러오지 못했습니다.')

  const payload = (await response.json()) as unknown
  return readArray(payload).map((item) => {
    const record = item as RawRecord
    return {
      meal_slot_code: asNumber(record.meal_slot_code ?? record.mealSlotCode),
      meal_slot_name: asText(record.meal_slot_name ?? record.mealSlotName),
      slot_kind: slotKindOf(asNumber(record.meal_slot_code ?? record.mealSlotCode), asText(record.slot_kind)),
      display_order: asNumber(record.display_order ?? record.displayOrder),
      selected_yn: asText(record.selected_yn ?? record.selectedYn, 'N') === 'Y' ? 'Y' : 'N',
    }
  })
}

// 고객사에서 제공하는 식사구분 선택값을 저장한다.
export async function saveAccountMealSlots(accountId: string, mealSlotCodes: number[]) {
  const payload: AccountMealSlotSavePayload = {
    account_id: accountId,
    user_id: getLocalUserId(),
    meal_slots: mealSlotCodes.map((mealSlotCode, index) => ({
      meal_slot_code: mealSlotCode,
      display_order: index + 1,
    })),
  }
  const response = await fetch(buildApiUrl('/Account/MealSlotSave'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

  if (!response.ok) throw new Error('고객사 식사구분 설정을 저장하지 못했습니다.')
}

// 고객사 유형별 원가 규칙이 반영된 식사구분별 기본 구성을 조회한다.
export async function getAccountMealConfiguration(accountId: string): Promise<AccountMealConfiguration> {
  const searchParams = new URLSearchParams({ account_id: accountId })
  const response = await fetch(`${buildApiUrl('/Account/MealConfiguration')}?${searchParams.toString()}`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  })
  const payload = await parseResponseBody(response) as RawRecord | null
  if (!response.ok || !payload) throw new Error('고객사 식사 구성과 단가를 불러오지 못했습니다.')
  const profileItems = readArray(payload.profiles ?? payload.meal_slots ?? payload.mealSlots)
  const sourceAmount = payload.price_source_amount ?? payload.priceSourceAmount
  return {
    account_id: asText(payload.account_id ?? payload.accountId, accountId),
    account_type: asNumber(payload.account_type ?? payload.accountType),
    account_type_name: asText(payload.account_type_name ?? payload.accountTypeName),
    price_source: asText(payload.price_source ?? payload.priceSource, 'UNSUPPORTED') as AccountMealConfiguration['price_source'],
    price_source_amount: sourceAmount == null || sourceAmount === '' ? null : asNumber(sourceAmount),
    main_meal_count: asNumber(payload.main_meal_count ?? payload.mainMealCount),
    profiles: profileItems.map((item) => {
      const record = item as RawRecord
      const budget = record.budget_per_person ?? record.budgetPerPerson
      const menuBudget = record.menu_budget_per_person ?? record.menuBudgetPerPerson
      return {
        meal_slot_code: asNumber(record.meal_slot_code ?? record.mealSlotCode),
        meal_slot_name: asText(record.meal_slot_name ?? record.mealSlotName),
        slot_kind: slotKindOf(asNumber(record.meal_slot_code ?? record.mealSlotCode), asText(record.slot_kind)),
        default_food_type: asNumber(record.default_food_type ?? record.defaultFoodType, 1),
        default_meal_plan_type: asNumber(record.default_meal_plan_type ?? record.defaultMealPlanType),
        template_id: asNumber(record.template_id ?? record.templateId) || null,
        template_name: asText(record.template_name ?? record.templateName),
        budget_per_person: budget == null || budget === '' ? null : asNumber(budget),
        budget_source: asText(record.budget_source ?? record.budgetSource),
        seasoning_cost_per_person: asNumber(record.seasoning_cost_per_person ?? record.seasoningCostPerPerson),
        menu_budget_per_person: menuBudget == null || menuBudget === '' ? null : asNumber(menuBudget),
      }
    }),
  }
}

// 식사구분 선택과 기본 식사분류·식단유형을 한 번에 저장한다.
export async function saveAccountMealConfiguration(payload: Omit<AccountMealConfigurationSavePayload, 'user_id'>) {
  const response = await fetch(buildApiUrl('/Account/MealConfigurationSave'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, user_id: getLocalUserId() }),
  })
  if (!response.ok) {
    const result = await parseResponseBody(response) as { message?: string } | null
    throw new Error(result?.message ?? '고객사 식사 구성을 저장하지 못했습니다.')
  }
}

export async function getMenuManagerList(): Promise<MenuManagerItem[]> {
  const query = new URLSearchParams({ account_id: getLocalAccountId() })
  const response = await fetch(buildApiUrl(`/Menu/MenuList?${query}`), {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error('메뉴 목록을 불러오지 못했습니다.')
  }

  const payload = await parseResponseBody(response)
  return readArray(payload)
    .map((item, index) => normalizeMenu(item as RawRecord, index))
    .filter((item) => item.menu_id !== '' || item.menu_name !== '')
}

export async function getLikeMenuManagerList(): Promise<MenuManagerItem[]> {
  const searchParams = new URLSearchParams({
    account_id: getLocalAccountId(),
    user_id: getLocalUserId(),
  })

  const response = await fetch(`${buildApiUrl('/Menu/LikeMenuList')}?${searchParams.toString()}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error('나만의 메뉴 목록을 불러오지 못했습니다.')
  }

  const payload = await parseResponseBody(response)
  return readArray(payload)
    .map((item, index) => normalizeMenu(item as RawRecord, index))
    .filter((item) => item.menu_id !== '' || item.menu_name !== '')
}

export async function getAccountMenuManagerList(accountId: string, costDate?: string): Promise<MenuManagerItem[]> {
  const searchParams = new URLSearchParams({
    account_id: accountId,
  })

  if (costDate) searchParams.set('cost_date', costDate)

  const response = await fetch(`${buildApiUrl('/Menu/AccountMenuList')}?${searchParams.toString()}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error('Failed to load account menu list.')
  }

  const payload = (await response.json()) as unknown
  return readArray(payload)
    .map((item, index) => normalizeMenu(item as RawRecord, index))
    .filter((item) => item.menu_id !== '' || item.menu_name !== '')
}

export async function getMenuDetailList(menuId: string): Promise<MenuIngredientItem[]> {
  const searchParams = new URLSearchParams({
    menu_id: menuId,
    servingQty: '1',
  })

  const response = await fetch(`${buildApiUrl('/Menu/DetailList')}?${searchParams.toString()}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error('식자재 목록을 불러오지 못했습니다.')
  }

  const payload = (await response.json()) as unknown
  return readArray(payload)
    .map((item) => normalizeIngredient(item as RawRecord))
    .filter((item) => item.ingredient_id !== '' || item.ingredient_name !== '')
}

export async function getAccountMenuDetailList(menuId: string, accountId = getLocalAccountId()): Promise<MenuIngredientItem[]> {
  const searchParams = new URLSearchParams({
    menu_id: menuId,
    account_id: accountId,
    servingQty: '1',
  })

  const response = await fetch(`${buildApiUrl('/Menu/AccountDetailList')}?${searchParams.toString()}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error('식자재 목록을 불러오지 못했습니다.')
  }

  const payload = (await response.json()) as unknown
  return readArray(payload)
    .map((item) => normalizeIngredient(item as RawRecord))
    .filter((item) => item.ingredient_id !== '' || item.ingredient_name !== '')
}

export async function getIngredientOptions(): Promise<IngredientOption[]> {
  const response = await fetch(buildApiUrl('/Menu/IngredientsList'), {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error('식자재 목록을 불러오지 못했습니다.')
  }

  const payload = await parseResponseBody(response)
  return readArray(payload)
    .map((item) => normalizeIngredientOption(item as RawRecord))
    .filter((item) => item.ingredient_id !== '' || item.ingredient_name !== '')
}

export async function getTableMealsList(accountId: string, tableYear?: number, tableMonth?: number): Promise<TableMealsItem[]> {
  const searchParams = new URLSearchParams({
    account_id: accountId,
  })

  if (tableYear && tableMonth) {
    searchParams.set('table_year', String(tableYear))
    searchParams.set('table_month', String(tableMonth))
  }

  const response = await fetch(`${buildApiUrl('/v2/meal-plans')}?${searchParams.toString()}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error('식단표 목록을 불러오지 못했습니다.')
  }

  const payload = (await response.json()) as unknown
  return readArray(payload)
    .map((item, index) => normalizeTableMealsItem(item as RawRecord, index))
    .filter((item) => item.table_id !== '' || item.table_name !== '')
}

function appendTableMealsPeriod(searchParams: URLSearchParams, period?: TableMealsQueryPeriod) {
  if (!period) return

  searchParams.set('table_year', String(period.table_year))
  searchParams.set('table_month', String(period.table_month))
  searchParams.set('table_week', String(period.table_week))
  searchParams.set('start_date', period.start_date)
  searchParams.set('end_date', period.end_date)
}

export async function getTableMealsDetailList(
  accountId: string,
  tableId: string,
  period?: TableMealsQueryPeriod,
): Promise<TableMealsDetailItem[]> {
  const searchParams = new URLSearchParams({
    account_id: accountId,
    table_id: tableId,
  })
  appendTableMealsPeriod(searchParams, period)

  const response = await fetch(`${buildApiUrl('/v2/meal-plans/details')}?${searchParams.toString()}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error('식단표 상세를 불러오지 못했습니다.')
  }

  const payload = await parseResponseBody(response)
  return readArray(payload)
    .map((item, index) => normalizeTableMealsDetailItem(item as RawRecord, index))
    .filter((item) => item.menu_id !== '' || item.menu_name !== '')
}

export async function getMealPlanAnalysis(
  accountId: string,
  tableId: string,
  period?: TableMealsQueryPeriod,
): Promise<MealPlanAnalysisItem[]> {
  const searchParams = new URLSearchParams({
    account_id: accountId,
    table_id: tableId,
  })
  appendTableMealsPeriod(searchParams, period)

  const response = await fetch(`${buildApiUrl('/v2/procurement/analysis')}?${searchParams.toString()}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error('식단표 원가·재고 분석을 불러오지 못했습니다.')
  }

  const payload = await parseResponseBody(response)
  return readMealPlanAnalysisItems(payload)
    .map((item) => normalizeMealPlanAnalysisItem(item as RawRecord))
    .filter((item) => item.ingredient_id !== '' || item.ingredient_name !== '')
}

export type ProcurementCartFromMealPlanResult = {
  code: number
  message: string
  procurement_cart_id: number
  item_count: number
}

export async function createProcurementCartFromMealPlan(
  accountId: string,
  tableId: string,
): Promise<ProcurementCartFromMealPlanResult> {
  const response = await fetch(buildApiUrl('/v2/procurement/carts/from-meal-plan'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      account_id: accountId,
      table_id: tableId,
      status: 'DRAFT',
      note: `식단표 자동 발주: ${tableId}`,
      user_id: getLocalUserId(),
    }),
  })
  const payload = await parseResponseBody(response) as Partial<ProcurementCartFromMealPlanResult> & { message?: string }
  if (!response.ok) {
    throw new Error(payload?.message ?? '부족 식자재를 발주 카트에 담지 못했습니다.')
  }
  return {
    code: Number(payload.code ?? 200),
    message: String(payload.message ?? 'success'),
    procurement_cart_id: Number(payload.procurement_cart_id ?? 0),
    item_count: Number(payload.item_count ?? 0),
  }
}

export async function getMealPlanShortages(accountId: string, tableId: string): Promise<MealPlanShortageItem[]> {
  const searchParams = new URLSearchParams({ account_id: accountId, table_id: tableId })
  const response = await fetch(`${buildApiUrl('/v2/procurement/shortages')}?${searchParams.toString()}`, {
    headers: { 'Content-Type': 'application/json' },
  })
  const payload = await parseResponseBody(response)
  if (!response.ok) {
    throw new Error((payload as { message?: string } | null)?.message ?? '식단 부족 재고를 확인하지 못했습니다.')
  }
  return readArray(payload).map((item) => {
    const record = item as RawRecord
    return {
      menu_id: asText(record.menu_id ?? record.menuId),
      menu_name: asText(record.menu_name ?? record.menuName),
      ingredient_id: asText(record.ingredient_id ?? record.ingredientId),
      ingredient_name: asText(record.ingredient_name ?? record.ingredientName),
      required_qty: asNumber(record.required_qty ?? record.requiredQty),
      total_required_qty: asNumber(record.total_required_qty ?? record.totalRequiredQty),
      current_qty: asNumber(record.current_qty ?? record.currentQty),
      shortage_qty: asNumber(record.shortage_qty ?? record.shortageQty),
      base_unit: asText(record.base_unit ?? record.baseUnit),
    }
  })
}

export const tableMealsId = (payload: TableMealsSavePayload) => payload.table_id ||
  `${payload.account_id}_${payload.table_year}_${payload.table_month}_${payload.table_week}_${payload.source}_${payload.meal_plan_type}`

/** 저장하려는 식단표(주)에 이미 사용 확정된 식사 수. 조회 실패 시 0(저장 자체가 서버 검증을 거친다). */
export async function countConfirmedMeals(payload: TableMealsSavePayload) {
  try {
    const response = await fetch(buildApiUrl(`/v2/meal-plans/usage-week?${new URLSearchParams({ account_id: payload.account_id, table_id: tableMealsId(payload) })}`))
    if (!response.ok) return 0
    const data = await response.json() as { meals?: { status: string }[] }
    return (data.meals ?? []).filter(meal => meal.status === 'COMPLETED').length
  } catch { return 0 }
}

export async function saveTableMeals(payload: TableMealsSavePayload) {
  const userId = getLocalUserId()
  const tableId = tableMealsId(payload)
  const post = async (path: string, body: Record<string, unknown>) => {
    const response = await fetch(buildApiUrl(path), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, user_id: userId }),
    })
    const result = await parseResponseBody(response)
    if (!response.ok) throw new Error((result as { message?: string } | null)?.message ?? '식단표 저장에 실패했습니다.')
    return result as { id?: string | number }
  }

  await post('/v2/meal-plans/save', { ...payload, table_id: tableId, status: 'DRAFT' })
  return { code: 200, message: 'success', table_id: tableId }
}

export async function saveMenuManager(payload: MenuSavePayload) {
  const payloadForJson: MenuSavePayload = {
    ...payload,
    menus: await Promise.all(
      payload.menus.map(async (menu) => ({
        ...menu,
        menu_img: menu.menu_img instanceof File ? await readFileAsDataUrl(menu.menu_img) : menu.menu_img,
      })),
    ),
  }

  const response = await fetch(buildApiUrl('/Menu/MenuSave'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(withLocalUserId(payloadForJson)),
  })

  if (!response.ok) {
    throw new Error('메뉴 저장에 실패했습니다.')
  }

  return parseResponseBody(response)
}

/**
 * 메뉴 관리에서 목록에 없는 식재료를 본사 식자재로 새로 만든다(완제품 버튼·'새 식재료로 쓰기', 2026-12-02).
 * 본사 식자재 마스터 화면과 같은 API·같은 ID 방식(ING+시각)을 쓴다. 단가·카테고리는 식자재 마스터에서 채운다.
 */
export async function createHqIngredient(name: string, baseUnit: string): Promise<IngredientOption> {
  const ingredientId = `ING${Date.now()}${Math.floor(Math.random() * 10)}`
  const response = await fetch(buildApiUrl('/v2/ingredients'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ingredient_id: ingredientId, ingredient_name: name, category_name: '', storage_type: 'ROOM',
      base_unit: baseUnit, order_unit: baseUnit, convert_value: 1, note: '메뉴 관리에서 추가', user_id: getLocalUserId(),
    }),
  })
  const result = await response.json().catch(() => ({})) as { message?: string }
  if (!response.ok) throw new Error(result.message ?? `'${name}' 식재료를 만들지 못했습니다.`)
  return { ingredient_id: ingredientId, ingredient_name: name, ingredient_name_std: name, category_name: '', base_unit: baseUnit, menu_usage_count: 0 }
}

export async function saveLikeMenu(menuId: string, like: 'Y' | 'N') {
  const response = await fetch(buildApiUrl('/Menu/LikeMenuSave'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(withLocalUserId({ menu_id: menuId, like, account_id: getLocalAccountId() })),
  })

  if (!response.ok) {
    throw new Error('나만의 메뉴 저장에 실패했습니다.')
  }

  return parseResponseBody(response)
}

export async function saveAccountMenuManager(payload: AccountMenuSavePayload) {
  const response = await fetch(buildApiUrl('/Menu/AccountMenuSave'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(withAccountMenuSaveMetadata(payload)),
  })

  if (!response.ok) {
    throw new Error('거래처 메뉴 저장에 실패했습니다.')
  }

  return parseResponseBody(response)
}

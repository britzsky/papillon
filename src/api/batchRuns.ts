import { buildApiUrl } from '../config/api'

/** 배치(예약 작업) 실행 한 번. success_count·failure_count는 배치마다 세는 단위가 다르다(BATCH_JOBS의 unit) */
export type BatchRun = {
  run_id: number
  job_code: string
  status: 'RUNNING' | 'SUCCESS' | 'PARTIAL' | 'FAILED'
  started_at: string
  finished_at: string | null
  success_count: number | null
  failure_count: number | null
  summary: string | null
  error_message: string | null
}

export type BatchRunReport = { from: string; to: string; rows: BatchRun[]; latest: BatchRun[] }

/** 배치 실행 기록(본사 전용). 기간 기본값은 최근 7일 */
export async function getBatchRuns(params: { from?: string; to?: string; job_code?: string }): Promise<BatchRunReport> {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value) as Array<[string, string]>)
  const response = await fetch(buildApiUrl(`/v2/batch-runs?${query}`))
  const payload = await response.json().catch(() => null) as (BatchRunReport & { message?: string }) | null
  if (!response.ok || !payload || !Array.isArray(payload.rows)) throw new Error(payload?.message || '배치 실행 기록을 불러오지 못했습니다.')
  return { ...payload, latest: Array.isArray(payload.latest) ? payload.latest : [] }
}

/** 배치 코드 → 이름·도는 시간·건수 단위(서버 스케줄러와 같은 순서). 할 일이 없던 잦은 배치(frequent)는 기록이 남지 않는다 */
export const BATCH_JOBS: Array<{ code: string; label: string; schedule: string; unit: string; frequent?: boolean }> = [
  { code: 'MEAL_AUTO_CONFIRM', label: '식사 자동 사용 확정', schedule: '매일 01:00 (운영만)', unit: '식사' },
  { code: 'CATALOG_PREPARE', label: '납품일 상품 준비', schedule: '매일 03:10', unit: '납품일' },
  { code: 'WELSTORY_CYCLE', label: '웰스토리 순기 판가', schedule: '매일 03:20', unit: '사업장' },
  { code: 'PURCHASE_HISTORY', label: '고객사 구매 이력 가져오기', schedule: '매일 22:00 ~ 06:00', unit: '사업장' },
  { code: 'OURHOME_SITES', label: '아워홈 사업장 목록', schedule: '매주 월 03:00', unit: '사업장' },
  { code: 'ORDER_RECONCILE', label: '접수 불명확 주문 자동 대사', schedule: '06~22시 20분마다', unit: '주문', frequent: true },
  { code: 'OURHOME_SHIPMENTS', label: '아워홈 출고 상태 확인', schedule: '07~20시 매시 40분', unit: '조회', frequent: true },
  { code: 'WELSTORY_RECEIPTS', label: '웰스토리 입고 대사', schedule: '꺼져 있음', unit: '사업장', frequent: true },
  { code: 'KAKAO_DEADLINE', label: '마감 임박 알림톡', schedule: '꺼져 있음', unit: '건', frequent: true },
]

export const batchJob = (code: string) => BATCH_JOBS.find(job => job.code === code)

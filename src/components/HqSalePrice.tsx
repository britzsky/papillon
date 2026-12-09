import { isHeadquarters } from '../features/workspace/workspaceAccount'
import './HqSalePrice.css'

type Props = {
  /** 공급가(본사가 보는 금액) */
  supply: number
  /** 이익율 포함 단가·금액(서버 with_margin_X). 없거나 공급가와 같으면(이익율 0%) 안 보인다. */
  sale?: number | null
  /** 단가에 곱할 수량(줄 금액) */
  qty?: number
}

/**
 * 본사 참고용 현장가: 고른 거래처의 현장 계정에 보이는 이익율 포함 금액.
 * 현장 계정은 서버가 공급가 자리에 이미 현장가를 넣어 보내므로 여기서는 본사일 때만 그린다.
 */
export default function HqSalePrice({ supply, sale, qty = 1 }: Props) {
  if (!isHeadquarters() || sale == null) return null
  const value = Number(sale)
  if (!Number.isFinite(value) || value === Number(supply)) return null
  return <small className="hq-sale-price" title="본사 참고용 — 이 거래처 현장 계정에 보이는 이익율 포함 금액">현장가 {Math.round(value * qty).toLocaleString('ko-KR')}원</small>
}

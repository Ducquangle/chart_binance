/** Tiền pháp định và stablecoin mà tên không chứa "USD". */
const FIAT_LIKE = new Set(['U', 'DAI', 'EUR', 'EURI', 'AEUR']);

/**
 * Binance đặt tên cổ phiếu token hóa là mã cổ phiếu + "B" (NVDAB, TSLAB) và API không có trường
 * nào ghi loại tài sản. Vì vậy mọi mã đuôi "B" đều bị loại, trừ các coin thật dưới đây.
 */
const COINS_ENDING_IN_B = new Set(['BNB', 'ARB', 'SHIB', 'TRB', 'CKB', 'DGB', 'BB', 'YB']);

/** Phân biệt coin với stablecoin, tiền pháp định và cổ phiếu token hóa, chỉ dựa vào tên. */
export function isCoin(base: string): boolean {
  if (base.includes('USD') || FIAT_LIKE.has(base)) return false;
  return !base.endsWith('B') || COINS_ENDING_IN_B.has(base);
}

import { useEffect, useRef, useState } from 'react';
import { useTopCoins } from '../hooks/useTopCoins';
import { formatPercent, formatPrice, formatVolume } from '../utils/format';

interface TopCoinPickerProps {
  symbol: string;
  onSelect: (symbol: string) => void;
}

export function TopCoinPicker({ symbol, onSelect }: TopCoinPickerProps) {
  const [open, setOpen] = useState(false);
  const { coins, failed } = useTopCoins(open);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function select(next: string) {
    onSelect(next);
    setOpen(false);
    buttonRef.current?.focus();
  }

  return (
    // Màn hình hẹp: bảng bám theo cả thanh công cụ để không tràn ra ngoài.
    <div ref={rootRef} className="lg:relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls="top-coins"
        onClick={() => setOpen(!open)}
        className={`cursor-pointer rounded border px-3 py-1.5 text-sm font-medium transition-colors ${
          open ? 'border-accent text-accent' : 'border-line text-ink hover:border-muted'
        }`}
      >
        Top coin <span aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>

      {open && (
        <div
          id="top-coins"
          role="region"
          aria-label="Danh sách top coin"
          className="absolute inset-x-4 top-full z-20 mt-1 flex max-h-[65dvh] max-w-md flex-col rounded border border-line bg-panel shadow-xl shadow-black/50 lg:right-auto lg:left-0 lg:w-96"
        >
          <p className="border-b border-line px-3 py-2 text-xs text-muted">
            Giao dịch nhiều nhất trên Binance Spot trong 24 giờ, không gồm stablecoin và cổ phiếu token hóa
          </p>
          {failed && (
            <p role="alert" className="border-b border-line px-3 py-2 text-xs text-accent">
              {coins.length > 0 ? 'Chưa cập nhật được, đang hiện số liệu cũ.' : 'Chưa tải được danh sách.'} Đang tự thử lại…
            </p>
          )}
          {coins.length === 0 && !failed && (
            <p className="animate-pulse px-3 py-4 text-sm text-muted">Đang tải danh sách…</p>
          )}
          <ol className="overflow-y-auto overscroll-contain">
            {coins.map((coin, index) => (
              <li key={coin.symbol}>
                <button
                  type="button"
                  aria-current={coin.symbol === symbol}
                  onClick={() => select(coin.symbol)}
                  className={`grid w-full cursor-pointer grid-cols-[1.5rem_1fr_auto_4.5rem] items-center gap-x-2 px-3 py-2 text-left text-sm hover:bg-line ${
                    coin.symbol === symbol ? 'bg-line' : ''
                  }`}
                >
                  <span className="text-xs text-muted tabular-nums">{index + 1}</span>
                  <span className="min-w-0">
                    <span className={`block truncate font-semibold ${coin.symbol === symbol ? 'text-accent' : ''}`}>
                      {coin.base}
                    </span>
                    <span className="block text-xs text-muted">KL {formatVolume(coin.volume)} USDT</span>
                  </span>
                  <span className="text-right tabular-nums">{formatPrice(coin.price, coin.pricePrecision)}</span>
                  <span className={`text-right tabular-nums ${coin.change >= 0 ? 'text-up' : 'text-down'}`}>
                    {formatPercent(coin.change)}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

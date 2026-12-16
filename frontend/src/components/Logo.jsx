// Biểu tượng HRLMS: lịch có dấu tích (nghỉ phép được duyệt) và chấm tròn (con người)
export default function Logo({ size = 34 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="HRLMS">
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2f7be0" />
          <stop offset="1" stopColor="#0f4a8f" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="12" fill="url(#lg)" />
      <rect x="10" y="13" width="28" height="25" rx="5" fill="#fff" />
      <rect x="10" y="13" width="28" height="8" rx="4" fill="#cfe3ff" />
      <rect x="16" y="9" width="3.4" height="9" rx="1.7" fill="#fff" />
      <rect x="28.6" y="9" width="3.4" height="9" rx="1.7" fill="#fff" />
      <path d="M17 29.5l5 5 9-10" fill="none" stroke="#1ea672" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

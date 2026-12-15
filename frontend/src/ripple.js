// Hiệu ứng gợn sóng khi bấm vào mục menu và thẻ có thể bấm
export function attachRipple() {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return () => {};
  const onClick = (e) => {
    const el = e.target.closest?.(".ant-menu-item, .ant-card-hoverable, .ant-dropdown-menu-item");
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 1.6;
    const dot = document.createElement("span");
    dot.className = "ripple-dot";
    dot.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - rect.left - size / 2}px;top:${e.clientY - rect.top - size / 2}px`;
    el.classList.add("ripple-host");
    el.appendChild(dot);
    setTimeout(() => dot.remove(), 650);
  };
  document.addEventListener("click", onClick);
  return () => document.removeEventListener("click", onClick);
}

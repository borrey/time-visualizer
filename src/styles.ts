const STYLE_ELEMENT_ID = 'time-visualizer-styles';

export const TIME_VISUALIZER_CSS = `
.tv-root {
  position: relative;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Helvetica, Arial, sans-serif;
  user-select: none;
  -webkit-user-select: none;
  color: #0f172a;
}

.tv-svg {
  display: block;
  overflow: visible;
  touch-action: manipulation;
}

.tv-wedge {
  transition: filter 120ms ease, opacity 120ms ease, stroke-width 120ms ease;
}

.tv-interactive .tv-wedge {
  cursor: pointer;
}

.tv-interactive .tv-wedge:hover {
  filter: brightness(0.94);
}

.tv-wedge:focus {
  outline: none;
}

.tv-wedge:focus-visible {
  stroke: #4f46e5;
  stroke-width: 2.2;
}

.tv-wedge-selected {
  stroke: #4f46e5 !important;
  stroke-width: 2.2 !important;
  filter: brightness(0.95);
}

.tv-label-text {
  pointer-events: none;
  font-weight: 600;
}

.tv-tick-label {
  pointer-events: none;
  font-variant-numeric: tabular-nums;
}

.tv-center-group {
  pointer-events: none;
}

.tv-tooltip {
  position: absolute;
  z-index: 40;
  pointer-events: none;
  background: rgba(15, 23, 42, 0.94);
  color: #f8fafc;
  padding: 8px 11px;
  border-radius: 10px;
  font-size: 12px;
  line-height: 1.4;
  min-width: 150px;
  max-width: 240px;
  box-shadow: 0 10px 25px rgba(15, 23, 42, 0.25);
  backdrop-filter: blur(6px);
  opacity: 0;
  transform: translate(-50%, -100%) translateY(-10px);
  transition: opacity 110ms ease;
}

.tv-tooltip.tv-visible {
  opacity: 1;
}

.tv-tooltip-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-weight: 600;
  color: #e2e8f0;
  margin-bottom: 2px;
}

.tv-tooltip-title {
  font-size: 13px;
  font-weight: 600;
  color: #ffffff;
}

.tv-tooltip-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 5px;
}

.tv-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10.5px;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  color: #f8fafc;
  text-transform: capitalize;
}

.tv-badge-done {
  background: rgba(16, 185, 129, 0.24);
  color: #6ee7b7;
}

.tv-tooltip-notes {
  margin-top: 6px;
  padding-top: 5px;
  border-top: 1px solid rgba(255, 255, 255, 0.12);
  color: #cbd5e1;
  font-size: 11.5px;
  white-space: pre-wrap;
  word-break: break-word;
}

.tv-tooltip-note-line {
  margin-top: 2px;
}

.tv-tooltip-note-key {
  color: #94a3b8;
  font-weight: 600;
  text-transform: capitalize;
  margin-right: 4px;
}

.tv-toggle-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}

.tv-block-select-btn {
  margin-top: 5px;
  border: 1px solid #c7d2fe;
  background: #eef2ff;
  color: #4338ca;
  border-radius: 6px;
  padding: 3px 8px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.tv-block-select-btn:hover {
  background: #e0e7ff;
}

.tv-popover {
  position: absolute;
  z-index: 60;
  width: 288px;
  background: #ffffff;
  color: #0f172a;
  border: 1px solid #e2e8f0;
  border-radius: 14px;
  box-shadow: 0 18px 40px rgba(15, 23, 42, 0.18), 0 2px 8px rgba(15, 23, 42, 0.08);
  padding: 14px;
  font-size: 13px;
  text-align: left;
  user-select: text;
  -webkit-user-select: text;
}

.tv-popover-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}

.tv-popover-title {
  font-size: 13.5px;
  font-weight: 700;
  color: #0f172a;
  margin: 0;
}

.tv-popover-subtitle {
  font-size: 11.5px;
  color: #64748b;
  margin-top: 1px;
}

.tv-popover-close {
  border: none;
  background: transparent;
  color: #64748b;
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  padding: 2px 6px;
  border-radius: 6px;
}

.tv-popover-close:hover {
  background: #f1f5f9;
  color: #0f172a;
}

.tv-field {
  margin-bottom: 10px;
}

.tv-field label {
  display: block;
  font-size: 11.5px;
  font-weight: 600;
  color: #475569;
  margin-bottom: 4px;
}

.tv-input,
.tv-textarea {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  padding: 7px 9px;
  font-size: 12.5px;
  font-family: inherit;
  color: #0f172a;
  background: #ffffff;
  transition: border-color 120ms ease, box-shadow 120ms ease;
}

.tv-input:focus,
.tv-textarea:focus {
  outline: none;
  border-color: #6366f1;
  box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.14);
}

.tv-textarea {
  resize: vertical;
  min-height: 58px;
}

.tv-pill-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.tv-pill {
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  color: #334155;
  border-radius: 999px;
  padding: 4px 10px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: all 120ms ease;
  text-transform: capitalize;
}

.tv-pill:hover {
  border-color: #94a3b8;
}

.tv-pill.tv-active {
  background: #4f46e5;
  border-color: #4f46e5;
  color: #ffffff;
}

.tv-swatch-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.tv-swatch {
  width: 20px;
  height: 20px;
  border-radius: 999px;
  border: 2px solid transparent;
  cursor: pointer;
  padding: 0;
  transition: transform 100ms ease, box-shadow 100ms ease;
}

.tv-swatch:hover {
  transform: scale(1.12);
}

.tv-swatch.tv-active {
  box-shadow: 0 0 0 2px #ffffff, 0 0 0 4px #0f172a;
}

.tv-checkbox-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  cursor: pointer;
  font-size: 12.5px;
  font-weight: 600;
  color: #0f172a;
}

.tv-checkbox-row input {
  width: 15px;
  height: 15px;
  accent-color: #10b981;
  cursor: pointer;
}

.tv-popover-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid #f1f5f9;
}

.tv-btn {
  border: 1px solid transparent;
  border-radius: 8px;
  padding: 6px 12px;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease;
}

.tv-btn-primary {
  background: #4f46e5;
  color: #ffffff;
}

.tv-btn-primary:hover {
  background: #4338ca;
}

.tv-btn-ghost {
  background: transparent;
  color: #64748b;
}

.tv-btn-ghost:hover {
  background: #f1f5f9;
  color: #0f172a;
}

.tv-btn-danger {
  background: #fef2f2;
  color: #dc2626;
}

.tv-btn-danger:hover {
  background: #fee2e2;
}

.tv-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 9999;
  background: rgba(15, 23, 42, 0.52);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Helvetica, Arial, sans-serif;
  animation: tv-fade-in 150ms ease-out;
}

.tv-modal-card {
  position: relative;
  background: #ffffff;
  color: #0f172a;
  border: 1px solid #e2e8f0;
  border-radius: 22px;
  box-shadow: 0 28px 65px rgba(15, 23, 42, 0.32), 0 4px 16px rgba(15, 23, 42, 0.12);
  padding: 20px 26px 24px;
  min-width: 360px;
  max-width: min(560px, 95vw);
  max-height: 94vh;
  overflow: visible;
  display: flex;
  flex-direction: column;
  align-items: center;
  animation: tv-pop-in 180ms cubic-bezier(0.16, 1, 0.3, 1);
}

.tv-modal-topbar {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 6px;
}

.tv-modal-nav {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
}

.tv-modal-back {
  border: 1px solid #e2e8f0;
  background: #f8fafc;
  color: #334155;
  border-radius: 8px;
  padding: 4px 9px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease;
}

.tv-modal-back:hover {
  background: #eef2ff;
  border-color: #c7d2fe;
  color: #4338ca;
}

.tv-breadcrumbs {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  font-size: 12.5px;
}

.tv-crumb-btn {
  border: none;
  background: transparent;
  color: #64748b;
  font-weight: 600;
  font-size: 12.5px;
  padding: 3px 6px;
  border-radius: 6px;
  cursor: pointer;
}

.tv-crumb-btn:hover {
  background: #f1f5f9;
  color: #0f172a;
}

.tv-crumb-current {
  color: #0f172a;
  font-weight: 700;
  padding: 3px 6px;
}

.tv-crumb-sep {
  color: #cbd5e1;
  font-weight: 600;
}

.tv-modal-hint {
  width: 100%;
  font-size: 12px;
  color: #64748b;
  margin: 0 0 10px;
  text-align: center;
}

.tv-modal-body {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 380px;
}

@keyframes tv-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes tv-pop-in {
  from {
    opacity: 0;
    transform: scale(0.94) translateY(8px);
  }
  to {
    opacity: 1;
    transform: scale(1) translateY(0);
  }
}
`;

export function injectStyles(targetRoot?: Document | ShadowRoot): void {
  if (typeof document === 'undefined') return;
  const root = targetRoot ?? document;

  if (root instanceof Document) {
    if (root.getElementById(STYLE_ELEMENT_ID)) return;
    const style = root.createElement('style');
    style.id = STYLE_ELEMENT_ID;
    style.textContent = TIME_VISUALIZER_CSS;
    root.head.appendChild(style);
    return;
  }

  if (root.querySelector(`style[data-tv-styles]`)) return;
  const style = document.createElement('style');
  style.setAttribute('data-tv-styles', 'true');
  style.textContent = TIME_VISUALIZER_CSS;
  root.appendChild(style);
}

// 自製圖示組（第十組設計）：24×24 線條圖示，1.8 粗、圓頭圓角，顏色跟著文字（currentColor）。
// 載入後在 <body> 開頭放一份隱藏的 SVG sprite；頁面用 ICON('名稱') 或 <svg class="ic"><use href="#i-名稱"/></svg> 引用。
// 新增圖示：在 PATHS 加一筆，名稱用英文小寫加連字號。
(function () {
  const PATHS = {
    // 品牌
    cap: '<path d="M2.5 9.2 12 4.6l9.5 4.6L12 13.8Z"/><path d="M6.5 11.3v4.1c0 1.7 2.5 3.4 5.5 3.4s5.5-1.7 5.5-3.4v-4.1"/><path d="M21.5 9.2v5.3"/>',
    // 頂部功能
    'chat-plus': '<path d="M20 11.5a7.5 7.5 0 0 1-11 6.6L4 19.5l1.4-4.6A7.5 7.5 0 1 1 20 11.5Z"/><path d="M12.5 8.5v6M9.5 11.5h6"/>',
    checklist: '<rect x="4" y="3.5" width="16" height="17" rx="3.2"/><path d="m7.6 8.8 1.7 1.7 2.9-3.1M14.2 9.1h2.6M7.6 14.8l1.7 1.7 2.9-3.1M14.2 15.1h2.6"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M7.8 14.2h.01M12 14.2h.01M16.2 14.2h.01M7.8 17.2h.01M12 17.2h.01"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    phone: '<path d="M6.6 3.8h2.6l1.5 4-2 1.3a11 11 0 0 0 6.2 6.2l1.3-2 4 1.5v2.6a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 6a2 2 0 0 1 2-2.2Z"/>',
    qr: '<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.6"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1.6"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1.6"/><path d="M14 14h2.6v2.6H14ZM17.9 17.9h2.6v2.6h-2.6ZM14 19.6h1.2M19.3 14h1.2"/>',
    person: '<circle cx="12" cy="8.3" r="3.7"/><path d="M4.8 20.2a7.2 7.2 0 0 1 14.4 0"/>',
    moon: '<path d="M19.5 14.3A7.8 7.8 0 0 1 9.7 4.5a7.8 7.8 0 1 0 9.8 9.8Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.1M12 19.1v2.1M2.8 12h2.1M19.1 12h2.1M5.5 5.5 7 7M17 17l1.5 1.5M5.5 18.5 7 17M17 7l1.5-1.5"/>',
    logout: '<path d="M14 4.5h3.5A1.5 1.5 0 0 1 19 6v12a1.5 1.5 0 0 1-1.5 1.5H14"/><path d="m10 8-4 4 4 4M6 12h9"/>',
    // 分類
    pen: '<path d="M5 19.5h4l10.2-10.2a2.8 2.8 0 0 0-4-4L5 15.5Z"/><path d="m13.6 7 3.4 3.4"/>',
    coin: '<ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7"/><path d="M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5"/>',
    map: '<path d="M9 4.5 3.5 6.5v13L9 17.5l6 2 5.5-2v-13L15 6.5Z"/><path d="M9 4.5v13M15 6.5v13"/>',
    home: '<path d="M4 10.6 12 4l8 6.6"/><path d="M6 9v10.5h12V9"/><path d="M10 19.5v-5h4v5"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.6"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5M12 14.4v2.2"/>',
    doc: '<path d="M6.5 3.5h7L18 8v11a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5Z"/><path d="M13.5 3.5V8H18M8.5 12.5h7M8.5 16h5"/>',
    folder: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.2h7a2 2 0 0 1 2 2v8.3a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z"/><path d="M3.5 10.6h17"/>',
    book: '<path d="M12 6.2C10.4 5 8.2 4.4 4 4.5v14c4.2-.1 6.4.5 8 1.7 1.6-1.2 3.8-1.8 8-1.7v-14c-4.2-.1-6.4.5-8 1.7Z"/><path d="M12 6.2v14"/>',
    // 輸入列
    camera: '<path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.8l1.4-2h4.6l1.4 2h1.8A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5Z"/><circle cx="12" cy="12.5" r="3.3"/>',
    mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5M9 20.5h6"/>',
    stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2.6"/>',
    send: '<path d="M4.5 11.8 19.8 4.6l-4.4 15.3-3.3-6.5Z"/><path d="m12.1 13.4 7.7-8.8"/>',
    x: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>',
    // 回答下方
    'thumb-up': '<path d="M8 10.5v9H5.2a1.5 1.5 0 0 1-1.5-1.5v-6a1.5 1.5 0 0 1 1.5-1.5Z"/><path d="m8 10.5 3.4-6.3a2 2 0 0 1 2.6 2.1l-.6 3.4h4.7a2 2 0 0 1 2 2.4l-1.3 6a2 2 0 0 1-2 1.4H8"/>',
    'thumb-down': '<g transform="rotate(180 12 12)"><path d="M8 10.5v9H5.2a1.5 1.5 0 0 1-1.5-1.5v-6a1.5 1.5 0 0 1 1.5-1.5Z"/><path d="m8 10.5 3.4-6.3a2 2 0 0 1 2.6 2.1l-.6 3.4h4.7a2 2 0 0 1 2 2.4l-1.3 6a2 2 0 0 1-2 1.4H8"/></g>',
    speaker: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4Z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/>',
    share: '<path d="M12 14.8V3.8M8 7.6l4-4 4 4"/><path d="M7 11H5.5A1.5 1.5 0 0 0 4 12.5v6A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5H17"/>',
    mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.6"/><path d="m4.5 7.2 7.5 6 7.5-6"/>',
    bulb: '<path d="M9.3 17.5h5.4M10.2 20.5h3.6"/><path d="M8.4 14.4a6 6 0 1 1 7.2 0c-.6.5-.9 1.1-.9 1.8v1.3H9.3v-1.3c0-.7-.3-1.3-.9-1.8Z"/>',
    check: '<circle cx="12" cy="12" r="8.5"/><path d="m8.3 12.2 2.5 2.5 4.9-5.1"/>',
    // 狀態與後台
    alert: '<path d="M10.3 4.9a2 2 0 0 1 3.4 0l7 12.1a2 2 0 0 1-1.7 3H5a2 2 0 0 1-1.7-3Z"/><path d="M12 9.8v4M12 16.9h.01"/>',
    refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
    clock: '<circle cx="12" cy="13" r="7.8"/><path d="M12 8.6v4.6l2.9 1.8M9.6 3.2h4.8"/>',
    search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.5 15.5 4.5 4.5"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="9.6" r="1.7"/><path d="m4 17 4.8-4.4 3.7 3.1 2.8-2.4L20 17"/>',
    external: '<path d="M13.5 4.5h6v6M19.5 4.5l-8 8"/><path d="M17 13.5V18a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 5 18V9a1.5 1.5 0 0 1 1.5-1.5H11"/>',
    'arrow-right': '<path d="M5 12h14M13 6l6 6-6 6"/>',
    link: '<path d="M10 14a3.8 3.8 0 0 0 5.4 0l3-3a3.8 3.8 0 0 0-5.4-5.4l-1 1"/><path d="M14 10a3.8 3.8 0 0 0-5.4 0l-3 3a3.8 3.8 0 0 0 5.4 5.4l1-1"/>',
    chart: '<path d="M4 20h16"/><rect x="6" y="11" width="3" height="6.5" rx="1"/><rect x="10.5" y="6" width="3" height="11.5" rx="1"/><rect x="15" y="13" width="3" height="4.5" rx="1"/>',
    sliders: '<path d="M4 7h9M17.2 7H20M4 17h2.8M11.2 17H20"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.8"/><path d="M12 12h.01"/>',
    puzzle: '<path d="M5 8.5h3.2a2 2 0 1 1 3.6 0H15v3.2a2 2 0 1 1 0 3.6V19H5v-3.7a2 2 0 1 0 0-3.6Z"/>',
    bolt: '<path d="M13 3 5.5 13.5H11L10 21l7.5-10.5H12Z"/>',
    shield: '<path d="M12 3.5 5 6v5.5c0 4.3 2.9 7.5 7 9 4.1-1.5 7-4.7 7-9V6Z"/><path d="m9 12 2.2 2.2 3.8-4"/>',
    flame: '<path d="M12 21c3.6 0 6-2.4 6-5.8 0-3.7-3-5.8-4-9.7-2.4 1.6-3.6 3.9-3.4 6.3-1.2-.6-1.9-1.8-2-3C7.2 10.3 6 12.6 6 15.2 6 18.6 8.4 21 12 21Z"/>',
    sparkle: '<path d="M11 3.5c.6 3.9 2.6 5.9 6.5 6.5-3.9.6-5.9 2.6-6.5 6.5-.6-3.9-2.6-5.9-6.5-6.5 3.9-.6 5.9-2.6 6.5-6.5Z"/><path d="M18.5 15.2c.3 1.6 1 2.3 2.5 2.6-1.5.3-2.2 1-2.5 2.6-.3-1.6-1-2.3-2.5-2.6 1.5-.3 2.2-1 2.5-2.6Z"/>',
  };
  const sprite = '<svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true">'
    + Object.entries(PATHS).map(([n, p]) =>
      `<symbol id="i-${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</symbol>`).join('')
    + '</svg>';
  const mount = () => { if (!document.getElementById('i-cap')) document.body.insertAdjacentHTML('afterbegin', sprite); };
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
  window.ICON_NAMES = Object.keys(PATHS);
  window.ICON = (name, cls = '') => `<svg class="ic${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
})();

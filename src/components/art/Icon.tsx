/** Drawn for Gateside on one 24 px grid with one line weight. */
const PATHS = {
  back: 'M19 12H5m6-6-6 6 6 6',
  next: 'M5 12h14m-6-6 6 6-6 6',
  swap: 'M7 7h11m-3-3 3 3-3 3M17 17H6m3 3-3-3 3-3',
  plus: 'M12 5v14M5 12h14',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  copy: 'M9 9h10v11H9zM15 9V4H5v11h4',
  share: 'M12 15V4m-4 4 4-4 4 4M6 12v8h12v-8',
  print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',
  mail: 'M4 6h16v12H4zm0 1 8 6 8-6',
  edit: 'm4 20 1-4L16 5l3 3L8 19zM14 7l3 3',
  clock: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM12 7v5l3.5 2',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  reason: 'M4 5h16v11h-8l-4 4v-4H4zM8 9h8M8 12h5',
  notice: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h6M9 16h6',
  refreshments: 'M5 9h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 10h1.5a2.5 2.5 0 0 1 0 5H17M9 6V3M13 6V3',
  refund: 'M3 7h18v11H3zM12 10a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM6 10v5M18 10v5',
  hotel: 'M3 19V6M3 16h18v3M21 16v-3a3 3 0 0 0-3-3h-8v6M6.5 10a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z',
  scale: 'M12 4v16M8 20h8M5 7h14M5 7l-3 7h6zM19 7l-3 7h6z',
  users: 'M9 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM3 19a6 6 0 0 1 12 0M16 5.5a3 3 0 0 1 0 5M18 14a6 6 0 0 1 3 5',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  home: 'm4 11 8-7 8 7M6 10v10h12V10',
  route:
    'M6 15a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM18 4a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM8.5 17.5H14a3.5 3.5 0 0 0 0-7h-4a3 3 0 0 1 0-4h5.5',
  help: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 16.5v.1',
  book: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11',
  news: 'M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7 9h7M7 12h7M7 15h4',
} as const;

export type IconName = keyof typeof PATHS;

export const Icon = ({ name, size = 20 }: { name: IconName; size?: number }) => (
  <svg className="icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);

export const Plane = ({ size = 18 }: { size?: number }) => (
  <svg className="plane" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <path d="M22 12c0-.9-.8-1.5-2-1.5h-5.2L9.5 3H7.3l2.6 7.5H5.2L3.4 8H2l1 4-1 4h1.4l1.8-2.5h4.7L7.3 21h2.2l5.3-7.5H20c1.2 0 2-.6 2-1.5Z" />
  </svg>
);

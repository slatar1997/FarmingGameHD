const drawing: Record<string,string> = {
  farm:'M3 11 12 4l9 7v9h-6v-6H9v6H3z M16 7V4h3v5',
  inventory:'m3 8 9-4 9 4v10l-9 4-9-4z M3 8l9 4 9-4m-9 4v10 M7 6l9 4',
  shop:'M4 10v10h16V10 M3 10l2-6h14l2 6 M3 10c0 4 5 4 5 0 0 4 4 4 4 0 0 4 4 4 4 0 0 4 5 4 5 0 M10 20v-5h4v5',
  build:'M4 8l4-4 3 3-4 4z M9 9l11 10-2 2L7 11 M14 6l3-3 4 4-3 3z',
  orders:'M8 5H5v16h14V5h-3 M9 3h6v4H9z M8 12h8m-8 4h6',
  coast:'M12 3v13M8 7h8M5 13H2c0 5 5 8 10 8s10-3 10-8h-3 M12 3a1 1 0 1 0 0.01 0',
  missions:'M12 3l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.9z',
  menu:'M5 6h14M5 12h14M5 18h14',
  settings:'M8 3h8l1 4 4 2v6l-4 2-1 4H8l-1-4-4-2V9l4-2z M15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
  coin:'M21 12a9 9 0 1 0-18 0 9 9 0 1 0 18 0 M12 7v10m3-8h-4c-2 0-2 3 0 3h2c2 0 2 3 0 3H9',
  plant:'M12 21v-9 M12 15C3 15 3 5 3 5c7 0 9 4 9 8 M12 15c9 0 9-10 9-10-7 0-9 4-9 8',
  harvest:'M12 22V4 M12 17l-5-4m5 0 5-4m-5 0L8 6m4 13 5-4',
  center:'M12 2v4m0 12v4M2 12h4m12 0h4 M18 12a6 6 0 1 0-12 0 6 6 0 0 0 12 0z',
  fullscreen:'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5',
  'exit-fullscreen':'M3 8h5V3m8 0v5h5M3 16h5v5m8 0v-5h5',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M12 7v5l3 2',
  plus:'M5 12h14M12 5v14',
  minus:'M5 12h14',
  check:'m5 12 4 4L19 6',
  warning:'M12 3 2.5 20h19z M12 9v4m0 3v.5',
  rotate:'M8 9h8v12H8z M5 4a12 12 0 0 1 15 3m0-4v4h-4',
  sort:'M4 6h16M4 12h11M4 18h6m9-7v9m-3-3 3 3 3-3',
  close:'m6 6 12 12M18 6 6 18',
}
export function Icon({ name }: { name: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={drawing[name] ?? drawing.farm}/></svg>
}

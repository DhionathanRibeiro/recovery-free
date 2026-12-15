// O deserto do feneco: sol que respira, poeira subindo e dunas que derivam devagar.
export function Desert({ dim = false }: { dim?: boolean }) {
  return (
    <div aria-hidden className={`desert pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-700 ${dim ? 'opacity-40' : ''}`}>
      <div className="desert-sun" />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <span key={i} className="dust" style={{ left: `${8 + i * 12}%`, animationDelay: `${-i * 2.3}s`, animationDuration: `${14 + (i % 3) * 5}s` }} />
      ))}
      {[0, 1, 2].map((i) => (
        <div key={i} className={`dune dune-${i}`}>
          <svg viewBox="0 0 2000 200" preserveAspectRatio="none" className="h-full w-full">
            <path d={DUNES[i]} />
          </svg>
        </div>
      ))}
    </div>
  )
}

const DUNES = [
  'M0 120 C180 60 320 50 500 100 S820 150 1000 120 C1180 60 1320 50 1500 100 S1820 150 2000 120 V200 H0Z',
  'M0 110 C220 150 380 40 560 70 S860 140 1000 110 C1220 150 1380 40 1560 70 S1860 140 2000 110 V200 H0Z',
  'M0 140 C160 100 340 90 520 120 S840 160 1000 140 C1160 100 1340 90 1520 120 S1840 160 2000 140 V200 H0Z',
]

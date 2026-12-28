import { Link } from 'react-router-dom';
import { ArrowRight, Scale, X } from 'lucide-react';
import { useCompare } from '../context/CompareContext';

export function CompareBar() {
  const { compareItems, toggleCompare, clearCompare } = useCompare();

  if (compareItems.length === 0) return null;

  const slugsParam = compareItems.map((i) => i.slug).join(',');

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[94%] max-w-3xl glass-card p-3.5 border-purple-electric/45 shadow-purple-glow flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 flex-wrap">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-purple-glow">
          <Scale className="w-4 h-4" /> Compare ({compareItems.length}/4)
        </div>
        {compareItems.map((item) => (
          <div
            key={item.slug}
            className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-obsidian-950 border border-white/10 text-xs text-silver-200"
          >
            <span className="max-w-[120px] truncate">{item.name}</span>
            <button
              type="button"
              onClick={() => toggleCompare(item)}
              className="text-silver-400 hover:text-rose-400"
              aria-label={`Remove ${item.name} from compare`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <button type="button" onClick={clearCompare} className="btn-secondary py-1.5 px-3 text-xs">
          Clear
        </button>
        <Link to={`/compare?slugs=${encodeURIComponent(slugsParam)}`} className="btn-primary py-1.5 px-4 text-xs">
          Compare Now <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}

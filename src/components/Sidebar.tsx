import {
  Activity,
  Box,
  Cpu,
  Database,
  HardDrive,
  LayoutDashboard,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import type { NavView } from '../types/foundry';

interface SidebarProps {
  activeView: NavView;
  onSelect: (view: NavView) => void;
  totalUsedGb: number;
  totalCapacityGb: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: NavView; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Command Center', icon: LayoutDashboard },
  { id: 'pipeline', label: 'Agent Pipeline', icon: Activity },
  { id: 'datasets', label: 'Datasets', icon: Database },
  { id: 'storage', label: 'Storage Federation', icon: HardDrive },
  { id: 'studio', label: 'Multimodal Studio', icon: Sparkles },
  { id: 'universe', label: 'AI Universe & GPU', icon: Box },
  { id: 'evolution', label: 'Evolution Engine', icon: TrendingUp },
];

export function Sidebar({
  activeView,
  onSelect,
  totalUsedGb,
  totalCapacityGb,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const pct = Math.min(100, Math.round((totalUsedGb / Math.max(1, totalCapacityGb)) * 100));

  const content = (
    <div className="flex h-full flex-col bg-[#080D1A] border-r border-[#1E2D4A]">
      <div className="flex items-center justify-between h-16 px-5 border-b border-[#1E2D4A]">
        <button
          type="button"
          onClick={() => {
            onSelect('overview');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-md"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-600/20 border border-blue-500/40 text-sky-400">
            <Cpu className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="font-display text-lg font-semibold tracking-tight text-slate-100">
            ModelFoundry
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-slate-400 hover:text-slate-100 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary workspace navigation">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                onSelect(id);
                onCloseMobile();
              }}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                active
                  ? 'bg-[#16223B] text-white border border-[#2A3F66]'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-[#111A2E] border border-transparent'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${active ? 'text-sky-400' : 'text-slate-500'}`}
                aria-hidden="true"
              />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-[#1E2D4A]">
        <button
          type="button"
          onClick={() => {
            onSelect('storage');
            onCloseMobile();
          }}
          className="w-full text-left rounded-md p-3 bg-[#0F172A] border border-[#1E2D4A] hover:border-[#2E446E] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Federated Cloud Pool</span>
            <span className="font-mono tabular-nums text-sky-400">{pct}%</span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-[#1E2D4A] overflow-hidden">
            <div
              className="h-full bg-sky-500 transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="mt-2 text-[11px] text-slate-400 font-mono tabular-nums whitespace-nowrap">
            {totalUsedGb.toFixed(1)} / {totalCapacityGb} GB · 2×400 GB
          </p>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {content}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{content}</div>
        </div>
      )}
    </>
  );
}

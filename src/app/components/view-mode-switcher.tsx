import { motion } from 'motion/react';

export type ViewMode = 'sequence' | 'architecture' | 'explanation';

interface ViewModeSwitcherProps {
  mode: ViewMode;
  onChange: (mode: ViewMode) => void;
}

// Sequence icon: actors with arrows
function SequenceIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
      <rect x="1" y="1" width="3" height="5" rx="1" stroke="currentColor" strokeWidth="1.2" />
      <rect x="10" y="1" width="3" height="5" rx="1" stroke="currentColor" strokeWidth="1.2" />
      <line x1="2.5" y1="6" x2="2.5" y2="13" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 1" />
      <line x1="11.5" y1="6" x2="11.5" y2="13" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 1" />
      <line x1="3.5" y1="8.5" x2="10.5" y2="8.5" stroke="currentColor" strokeWidth="1.2" />
      <path d="M9 7.5L10.5 8.5L9 9.5" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
      <line x1="10.5" y1="11" x2="3.5" y2="11" stroke="currentColor" strokeWidth="1.2" />
      <path d="M5 10L3.5 11L5 12" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

// Architecture icon: connected boxes
function ArchitectureIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
      <rect x="1" y="1" width="4" height="3.5" rx="0.8" stroke="currentColor" strokeWidth="1.2" />
      <rect x="9" y="1" width="4" height="3.5" rx="0.8" stroke="currentColor" strokeWidth="1.2" />
      <rect x="5" y="9.5" width="4" height="3.5" rx="0.8" stroke="currentColor" strokeWidth="1.2" />
      <line x1="5" y1="2.75" x2="9" y2="2.75" stroke="currentColor" strokeWidth="1.2" />
      <line x1="3" y1="4.5" x2="7" y2="9.5" stroke="currentColor" strokeWidth="1.2" />
      <line x1="11" y1="4.5" x2="7" y2="9.5" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

// Explanation icon: text lines
function ExplanationIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
      <line x1="1" y1="2" x2="13" y2="2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="1" y1="5.5" x2="10" y2="5.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="1" y1="9" x2="12" y2="9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="1" y1="12.5" x2="7" y2="12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

const modes: { id: ViewMode; label: string; icon: React.ReactNode }[] = [
  { id: 'sequence', label: 'Sequence', icon: <SequenceIcon /> },
  { id: 'architecture', label: 'Systems', icon: <ArchitectureIcon /> },
  { id: 'explanation', label: 'Explain', icon: <ExplanationIcon /> },
];

export function ViewModeSwitcher({ mode, onChange }: ViewModeSwitcherProps) {
  return (
    <div className="flex bg-[#121E33] rounded-full border border-[#F22F46]/30 p-1 gap-1">
      {modes.map((m) => {
        const active = mode === m.id;
        return (
          <button
            key={m.id}
            onClick={() => onChange(m.id)}
            className="relative flex items-center gap-2 px-1 py-1 rounded-full transition-colors"
            style={{ minWidth: 0 }}
          >
            {active && (
              <motion.div
                layoutId="viewModeBg"
                className="absolute inset-0 bg-[#F22F46]/20 border border-[#F22F46]/50 rounded-full"
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              />
            )}
            <div
              className="relative z-10 w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors"
              style={{
                backgroundColor: active ? '#F22F46' : '#0A1628',
                color: '#fff',
                border: active ? 'none' : '1px solid #F22F4640',
              }}
            >
              {m.icon}
            </div>
            <span
              className="relative z-10 text-xs pr-2 transition-colors"
              style={{ color: active ? '#fff' : '#ffffff60' }}
            >
              {m.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

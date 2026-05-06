import React from 'react';
import { scoreToLevel, levelColor } from '@/lib/risk5x5';

interface Marker {
  severity: number; // 1..5
  probability: number; // 1..5
  label?: string;
}

interface Props {
  markers?: Marker[];
  selected?: { severity: number; probability: number };
  onSelect?: (sev: number, prob: number) => void;
  className?: string;
}

const cellColor = (score: number) => {
  const level = scoreToLevel(score);
  switch (level) {
    case 'Intolerável':
      return 'bg-destructive/80 text-destructive-foreground';
    case 'Substancial':
      return 'bg-orange-500/80 text-white';
    case 'Moderado':
      return 'bg-yellow-400/80 text-yellow-950';
    default:
      return 'bg-emerald-500/70 text-white';
  }
};

const RiskMatrix5x5: React.FC<Props> = ({ markers = [], selected, onSelect, className }) => {
  const probabilities = [5, 4, 3, 2, 1]; // Y axis (top = high)
  const severities = [1, 2, 3, 4, 5]; // X axis

  return (
    <div className={`overflow-x-auto ${className || ''}`}>
      <div className="inline-block min-w-full">
        <div className="grid grid-cols-[auto_repeat(5,minmax(44px,1fr))] gap-1 text-xs">
          {/* header row */}
          <div />
          {severities.map((s) => (
            <div key={`h-${s}`} className="text-center font-medium text-muted-foreground py-1">
              S{s}
            </div>
          ))}

          {probabilities.map((p) => (
            <React.Fragment key={`row-${p}`}>
              <div className="flex items-center justify-end pr-2 font-medium text-muted-foreground">
                P{p}
              </div>
              {severities.map((s) => {
                const score = s * p;
                const isSelected = selected?.severity === s && selected?.probability === p;
                const cellMarkers = markers.filter((m) => m.severity === s && m.probability === p);
                return (
                  <button
                    key={`cell-${s}-${p}`}
                    type="button"
                    onClick={() => onSelect?.(s, p)}
                    className={`relative aspect-square rounded ${cellColor(score)} ${
                      isSelected ? 'ring-2 ring-offset-1 ring-primary' : ''
                    } font-semibold transition-transform hover:scale-105`}
                    title={`Severidade ${s} × Probabilidade ${p} = ${score}`}
                  >
                    {score}
                    {cellMarkers.length > 0 && (
                      <span className="absolute -top-1 -right-1 bg-card text-foreground border border-border rounded-full text-[10px] px-1.5 py-0.5 font-bold">
                        {cellMarkers.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </React.Fragment>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 mt-3 text-xs">
          {(['Tolerável', 'Moderado', 'Substancial', 'Intolerável'] as const).map((lvl) => (
            <span key={lvl} className={`px-2 py-0.5 rounded border ${levelColor(lvl)}`}>{lvl}</span>
          ))}
        </div>
        <p className="text-[11px] text-muted-foreground mt-2">
          Eixo S = Severidade (1 Insignificante → 5 Catastrófica). Eixo P = Probabilidade (1 Rara → 5 Quase Certa).
        </p>
      </div>
    </div>
  );
};

export default RiskMatrix5x5;

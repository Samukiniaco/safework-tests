import React from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Plus, X, BarChart3 } from 'lucide-react';

export interface PollDraft {
  question: string;
  options: { id: string; text: string }[];
  durationHours: number;
  showResults: boolean;
}

const DURATIONS = [
  { value: '1', label: '1 hora' },
  { value: '6', label: '6 horas' },
  { value: '24', label: '1 dia' },
  { value: '72', label: '3 dias' },
  { value: '168', label: '7 dias' },
];

interface Props {
  draft: PollDraft;
  onChange: (draft: PollDraft) => void;
  onRemove: () => void;
}

const PollEditor: React.FC<Props> = ({ draft, onChange, onRemove }) => {
  const update = (patch: Partial<PollDraft>) => onChange({ ...draft, ...patch });

  const setOption = (i: number, text: string) => {
    const next = [...draft.options];
    next[i] = { ...next[i], text: text.slice(0, 80) };
    update({ options: next });
  };

  const addOption = () => {
    if (draft.options.length >= 4) return;
    update({ options: [...draft.options, { id: `o${draft.options.length + 1}-${Date.now()}`, text: '' }] });
  };

  const removeOption = (i: number) => {
    if (draft.options.length <= 2) return;
    update({ options: draft.options.filter((_, idx) => idx !== i) });
  };

  return (
    <div className="border border-primary/30 rounded-lg p-3 space-y-3 bg-primary/5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <BarChart3 className="w-4 h-4 text-primary" />
          Enquete
        </div>
        <button onClick={onRemove} className="text-xs text-muted-foreground hover:text-destructive">Remover</button>
      </div>

      <Input
        value={draft.question}
        onChange={(e) => update({ question: e.target.value.slice(0, 140) })}
        placeholder="Pergunta da enquete"
        maxLength={140}
      />

      <div className="space-y-2">
        {draft.options.map((opt, i) => (
          <div key={opt.id} className="flex items-center gap-2">
            <Input
              value={opt.text}
              onChange={(e) => setOption(i, e.target.value)}
              placeholder={`Opção ${i + 1}`}
              maxLength={80}
              className="flex-1"
            />
            {draft.options.length > 2 && (
              <button onClick={() => removeOption(i)} className="p-1.5 text-muted-foreground hover:text-destructive">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}
        {draft.options.length < 4 && (
          <Button variant="outline" size="sm" onClick={addOption} className="w-full h-8 text-xs">
            <Plus className="w-3 h-3 mr-1" /> Adicionar opção
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 items-end">
        <div>
          <label className="text-xs text-muted-foreground">Duração</label>
          <Select value={String(draft.durationHours)} onValueChange={(v) => update({ durationHours: Number(v) })}>
            <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
            <SelectContent>
              {DURATIONS.map((d) => <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <label className="flex items-center justify-between gap-2 text-xs text-foreground border border-border rounded-md px-3 h-9 bg-card">
          <span>Mostrar resultados antes do fim</span>
          <Switch checked={draft.showResults} onCheckedChange={(v) => update({ showResults: v })} />
        </label>
      </div>
    </div>
  );
};

export default PollEditor;

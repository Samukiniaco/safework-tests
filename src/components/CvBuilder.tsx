import React, { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Plus, Trash2 } from 'lucide-react';

export interface CvData {
  summary?: string;
  contactPhone?: string;
  contactCity?: string;
  experiences?: { role: string; company: string; period: string; description?: string }[];
  education?: { institution: string; course: string; period: string }[];
  courses?: { title: string; institution?: string; year?: string }[];
  skills?: string[];
  languages?: string[];
}

interface Props {
  value: CvData;
  onChange: (v: CvData) => void;
}

const CvBuilder: React.FC<Props> = ({ value, onChange }) => {
  const set = <K extends keyof CvData>(k: K, v: CvData[K]) => onChange({ ...value, [k]: v });

  const addItem = <K extends keyof CvData>(k: K, item: any) => {
    const arr = (value[k] as any[]) || [];
    set(k, [...arr, item] as any);
  };
  const removeItem = <K extends keyof CvData>(k: K, idx: number) => {
    const arr = [...((value[k] as any[]) || [])];
    arr.splice(idx, 1);
    set(k, arr as any);
  };
  const updateItem = <K extends keyof CvData>(k: K, idx: number, patch: any) => {
    const arr = [...((value[k] as any[]) || [])];
    arr[idx] = { ...arr[idx], ...patch };
    set(k, arr as any);
  };

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <Label>Resumo profissional</Label>
        <Textarea rows={3} value={value.summary || ''} onChange={(e) => set('summary', e.target.value)}
          placeholder="Breve descrição sobre você, sua experiência e objetivos." />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label>Telefone</Label>
          <Input value={value.contactPhone || ''} onChange={(e) => set('contactPhone', e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label>Cidade</Label>
          <Input value={value.contactCity || ''} onChange={(e) => set('contactCity', e.target.value)} />
        </div>
      </div>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>Experiências profissionais</Label>
          <Button size="sm" variant="outline" onClick={() => addItem('experiences', { role: '', company: '', period: '', description: '' })}>
            <Plus className="w-3 h-3 mr-1" /> Adicionar
          </Button>
        </div>
        {(value.experiences || []).map((exp, i) => (
          <div key={i} className="border border-border rounded-lg p-3 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="Cargo" value={exp.role} onChange={(e) => updateItem('experiences', i, { role: e.target.value })} />
              <Input placeholder="Empresa" value={exp.company} onChange={(e) => updateItem('experiences', i, { company: e.target.value })} />
            </div>
            <Input placeholder="Período (Jan/2022 - Atual)" value={exp.period} onChange={(e) => updateItem('experiences', i, { period: e.target.value })} />
            <Textarea rows={2} placeholder="Atividades / conquistas" value={exp.description || ''}
              onChange={(e) => updateItem('experiences', i, { description: e.target.value })} />
            <button onClick={() => removeItem('experiences', i)} className="text-xs text-destructive flex items-center gap-1">
              <Trash2 className="w-3 h-3" /> Remover
            </button>
          </div>
        ))}
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>Formação</Label>
          <Button size="sm" variant="outline" onClick={() => addItem('education', { institution: '', course: '', period: '' })}>
            <Plus className="w-3 h-3 mr-1" /> Adicionar
          </Button>
        </div>
        {(value.education || []).map((ed, i) => (
          <div key={i} className="border border-border rounded-lg p-3 space-y-2">
            <Input placeholder="Instituição" value={ed.institution} onChange={(e) => updateItem('education', i, { institution: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="Curso" value={ed.course} onChange={(e) => updateItem('education', i, { course: e.target.value })} />
              <Input placeholder="Período" value={ed.period} onChange={(e) => updateItem('education', i, { period: e.target.value })} />
            </div>
            <button onClick={() => removeItem('education', i)} className="text-xs text-destructive flex items-center gap-1">
              <Trash2 className="w-3 h-3" /> Remover
            </button>
          </div>
        ))}
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>Cursos e certificações</Label>
          <Button size="sm" variant="outline" onClick={() => addItem('courses', { title: '', institution: '', year: '' })}>
            <Plus className="w-3 h-3 mr-1" /> Adicionar
          </Button>
        </div>
        {(value.courses || []).map((c, i) => (
          <div key={i} className="border border-border rounded-lg p-3 space-y-2">
            <Input placeholder="Título" value={c.title} onChange={(e) => updateItem('courses', i, { title: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="Instituição" value={c.institution || ''} onChange={(e) => updateItem('courses', i, { institution: e.target.value })} />
              <Input placeholder="Ano" value={c.year || ''} onChange={(e) => updateItem('courses', i, { year: e.target.value })} />
            </div>
            <button onClick={() => removeItem('courses', i)} className="text-xs text-destructive flex items-center gap-1">
              <Trash2 className="w-3 h-3" /> Remover
            </button>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label>Habilidades (separadas por vírgula)</Label>
          <Input value={(value.skills || []).join(', ')} onChange={(e) => set('skills', e.target.value.split(',').map((s) => s.trim()).filter(Boolean))} />
        </div>
        <div className="space-y-1">
          <Label>Idiomas (separados por vírgula)</Label>
          <Input value={(value.languages || []).join(', ')} onChange={(e) => set('languages', e.target.value.split(',').map((s) => s.trim()).filter(Boolean))} />
        </div>
      </div>
    </div>
  );
};

export default CvBuilder;

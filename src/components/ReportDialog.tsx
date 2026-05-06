import React, { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';

const REASONS = [
  { value: 'spam', label: 'Spam ou propaganda' },
  { value: 'harassment', label: 'Assédio ou discurso de ódio' },
  { value: 'misinformation', label: 'Informação falsa sobre SST' },
  { value: 'inappropriate', label: 'Conteúdo impróprio' },
  { value: 'other', label: 'Outro motivo' },
];

interface Props {
  open: boolean;
  onClose: () => void;
  targetType: 'post' | 'comment' | 'profile';
  targetId: string;
  targetLabel?: string;
}

const ReportDialog: React.FC<Props> = ({ open, onClose, targetType, targetId, targetLabel }) => {
  const { user } = useAuth();
  const [reason, setReason] = useState('spam');
  const [details, setDetails] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!user) return toast.error('Faça login para denunciar');
    setLoading(true);
    const { error } = await supabase.from('reports').insert({
      reporter_id: user.id,
      target_type: targetType,
      target_id: targetId,
      reason,
      details: details.trim() || null,
    });
    setLoading(false);
    if (error) return toast.error(error.message);
    toast.success('Denúncia enviada. Nossa equipe analisará em breve.');
    setReason('spam');
    setDetails('');
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Denunciar {targetType === 'post' ? 'post' : targetType === 'comment' ? 'comentário' : 'perfil'}</DialogTitle>
          <DialogDescription>
            {targetLabel ? `Denunciando: ${targetLabel}. ` : ''}Sua denúncia é anônima para o autor.
          </DialogDescription>
        </DialogHeader>
        <RadioGroup value={reason} onValueChange={setReason} className="space-y-2">
          {REASONS.map((r) => (
            <div key={r.value} className="flex items-center gap-2">
              <RadioGroupItem value={r.value} id={`r-${r.value}`} />
              <Label htmlFor={`r-${r.value}`} className="text-sm cursor-pointer">{r.label}</Label>
            </div>
          ))}
        </RadioGroup>
        <div className="space-y-1.5">
          <Label htmlFor="details" className="text-sm">Detalhes (opcional)</Label>
          <Textarea
            id="details"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Conte mais sobre o problema..."
            rows={3}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={submit} disabled={loading} variant="destructive">
            {loading ? 'Enviando...' : 'Enviar denúncia'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ReportDialog;

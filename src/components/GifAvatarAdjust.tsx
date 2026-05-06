import React, { useState } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';

export interface AvatarCrop {
  zoom: number;       // 1.0 - 3.0
  offsetX: number;    // -50 .. 50  (% from center)
  offsetY: number;    // -50 .. 50
}

interface Props {
  open: boolean;
  imageUrl: string;
  initial?: AvatarCrop | null;
  onClose: () => void;
  onSave: (crop: AvatarCrop) => void;
}

export const cropToStyle = (c?: AvatarCrop | null): React.CSSProperties => {
  if (!c) return { objectFit: 'cover', objectPosition: 'center' };
  return {
    objectFit: 'cover',
    objectPosition: `${50 + c.offsetX}% ${50 + c.offsetY}%`,
    transform: `scale(${c.zoom})`,
    transformOrigin: 'center',
  };
};

const GifAvatarAdjust: React.FC<Props> = ({ open, imageUrl, initial, onClose, onSave }) => {
  const [zoom, setZoom] = useState(initial?.zoom ?? 1);
  const [offsetX, setOffsetX] = useState(initial?.offsetX ?? 0);
  const [offsetY, setOffsetY] = useState(initial?.offsetY ?? 0);

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Ajustar GIF</DialogTitle>
          <DialogDescription>Posicione e amplie a área visível do GIF.</DialogDescription>
        </DialogHeader>
        <div className="flex justify-center py-2">
          <div className="w-40 h-40 rounded-full overflow-hidden bg-muted ring-2 ring-border">
            <img
              src={imageUrl}
              alt="preview"
              className="w-full h-full"
              style={cropToStyle({ zoom, offsetX, offsetY })}
            />
          </div>
        </div>
        <div className="space-y-4">
          <div>
            <label className="text-xs text-muted-foreground">Zoom ({zoom.toFixed(2)}x)</label>
            <Slider min={1} max={3} step={0.05} value={[zoom]} onValueChange={(v) => setZoom(v[0])} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Horizontal</label>
            <Slider min={-50} max={50} step={1} value={[offsetX]} onValueChange={(v) => setOffsetX(v[0])} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Vertical</label>
            <Slider min={-50} max={50} step={1} value={[offsetY]} onValueChange={(v) => setOffsetY(v[0])} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={() => { onSave({ zoom, offsetX, offsetY }); onClose(); }}>Aplicar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default GifAvatarAdjust;
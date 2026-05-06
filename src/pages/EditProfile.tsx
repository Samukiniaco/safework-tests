import React, { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, Camera, Sparkles } from 'lucide-react';
import BottomNav from '@/components/BottomNav';
import { toast } from 'sonner';
import AvatarCropper from '@/components/AvatarCropper';
import GifPicker from '@/components/GifPicker';
import LinksEditor from '@/components/LinksEditor';
import GifAvatarAdjust, { cropToStyle, AvatarCrop } from '@/components/GifAvatarAdjust';

const EditProfile = () => {
  const { profile, updateProfile } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState(profile?.name || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [role, setRole] = useState(profile?.role || '');
  const [company, setCompany] = useState(profile?.company || '');
  const [cnpj, setCnpj] = useState(profile?.cnpj || '');
  const [cnae, setCnae] = useState(profile?.cnae || '');
  const [companyAddress, setCompanyAddress] = useState(profile?.company_address || '');
  const [companyPhone, setCompanyPhone] = useState(profile?.company_phone || '');
  const [avatar, setAvatar] = useState(profile?.avatar || '');
  const [avatarCrop, setAvatarCrop] = useState<AvatarCrop | null>((profile as any)?.avatar_crop || null);
  const [saving, setSaving] = useState(false);
  const [rawImage, setRawImage] = useState<string | null>(null);
  const [gifOpen, setGifOpen] = useState(false);
  const [pendingGif, setPendingGif] = useState<string | null>(null);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Imagem muito grande (máx 5MB)');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setRawImage(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    setSaving(true);
    const { error } = await updateProfile({
      name,
      bio,
      role,
      company,
      cnpj,
      cnae,
      company_address: companyAddress,
      company_phone: companyPhone,
      avatar,
      avatar_crop: avatarCrop,
    } as any);
    setSaving(false);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success('Perfil atualizado!');
    navigate('/profile');
  };

  if (!profile) return null;

  return (
    <div className="min-h-screen bg-background pb-20">
      <header className="sticky top-0 bg-card border-b border-border z-40 px-4 h-14 flex items-center justify-between">
        <button onClick={() => navigate(-1)} className="text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="font-display font-semibold text-foreground">Editar Perfil</h1>
        <Button size="sm" onClick={handleSave} disabled={saving}>{saving ? 'Salvando...' : 'Salvar'}</Button>
      </header>

      <div className="max-w-lg mx-auto p-4 space-y-6">
        <div className="flex flex-col items-center">
          <div className="relative">
            <div className="w-24 h-24 rounded-full bg-primary flex items-center justify-center text-3xl font-bold text-primary-foreground overflow-hidden">
              {avatar ? (
                <img src={avatar} alt={name} className="w-24 h-24" style={cropToStyle(avatarCrop)} />
              ) : (
                (name || '?').charAt(0).toUpperCase()
              )}
            </div>
            {avatar && /\.gif($|\?)/i.test(avatar) && (
              <button
                type="button"
                onClick={() => setPendingGif(avatar)}
                className="absolute -bottom-7 left-1/2 -translate-x-1/2 text-[11px] text-primary hover:underline whitespace-nowrap"
              >
                Ajustar GIF
              </button>
            )}
            <label className="absolute bottom-0 right-0 w-8 h-8 bg-primary rounded-full flex items-center justify-center cursor-pointer shadow-lg">
              <Camera className="w-4 h-4 text-primary-foreground" />
              <input type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
            </label>
            <button
              type="button"
              onClick={() => setGifOpen(true)}
              className="absolute bottom-0 left-0 w-8 h-8 bg-accent rounded-full flex items-center justify-center cursor-pointer shadow-lg"
              title="Usar GIF como foto de perfil"
            >
              <Sparkles className="w-4 h-4 text-accent-foreground" />
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <div className="space-y-1">
            <Label>Nome</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Bio</Label>
            <Textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={3} placeholder="Fale sobre você..." />
          </div>
          <div className="space-y-1">
            <Label>Cargo / Função</Label>
            <Input value={role} onChange={(e) => setRole(e.target.value)} />
          </div>

          <div className="border-t border-border pt-4">
            <h3 className="font-medium text-sm text-foreground mb-3">Dados da Empresa</h3>
            <div className="space-y-3">
              <div className="space-y-1">
                <Label>Empresa</Label>
                <Input value={company} onChange={(e) => setCompany(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>CNPJ</Label>
                  <Input value={cnpj} onChange={(e) => setCnpj(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>CNAE</Label>
                  <Input value={cnae} onChange={(e) => setCnae(e.target.value)} />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Endereço</Label>
                <Input value={companyAddress} onChange={(e) => setCompanyAddress(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Telefone</Label>
                <Input value={companyPhone} onChange={(e) => setCompanyPhone(e.target.value)} />
              </div>
            </div>
          </div>

          <div className="border-t border-border pt-4">
            <LinksEditor />
          </div>
        </div>
      </div>
      <BottomNav />
      {rawImage && (
        <AvatarCropper
          imageSrc={rawImage}
          open={!!rawImage}
          onClose={() => setRawImage(null)}
          onCropped={(dataUrl) => setAvatar(dataUrl)}
        />
      )}
      <GifPicker
        open={gifOpen}
        onClose={() => setGifOpen(false)}
        onPick={(url) => { setAvatar(url); setAvatarCrop(null); setPendingGif(url); }}
      />
      {pendingGif && (
        <GifAvatarAdjust
          open={!!pendingGif}
          imageUrl={pendingGif}
          initial={avatarCrop}
          onClose={() => setPendingGif(null)}
          onSave={(c) => setAvatarCrop(c)}
        />
      )}
    </div>
  );
};

export default EditProfile;

import React, { useState } from 'react';
import { MoreHorizontal, Flag, Trash2, Ban, ShieldAlert, UserMinus } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useAuth } from '@/contexts/AuthContext';
import { useUserRoles } from '@/hooks/useUserRole';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import ReportDialog from '@/components/ReportDialog';

interface Props {
  targetType: 'post' | 'comment' | 'profile';
  targetId: string;
  ownerId: string;
  targetLabel?: string;
  onDelete?: () => void;
}

const EntityMenu: React.FC<Props> = ({ targetType, targetId, ownerId, targetLabel, onDelete }) => {
  const { user } = useAuth();
  const { isAdmin, isModerator } = useUserRoles(user?.id);
  const isOwner = user?.id === ownerId;
  const isStaff = isAdmin || isModerator;

  const [showReport, setShowReport] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmBan, setConfirmBan] = useState(false);

  // Don't show the trigger if user has no actions at all
  if (!user) return null;

  const handleDelete = async () => {
    if (targetType === 'post') {
      const { error } = await supabase.from('posts').delete().eq('id', targetId);
      if (error) return toast.error(error.message);
      toast.success('Post excluído');
      if (isStaff && !isOwner) {
        await supabase.rpc('log_admin_action', {
          _action: 'delete_post',
          _target_type: 'post',
          _target_id: targetId,
          _metadata: { owner_id: ownerId },
        });
      }
    } else if (targetType === 'comment') {
      const { error } = await supabase.from('comments').delete().eq('id', targetId);
      if (error) return toast.error(error.message);
      toast.success('Comentário excluído');
      if (isStaff && !isOwner) {
        await supabase.rpc('log_admin_action', {
          _action: 'delete_comment',
          _target_type: 'comment',
          _target_id: targetId,
          _metadata: { owner_id: ownerId },
        });
      }
    }
    onDelete?.();
    setConfirmDelete(false);
  };

  const handleSuspendPosting = async () => {
    const { error } = await supabase
      .from('account_status')
      .upsert({ user_id: ownerId, can_post: false, suspension_reason: 'Suspenso por moderação' });
    if (error) return toast.error(error.message);
    await supabase.rpc('log_admin_action', {
      _action: 'suspend_posting',
      _target_type: 'profile',
      _target_id: ownerId,
    });
    toast.success('Usuário impedido de postar');
  };

  const handleBanAccount = async () => {
    const { error } = await supabase
      .from('account_status')
      .upsert({ user_id: ownerId, banned: true, can_post: false, suspension_reason: 'Conta banida' });
    if (error) return toast.error(error.message);
    await supabase.rpc('log_admin_action', {
      _action: 'ban_account',
      _target_type: 'profile',
      _target_id: ownerId,
    });
    toast.success('Conta banida');
    setConfirmBan(false);
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="text-muted-foreground hover:text-foreground p-1" aria-label="Mais ações">
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          {!isOwner && (
            <DropdownMenuItem onClick={() => setShowReport(true)}>
              <Flag className="w-4 h-4 mr-2" /> Denunciar
            </DropdownMenuItem>
          )}
          {(isOwner || (isStaff && targetType !== 'profile')) && (
            <DropdownMenuItem onClick={() => setConfirmDelete(true)} className="text-destructive focus:text-destructive">
              <Trash2 className="w-4 h-4 mr-2" /> Excluir {targetType === 'post' ? 'post' : 'comentário'}
            </DropdownMenuItem>
          )}
          {isStaff && !isOwner && targetType === 'profile' && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleSuspendPosting}>
                <UserMinus className="w-4 h-4 mr-2" /> Impedir de postar
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setConfirmBan(true)} className="text-destructive focus:text-destructive">
                <Ban className="w-4 h-4 mr-2" /> Banir conta
              </DropdownMenuItem>
            </>
          )}
          {isStaff && !isOwner && targetType !== 'profile' && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleSuspendPosting}>
                <ShieldAlert className="w-4 h-4 mr-2" /> Suspender autor
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <ReportDialog
        open={showReport}
        onClose={() => setShowReport(false)}
        targetType={targetType}
        targetId={targetId}
        targetLabel={targetLabel}
      />

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {targetType === 'post' ? 'post' : 'comentário'}?</AlertDialogTitle>
            <AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmBan} onOpenChange={setConfirmBan}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Banir esta conta?</AlertDialogTitle>
            <AlertDialogDescription>
              O usuário não poderá mais acessar a conta. Você poderá desfazer no painel administrativo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleBanAccount} className="bg-destructive hover:bg-destructive/90">Banir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default EntityMenu;

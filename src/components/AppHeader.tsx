import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, ArrowLeft } from 'lucide-react';
import { useNotifications } from '@/contexts/NotificationContext';
import logo from '@/assets/safework-logo.png';

interface AppHeaderProps {
  title?: string;
  showLogo?: boolean;
  showBack?: boolean;
  rightSlot?: React.ReactNode;
}

const AppHeader: React.FC<AppHeaderProps> = ({ title, showLogo, showBack, rightSlot }) => {
  const navigate = useNavigate();
  const { unreadCount } = useNotifications();

  return (
    <header className="sticky top-0 bg-card/85 backdrop-blur-lg border-b border-border z-40 px-4 h-14 flex items-center justify-between">
      <div className="flex items-center gap-3 min-w-0">
        {showBack && (
          <button onClick={() => navigate(-1)} className="text-muted-foreground hover:text-foreground" aria-label="Voltar">
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}
        {showLogo && (
          <div className="flex items-center gap-2">
            <img src={logo} alt="SafeWork" width={28} height={28} className="w-7 h-7 rounded-md" loading="lazy" />
            <h1 className="font-display font-bold text-foreground">
              Safe<span className="text-primary">Work</span>
            </h1>
          </div>
        )}
        {title && !showLogo && (
          <h1 className="font-display font-semibold text-foreground truncate">{title}</h1>
        )}
      </div>
      <div className="flex items-center gap-2">
        {rightSlot}
        <button
          onClick={() => navigate('/notifications')}
          className="relative text-muted-foreground hover:text-foreground p-1.5"
          aria-label="Notificações"
        >
          <Bell className="w-5 h-5" />
          {unreadCount > 0 && (
            <span className="absolute top-0 right-0 min-w-[16px] h-4 px-1 bg-destructive text-destructive-foreground text-[10px] font-bold rounded-full flex items-center justify-center">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
};

export default AppHeader;

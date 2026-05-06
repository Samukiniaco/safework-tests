import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Home, Search, PlusCircle, FileText, User } from 'lucide-react';

const BottomNav = () => {
  const location = useLocation();

  const items = [
    { to: '/feed', icon: Home, label: 'Início' },
    { to: '/search', icon: Search, label: 'Buscar' },
    { to: '/create', icon: PlusCircle, label: 'Postar', highlight: true },
    { to: '/plans', icon: FileText, label: 'Planos' },
    { to: '/profile', icon: User, label: 'Perfil' },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-card/95 backdrop-blur border-t border-border z-50 safe-area-bottom">
      <div className="flex items-center justify-around h-14 max-w-lg mx-auto">
        {items.map((item) => {
          const active = location.pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 relative transition-colors ${
                active ? 'text-primary' : 'text-muted-foreground hover:text-primary/80'
              }`}
            >
              {active && !item.highlight && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-primary" />
              )}
              <item.icon
                className={`${item.highlight ? 'w-7 h-7 -mt-1 text-primary drop-shadow-[0_2px_6px_hsl(var(--primary)/0.45)]' : 'w-5 h-5'}`}
              />
              <span className="text-[10px] font-medium">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};

export default BottomNav;

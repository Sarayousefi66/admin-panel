
import {
  LayoutDashboard,
  MessageSquare,
  Package,
  ShieldCheck,
  Users,
} from 'lucide-react';

export const navigation = [
  {
    labelKey: 'dashboard',
    href: '/',
    icon: LayoutDashboard,
    permission: 'dashboard.view',
  },
  {
    labelKey: 'aiChat',
    href: '/chat',
    icon: MessageSquare,
    permission: 'dashboard.view',
  },
  {
    labelKey: 'products',
    href: '/products',
    icon: Package,
    permission: 'products.view',
  },
  {
    labelKey: 'users',
    href: '/users',
    icon: Users,
    permission: 'users.view',
  },
  {
    labelKey: 'roles',
    href: '/roles',
    icon: ShieldCheck,
    permission: 'roles.view',
  },
] as const;

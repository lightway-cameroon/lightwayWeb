import { Component, computed, inject } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { toSignal } from '@angular/core/rxjs-interop';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideChartPie,
  lucideChevronDown,
  lucideChevronsUpDown,
  lucideLogOut,
  lucideMap,
  lucideMoon,
  lucideSun,
} from '@ng-icons/lucide';
import { HlmAvatarImports } from '@spartan-ng/helm/avatar';
import {
  HlmBreadcrumb,
  HlmBreadcrumbItem,
  HlmBreadcrumbLink,
  HlmBreadcrumbList,
  HlmBreadcrumbPage,
  HlmBreadcrumbSeparator,
} from '@spartan-ng/helm/breadcrumb';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import {
  HlmSidebar,
  HlmSidebarContent,
  HlmSidebarFooter,
  HlmSidebarGroup,
  HlmSidebarGroupContent,
  HlmSidebarGroupLabel,
  HlmSidebarInset,
  HlmSidebarMenu,
  HlmSidebarMenuButton,
  HlmSidebarMenuItem,
  HlmSidebarTrigger,
  HlmSidebarWrapper,
} from '@spartan-ng/helm/sidebar';

import { ThemeService } from '../../core/theme/theme.service';
import { UsersService } from '../../features/dashboard/services/users.service';
import { AuthServiceSession } from '../../core/auth/auth-session.service';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-sidebar',
  host: { class: 'block w-full' },
  styleUrl: './sidebar.component.css',
  templateUrl: './sidebar.component.html',
  imports: [
    RouterLink,
    RouterOutlet,
    NgIcon,
    HlmAvatarImports,
    HlmButtonImports,
    HlmDropdownMenuImports,
    HlmSidebar,
    HlmSidebarContent,
    HlmSidebarFooter,
    HlmSidebarGroup,
    HlmSidebarGroupContent,
    HlmSidebarGroupLabel,
    HlmSidebarInset,
    HlmSidebarMenu,
    HlmSidebarMenuButton,
    HlmSidebarMenuItem,
    HlmSidebarTrigger,
    HlmSidebarWrapper,
    HlmBreadcrumb,
    HlmBreadcrumbItem,
    HlmBreadcrumbLink,
    HlmBreadcrumbPage,
    HlmBreadcrumbSeparator,
    HlmBreadcrumbList,
  ],
  providers: [
    provideIcons({
      lucideChartPie,
      lucideChevronDown,
      lucideChevronsUpDown,
      lucideLogOut,
      lucideMap,
      lucideMoon,
      lucideSun,
    }),
  ],
})
export class SidebarComponent {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly session = inject(AuthServiceSession);
  private readonly usersService = inject(UsersService);

  protected readonly theme = inject(ThemeService);

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  protected readonly activePageLabel = computed(() =>
    this.currentUrl().startsWith('/roads') ? 'Routes et limites' : 'Utilisateurs',
  );

  protected readonly currentUser = computed(() => {
    const base = this.session.currentUser();
    const matched = this.usersService
      .users()
      .find(
        (u) =>
          (base.id && u.id === base.id) ||
          (base.email && u.email.toLowerCase() === base.email.toLowerCase()),
      );

    if (!matched) return base;

    const parts = matched.name.split(' ').filter(Boolean);
    const initials =
      parts.length >= 2
        ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
        : matched.name.slice(0, 2).toUpperCase();

    return {
      id: matched.id,
      name: matched.name,
      email: matched.email,
      initials,
    };
  });

  protected readonly _links = [
    { name: 'Dashboard', url: '/dashboard', icon: 'lucideChartPie' },
    { name: 'Routes & limites', url: '/roads', icon: 'lucideMap' },
  ];

  protected logout(): void {
    this.auth.logout('/login');
  }
}

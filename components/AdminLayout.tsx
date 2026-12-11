'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, usePathname } from 'next/navigation';
import { ToastProvider } from './Toast';
import styles from './AdminLayout.module.css';

interface AdminLayoutProps {
  children: React.ReactNode;
}

type AdminRole = 'super_admin' | 'curriculum_ai_admin' | 'support_community_admin';

const navItems = [
  { name: 'Ringkasan', href: '/admin', roles: ['super_admin', 'curriculum_ai_admin', 'support_community_admin'] },
  { name: 'Kursus', href: '/admin/courses', roles: ['super_admin', 'curriculum_ai_admin'] },
  { name: 'Metadata Kursus', href: '/admin/metadata', roles: ['super_admin', 'curriculum_ai_admin'] },
  { name: 'Kurikulum', href: '/admin/curriculum', roles: ['super_admin', 'curriculum_ai_admin'] },
  { name: 'Game Builder', href: '/admin/game-builder', roles: ['super_admin', 'curriculum_ai_admin'] },
];

export default function AdminLayout({ children }: AdminLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isAuthed, setIsAuthed] = useState<boolean | null>(null);
  const [adminRole, setAdminRole] = useState<AdminRole | null>(null);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    async function check() {
      try {
        const res = await fetch('/api/auth/me');
        const data = await res.json();
        setIsAuthed(res.ok);
        if (res.ok) setAdminRole(data.user.role);
      } catch {
        setIsAuthed(false);
      }
    }
    check();
  }, []);

  useEffect(() => {
    if (isAuthed === false) router.push('/admin/login');
  }, [isAuthed, router]);

  if (isAuthed === false) return null;
  if (isAuthed === null) return <div className={styles.page}>Memuat...</div>;

  const isActive = (href: string) => (
    href === '/admin' ? pathname === href : pathname === href || pathname.startsWith(`${href}/`)
  );
  const visibleNavItems = navItems.filter((item) => adminRole && (item.roles as AdminRole[]).includes(adminRole));

  return (
    <ToastProvider>
      <div className={styles.page}>
        <nav className={`${styles.sidebar} ${sidebarOpen ? styles.open : ''}`} aria-label="Navigasi admin">
          <div className={styles.brand}>
            <Link href="/" className={styles.brandLink} aria-label="RuangKelas, beranda">
              <Image src="/logo.webp" alt="Logo" className={styles.logo} width={34} height={34} />
              <span className={styles.brandName}>ruangkelas<span>.</span></span>
            </Link>
            <span className={styles.adminLabel}>ADMIN</span>
          </div>
          <ul className={styles.navList}>
            {visibleNavItems.map((item) => (
              <li key={item.name}>
                <Link
                  href={item.href}
                  className={`${styles.navLink} ${isActive(item.href) ? styles.active : ''}`}
                  onClick={() => setSidebarOpen(false)}
                >
                  <span className={styles.navText}>{item.name}</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className={styles.sidebarFooter}>
            <button onClick={() => router.push('/')} className={styles.logoutBtn}>Lihat situs</button>
            <button onClick={() => fetch('/api/auth/logout', { method: 'POST' }).then(() => router.push('/admin/login'))} className={styles.logoutBtn}>Keluar</button>
          </div>
        </nav>

        <button className={styles.mobileToggle} onClick={() => setSidebarOpen(!sidebarOpen)} aria-label={sidebarOpen ? 'Tutup menu' : 'Buka menu'} aria-expanded={sidebarOpen}>
          <span aria-hidden="true">{sidebarOpen ? '×' : '☰'}</span>
        </button>

        {sidebarOpen && (
          <button className={styles.backdrop} onClick={() => setSidebarOpen(false)} aria-label="Tutup menu admin" />
        )}

        <main className={styles.main}>
          <div className={styles.content}>{children}</div>
        </main>
      </div>
    </ToastProvider>
  );
}

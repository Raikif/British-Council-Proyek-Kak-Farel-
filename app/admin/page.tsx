import type { Metadata } from 'next';
import AdminLayout from '@/components/AdminLayout';
import { getAdminDashboardData } from '@/lib/course-data';
import { getCurrentAdminUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { DashboardOverview } from './DashboardOverview';

export const metadata: Metadata = {
  title: 'Dashboard Admin | KFC Learn',
  description: 'Kelola konten kursus dan pantau analitik',
};

export default async function AdminPage() {
  try {
    await getCurrentAdminUser();
  } catch {
    redirect('/admin/login');
  }
  let data;
  try {
    data = await getAdminDashboardData();
  } catch {
    return (
      <AdminLayout>
        <main role="alert" style={{ padding: '2rem 0' }}>
          <h1>Dashboard belum dapat dimuat</h1>
          <p>Periksa koneksi Supabase, lalu muat ulang halaman.</p>
        </main>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <DashboardOverview data={data} />
    </AdminLayout>
  );
}

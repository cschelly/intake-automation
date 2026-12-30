import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { validSession } from '../../src/auth.mjs';
import Dashboard from './dashboard';
export const dynamic = 'force-dynamic';
export default async function Owner() {
  if (!validSession((await cookies()).get('owner_session')?.value)) redirect('/owner/login');
  return <Dashboard />;
}

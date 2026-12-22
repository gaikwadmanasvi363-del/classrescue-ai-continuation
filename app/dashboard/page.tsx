import type { Metadata } from 'next'
import { Dashboard } from '@/components/control-room/dashboard'

export const metadata: Metadata = { title: 'Flight Control Room' }

export default function DashboardPage() {
  return <Dashboard />
}

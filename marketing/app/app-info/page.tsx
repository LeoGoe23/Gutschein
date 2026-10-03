import type { Metadata } from 'next';
import AppInfoContent from './AppInfoContent';

export const metadata: Metadata = {
  alternates: { canonical: '/app-info' },
  title: 'App Info',
};

export default function AppInfoPage() {
  return <AppInfoContent />;
}

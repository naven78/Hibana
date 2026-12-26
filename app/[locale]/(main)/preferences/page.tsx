import { Suspense } from 'react';
import { Settings } from '@/features/Preferences';
export const metadata = {title:'Settings'};
export default function Page(){return <Suspense fallback={null}><Settings /></Suspense>}

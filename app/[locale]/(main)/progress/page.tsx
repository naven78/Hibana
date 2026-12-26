import { Suspense } from 'react';
import { ProgressTabs } from '@/features/Progress';
export const metadata = {title:'Progress'};
export default function Page(){return <Suspense fallback={null}><ProgressTabs /></Suspense>}

import { Suspense } from 'react';
import { KanaMenu } from '@/widgets';
export const metadata = {title:'Kana'};
export default function Page(){return <Suspense fallback={null}><KanaMenu /></Suspense>}

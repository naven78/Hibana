import { Suspense } from 'react';
import { KanjiMenu } from '@/widgets';
export const metadata = {title:'Kanji'};
export default function Page(){return <Suspense fallback={null}><KanjiMenu /></Suspense>}

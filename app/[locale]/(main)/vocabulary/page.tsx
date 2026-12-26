import { Suspense } from 'react';
import { VocabMenu } from '@/widgets';
export const metadata = {title:'Vocab'};
export default function Page(){return <Suspense fallback={null}><VocabMenu /></Suspense>}

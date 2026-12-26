'use client';
import {useState} from 'react';
import { Link } from '@/core/i18n/routing';
import {SlidersHorizontal, Paintbrush,Volume2,Save} from 'lucide-react';
import Fonts from '../display/Fonts';
import Effects from '../display/Effects';
import Backup from './Backup';
import Behavior from './Behavior';
import {useThemePreferences} from '@/features/Preferences/facade';
import {useDisplayLanguage} from '@/shared/hooks/generic/useDisplayLanguage';
const tabs=[['Học tập','Study',SlidersHorizontal],['Hiển thị','Display',Paintbrush],['Hiệu ứng','Effects',Volume2],['Sao lưu','Backup',Save]] as const;
export default function Settings(){
 const [tab,setTab]=useState(0),vi=useDisplayLanguage()==='vi';
 const {theme,setTheme}=useThemePreferences();
 return <section><nav className="hb-tabstrip">{tabs.map(([v,e,Icon],i)=><button key={v} aria-pressed={tab===i} onClick={()=>setTab(i)}><Icon size={18}/>{vi?v:e}</button>)}</nav>
 <div className="prefs-panel">{tab===0?<Behavior useNewIconDesign={false}/>:tab===1?<><div className="rank mb-4"><div>{(['light','dark'] as const).map(t=><button key={t} aria-pressed={t==='light'?theme===t:theme!=='light'} onClick={()=>setTheme(t)}>{t==='light'?(vi?'Ban ngày':'Day'):(vi?'Ban đêm':'Night')}</button>)}</div></div><Fonts useNewIconDesign={false}/></>:tab===2?<Effects useNewIconDesign={false}/>:<Backup/>}</div><div className="prefs-panel mt-4"><Link href="/credits" className="text-sm underline">{vi ? "Ghi công và giấy phép" : "Credits and license"}</Link></div></section>
}
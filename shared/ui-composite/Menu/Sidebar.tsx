'use client';
import { Link,usePathname } from '@/core/i18n/routing';
import { useDisplayLanguage, setDisplayLanguage } from '@/shared/hooks/generic/useDisplayLanguage';
import { House, BookOpen, ChartColumn, Settings2, PenTool, Languages, Sun, Moon } from 'lucide-react';
import { useThemePreferences } from '@/features/Preferences';
const items=[['/','Hôm nay','Today',House],['/kana','Kana','Kana',Languages],['/vocabulary','Từ vựng','Words',BookOpen],['/kanji','Hán tự','Kanji',PenTool],['/progress','Tiến độ','Progress',ChartColumn]] as const;
export default function Sidebar(){
 const path=usePathname(),vi=useDisplayLanguage()==='vi', {theme,setTheme}=useThemePreferences();
 const light=theme==='light';
 return <header className="orbit" translate="no">
   <Link className="brand" href="/"><img src="/hibana.svg" alt="" width="32" height="32"/>Hibana</Link>
   <nav>{items.map(([url,v,e,Icon])=><Link key={url} href={url} aria-current={path===url||path.startsWith(url+'/')?'page':undefined}><Icon size={17}/>{vi?v:e}</Link>)}</nav>
   <aside><button aria-label={vi?'English':'Tiếng Việt'} onClick={()=>setDisplayLanguage(vi?'en':'vi')}>{vi?'EN':'VI'}</button><button aria-label={vi?'Đổi màu':'Theme'} onClick={()=>setTheme(light?'dark':'light')}>{light?<Moon size={18}/>:<Sun size={18}/>}</button><Link aria-label={vi?'Cài đặt':'Settings'} href="/preferences"><Settings2 size={19}/></Link></aside>
 </header>
}
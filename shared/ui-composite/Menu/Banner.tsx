'use client';
import {usePathname} from '@/core/i18n/routing';
import {useDisplayLanguage} from '@/shared/hooks/generic/useDisplayLanguage';
const names:Record<string,string[]>={kana:['Bảng chữ Kana','Kana','かな'],kanji:['Hán tự','Kanji','漢字'],vocabulary:['Từ vựng','Vocabulary','言葉'],progress:['Tiến độ','Progress','記録'],preferences:['Cài đặt','Settings','設定']};
export default function Banner(){
 const vi=useDisplayLanguage()==='vi',key=usePathname().split('/')[1],item=names[key];
 if(!item)return null;
 return <header className="chapter" translate="no"><h1>{item[vi?0:1]}</h1><span lang="ja">{item[2]}</span></header>
}
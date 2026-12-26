'use client';
import Sidebar from '@/shared/ui-composite/Menu/Sidebar';
import Banner from '@/shared/ui-composite/Menu/Banner';
export default function SidebarLayout({children,showBanner=true,className=''}:{children:React.ReactNode;showBanner?:boolean;className?:string}){
 return <div className="sky"><Sidebar/><div className={'studio '+className}>{showBanner&&<Banner/>}{children}</div></div>
}
import './globals.css';
import '@fortawesome/fontawesome-svg-core/styles.css';
export const metadata={title:{default:'Hibana',template:'%s · Hibana'},icons:{icon:'/hibana.svg'},manifest:'/manifest.json'};
export const viewport={width:'device-width',initialScale:1,themeColor:'#181933'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="vi" suppressHydrationWarning><body>{children}</body></html>}

import PostWrapper from '@/shared/ui-composite/layout/PostWrapper';

export default function Credits() {
 const credits = "# Ghi công / Credits\n\nHibana is a modified Japanese-learning application. The original project is KanaDojo (LingDojo and contributors), distributed under GNU AGPL-3.0. Hibana is not affiliated with or endorsed by the original project.\n\n[Giấy phép / License](https://github.com/naven78/Hibana/blob/main/LICENSE.md) · [Ghi công nguồn / Third-party notices](https://github.com/naven78/Hibana/blob/main/NOTICE.md) · [Dictionary data licenses](/dictionary-notices.txt) · [Mã nguồn Hibana](https://github.com/naven78/Hibana)";
 return <section className="prefs-panel"><PostWrapper textContent={credits} /></section>;
}

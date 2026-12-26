'use client';



import { Link } from '@/core/i18n/routing';



interface LegalLayoutProps {
  children: React.ReactNode;
  icon?: React.ReactNode;
  title?: string;
  lastUpdated?: string;
}

const LegalLayout = ({
  children,
  icon,
  title,
  lastUpdated,
}: LegalLayoutProps) => {


  return (
    <div className='min-h-dvh bg-(--background-color)'>
      <div className="hb-reader">
        <Link href="/" className="hb-brand py-6"><img src="/hibana.svg" alt="" width="35" height="35"/>Hibana</Link>
        <article>
          {icon && title && (
            <div className='mb-2'>
              <div className='mb-3 flex items-center gap-3'>
                <span className='motion-safe:animate-float inline-flex h-12 w-12 items-center justify-center rounded-2xl border-b-8 border-(--secondary-color-accent) bg-(--secondary-color) text-(--background-color) [animation-delay:200ms]'>
                  {icon}
                </span>
                <h1 className='text-5xl font-bold text-(--main-color)'>
                  {title}
                </h1>
              </div>
              {lastUpdated && (
                <p className='text-sm text-(--secondary-color)/70'>
                  Last Updated: {lastUpdated}
                </p>
              )}
            </div>
          )}
          {children}
        </article>
      </div>
    </div>
  );
};

export default LegalLayout;

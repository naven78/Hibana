import Script from 'next/script';

interface StructuredDataProps {
  // Accept schema-dts types and other JSON-LD shapes without forcing index signatures.
  data: unknown;
}

export function StructuredData({ data }: StructuredDataProps) {
  return (
    <Script
      id='structured-data'
      type='application/ld+json'
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

// Comprehensive Schema Graph for Hibana
export const hibanaSchema = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': 'http://127.0.0.1:3000/#organization',
      name: 'Hibana',
      url: 'http://127.0.0.1:3000',
      logo: 'http://127.0.0.1:3000/hibana.svg',
      description:
        'An aesthetic, minimalist platform for learning Japanese Hiragana, Katakana, Kanji, and Vocabulary',
      sameAs: ['https://github.com/naven78/Hibana'],
    },
    {
      '@type': 'WebSite',
      '@id': 'http://127.0.0.1:3000/#website',
      url: 'http://127.0.0.1:3000',
      name: 'Hibana',
      description:
        'Master Japanese with Hibana - Learn Hiragana, Katakana, Kanji, and Vocabulary',
      publisher: { '@id': 'http://127.0.0.1:3000/#organization' },
      inLanguage: ['en', 'es'],
      potentialAction: {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: 'http://127.0.0.1:3000/?q={search_term_string}',
        },
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@type': 'WebApplication',
      '@id': 'http://127.0.0.1:3000/#webapp',
      name: 'Hibana',
      alternateName: 'Hibana',
      url: 'http://127.0.0.1:3000',
      applicationCategory: 'EducationalApplication',
      applicationSubCategory: 'Language Learning',
      operatingSystem: 'Any',
      browserRequirements:
        'Requires JavaScript. Works with Chrome, Firefox, Safari, Edge.',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
        availability: 'https://schema.org/InStock',
      },
      description:
        'Interactive Japanese learning platform with Hiragana, Katakana, Kanji, and Vocabulary training',
      featureList: [
        'Learn Hiragana and Katakana',
        'Practice Kanji by JLPT level',
        'Build Japanese vocabulary',
        'Interactive games and quizzes',
        'Progress tracking',
        '100+ customizable themes',
        'Multiple training modes',
        'Blitz and Gauntlet challenges',
        'No account required',
        'Works offline with progress saved locally',
      ],
      inLanguage: ['en', 'es'],
      availableLanguage: ['English', 'Spanish'],
      isAccessibleForFree: true,
      audience: {
        '@type': 'EducationalAudience',
        educationalRole: 'Student',
      },
    },
    {
      '@type': 'EducationalOrganization',
      '@id': 'http://127.0.0.1:3000/#educational',
      name: 'Hibana',
      url: 'http://127.0.0.1:3000',
      description: 'Interactive Japanese language learning platform',
      educationalCredentialAwarded: 'Japanese Language Proficiency',
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: 'Japanese Learning Courses',
        itemListElement: [
          {
            '@type': 'Course',
            name: 'Hiragana & Katakana Learning',
            description: 'Master Japanese Hiragana and Katakana syllabaries',
            provider: {
              '@type': 'Organization',
              name: 'Hibana',
            },
          },
          {
            '@type': 'Course',
            name: 'Kanji Learning by JLPT Level',
            description:
              'Learn essential Kanji characters organized by JLPT levels',
            provider: {
              '@type': 'Organization',
              name: 'Hibana',
            },
          },
          {
            '@type': 'Course',
            name: 'Japanese Vocabulary Building',
            description: 'Build Japanese vocabulary organized by JLPT levels',
            provider: {
              '@type': 'Organization',
              name: 'Hibana',
            },
          },
        ],
      },
    },
    {
      '@type': 'FAQPage',
      '@id': 'http://127.0.0.1:3000/#faq',
      mainEntity: [
        {
          '@type': 'Question',
          name: 'What is Hibana?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Hibana is a free, aesthetic Japanese learning platform that helps you master Hiragana, Katakana, Kanji, and Vocabulary through interactive games and exercises. It features 100+ customizable themes, progress tracking, and training modes designed to make learning Japanese enjoyable and effective.',
          },
        },
        {
          '@type': 'Question',
          name: 'Is Hibana completely free?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Yes! Hibana is completely free to use with no hidden costs, subscriptions, or premium features. All learning content, games, themes, and features are available to everyone at no charge.',
          },
        },
        {
          '@type': 'Question',
          name: 'What can I learn on Hibana?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'You can learn all fundamental Japanese writing systems: Hiragana (basic, dakuon, yoon), Katakana (basic, dakuon, yoon, foreign sounds), Kanji organized by JLPT levels (N5-N1), and Japanese Vocabulary also organized by JLPT levels with thousands of words and example sentences.',
          },
        },
        {
          '@type': 'Question',
          name: 'Do I need to create an account?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'No account is required! Hibana stores all your progress locally in your browser, so you can start learning immediately without signing up. Your progress and preferences are automatically saved as you use the platform.',
          },
        },
        {
          '@type': 'Question',
          name: 'What are the different training modes?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Hibana offers multiple training modes: Pick Mode (multiple choice recognition), Reverse-Pick (reverse multiple choice), Input Mode (text input practice), Reverse-Input (reverse text input), Blitz Mode (speed tests), and Gauntlet Mode (comprehensive mastery challenges).',
          },
        },
        {
          '@type': 'Question',
          name: 'How does progress tracking work?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Hibana automatically tracks your learning statistics including correct answers, speed, accuracy, and mastery levels for each character or word. All progress is stored locally in your browser and displayed in detailed charts and statistics on the Progress page.',
          },
        },
        {
          '@type': 'Question',
          name: 'Can I use Hibana on mobile devices?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Yes! Hibana is fully responsive and works seamlessly on mobile phones, tablets, and desktop computers. The interface adapts to your screen size for an optimal learning experience on any device.',
          },
        },
        {
          '@type': 'Question',
          name: 'Is Hibana suitable for JLPT preparation?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Absolutely! Hibana organizes Kanji and Vocabulary content by JLPT levels (N5, N4, N3, N2, N1), making it an excellent supplementary tool for JLPT exam preparation. Practice characters and words specific to your target JLPT level.',
          },
        },
      ],
    },
  ],
};

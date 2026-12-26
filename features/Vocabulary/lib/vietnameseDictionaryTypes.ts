export interface VietnameseLookup {
  title: string;
  entries: {
    term: string;
    reading: string;
    tags: string;
    definitions: string[];
  }[];
}

export function firstVietnameseMeaning(result: VietnameseLookup): string | undefined {
  const definition = result.entries[0]?.definitions[0];
  if (!definition) return undefined;
  return (definition.match(/^\s*1[.)]\s*([^\n]+)/m)?.[1] ?? definition.split('\n')[0]).trim();
}

'use client';

import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';

type QueryResult<T> = { value: T } | { error: unknown };

export function useLiveQuery<T>(query: () => T | Promise<T>): T | undefined {
  const [result, setResult] = useState<QueryResult<T>>();

  useEffect(() => {
    let active = true;
    const subscription = liveQuery(query).subscribe({
      next(value) {
        if (active) setResult({ value });
      },
      error(error: unknown) {
        if (active) setResult({ error });
      },
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [query]);

  if (result && 'error' in result) throw result.error;
  return result?.value;
}

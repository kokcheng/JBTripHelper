import { useEffect, useState } from 'react';
import type { TabId } from '../types/trip';

const VALID_TABS: TabId[] = ['today', 'plan', 'places', 'money', 'checklist'];

function parseTabFromHash(): TabId {
  if (typeof window === 'undefined') return 'today';
  const cleaned = window.location.hash.replace(/^#\/?/, '').split('?')[0]?.toLowerCase() ?? '';
  return VALID_TABS.includes(cleaned as TabId) ? (cleaned as TabId) : 'today';
}

export function useHashTab(): [TabId, (next: TabId) => void] {
  const [activeTab, setActiveTab] = useState<TabId>(() => parseTabFromHash());

  useEffect(() => {
    const onHashChange = () => setActiveTab(parseTabFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = (next: TabId) => {
    setActiveTab(next);
    const targetHash = `#/${next}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
  };

  return [activeTab, navigate];
}

/// <reference types="vite/client" />
/**
 * @atlas
 * @kind config
 * @partOf primitive:ui
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useApplySpaceThemeCssVariables } from '@template/ui/hooks/useApplySpaceThemeCssVariables';
import { useApplyThemeClassToDocument } from '@template/ui/hooks/useApplyThemeClassToDocument';
import { registerBundledIconCollections } from '@template/ui/lib/icons/registerBundledIconCollections';
import { type ReactNode, useEffect, useState } from 'react';
import '@template/shared/styles/theme.css';

registerBundledIconCollections();

const lightSpace = { primary: '262 72% 46%' };
const darkSpace = { primary: '262 90% 82%' };

const Preview = ({ children, dark }: { children: ReactNode; dark: boolean }) => {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  const [branded, setBranded] = useState(false);
  const space = dark ? darkSpace : lightSpace;
  useEffect(() => {
    const root = document.documentElement;
    const wasDark = root.classList.contains('dark');
    const primary = root.style.getPropertyValue('--space-primary');
    return () => {
      client.clear();
      root.classList.toggle('dark', wasDark);
      root.style.setProperty('--space-primary', primary);
    };
  }, [client]);
  useApplyThemeClassToDocument(dark ? 'dark' : 'light');
  useApplySpaceThemeCssVariables(branded ? space : null);
  return (
    <QueryClientProvider client={client}>
      <div className="bg-background text-foreground">
        <label className="flex items-center gap-2 border-b p-4 text-sm">
          <input
            type="checkbox"
            checked={branded}
            onChange={(event) => setBranded(event.target.checked)}
          />
          Preview space theme
        </label>
        {children}
      </div>
    </QueryClientProvider>
  );
};

type PreviewProps = { children: ReactNode; globalState: { story: string; theme: string } };

export const Provider = ({ children, globalState }: PreviewProps) => (
  <Preview key={globalState.story} dark={globalState.theme === 'dark'}>
    {children}
  </Preview>
);

import { createContext, useCallback, useContext, useState } from 'react';
import type { MediaAsset, Post } from '@/types/post';
import { ComposerDialog } from './ComposerDialog';

export interface ComposerOptions {
  /** Edit an existing draft or scheduled post. */
  post?: Post;
  /** Pre-select this date/time (e.g. clicking an empty queue slot). */
  scheduledAt?: Date;
  /** Pre-fill a new post (from an idea, a template or a feed article). */
  initialCaption?: string;
  initialMedia?: MediaAsset;
  initialTagIds?: string[];
  /** Called once the post is saved (draft, queued or published). */
  onSaved?: (postId: string) => void;
}

interface ComposerContextValue {
  openComposer: (options?: ComposerOptions) => void;
}

const ComposerContext = createContext<ComposerContextValue | null>(null);

export function ComposerProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{ open: boolean; options: ComposerOptions; key: number }>({
    open: false,
    options: {},
    key: 0,
  });

  const openComposer = useCallback((options: ComposerOptions = {}) => {
    // A new key remounts the dialog so every opening starts from a clean form.
    setState((s) => ({ open: true, options, key: s.key + 1 }));
  }, []);

  return (
    <ComposerContext.Provider value={{ openComposer }}>
      {children}
      <ComposerDialog
        key={state.key}
        open={state.open}
        options={state.options}
        onOpenChange={(open) => setState((s) => ({ ...s, open }))}
      />
    </ComposerContext.Provider>
  );
}

export function useComposer() {
  const ctx = useContext(ComposerContext);
  if (!ctx) throw new Error('useComposer must be used inside ComposerProvider');
  return ctx;
}

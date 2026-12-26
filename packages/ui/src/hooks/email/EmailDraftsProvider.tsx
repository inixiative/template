/**
 * @atlas
 * @kind component, componentShell
 * @partOf feature:email
 * @uses primitive:ui, primitive:authz
 */
import { normalizeEmail } from '@template/shared/utils/normalizeEmail';
import type { EmailTemplateEditorProps } from '@template/ui/hooks/email/useEmailTemplateEditor';
import type { emailTemplateQueries } from '@template/ui/lib/email/emailTemplateQueries';
import { hydrateOwnedRecordForPermissions } from '@template/ui/lib/hydrateRecordForPermissions';
import { useAppStore } from '@template/ui/store';
import { makeEditorDrafts } from '@template/ui/store/editors/makeEditorDrafts';
import { makeEmailDrafts } from '@template/ui/store/editors/makeEmailDrafts';
import { createContext, type ReactNode, useId, useLayoutEffect, useState } from 'react';

type Drafts = EmailTemplateEditorProps['drafts'];
type Owner = ReturnType<typeof emailTemplateQueries>['owner'];
type Samples = ReturnType<
  typeof makeEditorDrafts<{ values: Record<string, string>; scope: string }>
>;
type Session = {
  identity: string | null;
  revision: number;
  key: string;
  owners: Map<string, { owner: Owner; drafts: Drafts; samples: Samples }>;
};

export const EmailDraftsContext = createContext<Session | null>(null);

export const EmailDraftsProvider = ({ children }: { children: ReactNode }) => {
  const auth = useAppStore((state) => state.auth);
  const permissions = useAppStore((state) => state.permissions);
  const userId = auth.user?.id;
  const current =
    userId &&
    permissions.permix.getActor()?.record.id === userId &&
    (auth.spoofUserEmail
      ? Boolean(auth.spoofingUserEmail) &&
        normalizeEmail(auth.spoofUserEmail) === normalizeEmail(auth.user?.email ?? '')
      : !auth.spoofingUserEmail);

  const identity = current
    ? JSON.stringify([userId, auth.spoofUserEmail, auth.spoofingUserEmail])
    : null;
  const provider = useId();
  const startSession = (revision: number): Session => ({
    identity,
    revision,
    key: `${provider}:${revision}`,
    owners: new Map(),
  });
  const [session, setSession] = useState(() => startSession(0));
  if (session.identity !== identity) setSession(startSession(session.revision + 1));

  useLayoutEffect(
    () => () => {
      for (const { drafts, samples } of session.owners.values()) {
        drafts.reset();
        samples.reset();
      }
    },
    [session],
  );

  useLayoutEffect(() => {
    for (const [key, { owner, drafts, samples }] of session.owners) {
      const target = hydrateOwnedRecordForPermissions({ id: '', ...owner }, auth);
      if (
        permissions.check('emailTemplate', target, 'create') &&
        permissions.check('emailTemplate', target, 'manage')
      )
        continue;
      drafts.reset();
      samples.reset();
      session.owners.delete(key);
    }
  }, [session, auth, permissions]);

  return (
    <EmailDraftsContext.Provider value={current ? session : null}>
      {children}
    </EmailDraftsContext.Provider>
  );
};

export const draftsForOwner = (session: Session, owner: Owner) => {
  const key = JSON.stringify(owner);
  const existing = session.owners.get(key);
  if (existing) return existing;
  const drafts = makeEmailDrafts();
  const samples: Samples = makeEditorDrafts();
  const entry = { owner, drafts, samples };
  session.owners.set(key, entry);
  return entry;
};

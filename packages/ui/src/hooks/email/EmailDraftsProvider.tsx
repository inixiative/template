/**
 * @atlas
 * @kind component, componentShell
 * @partOf feature:email
 * @uses primitive:ui, primitive:authz
 */
import { normalizeEmail } from '@template/shared/utils/normalizeEmail';
import type {
  EmailTemplateEditorProps,
  EmailTemplateFields,
} from '@template/ui/hooks/email/useEmailTemplateEditor';
import type { emailTemplateQueries } from '@template/ui/lib/email/emailTemplateQueries';
import { hydrateOwnedRecordForPermissions } from '@template/ui/lib/hydrateRecordForPermissions';
import { useAppStore } from '@template/ui/store';
import { makeEditorDrafts } from '@template/ui/store/editors/makeEditorDrafts';
import { createContext, type ReactNode, useLayoutEffect, useMemo } from 'react';

type Drafts = EmailTemplateEditorProps['drafts'];
type Owner = ReturnType<typeof emailTemplateQueries>['owner'];
type Session = { key: string; owners: Map<string, { owner: Owner; drafts: Drafts }> };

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
  const session = useMemo<Session | null>(
    () => (identity ? { key: crypto.randomUUID(), owners: new Map() } : null),
    [identity],
  );
  useLayoutEffect(
    () => () => {
      if (!session) return;
      for (const { drafts } of session.owners.values()) drafts.reset();
    },
    [session],
  );

  useLayoutEffect(() => {
    if (!session) return;
    for (const [key, { owner, drafts }] of session.owners) {
      const target = hydrateOwnedRecordForPermissions({ id: '', ...owner }, auth);
      if (
        permissions.check('emailTemplate', target, 'create') &&
        permissions.check('emailTemplate', target, 'manage')
      )
        continue;
      drafts.reset();
      session.owners.delete(key);
    }
  }, [session, auth, permissions]);

  return <EmailDraftsContext.Provider value={session}>{children}</EmailDraftsContext.Provider>;
};

export const draftsForOwner = (session: Session, owner: Owner) => {
  const key = JSON.stringify(owner);
  const existing = session.owners.get(key);
  if (existing) return existing.drafts;
  const drafts = makeEditorDrafts<EmailTemplateFields>();
  session.owners.set(key, { owner, drafts });
  return drafts;
};

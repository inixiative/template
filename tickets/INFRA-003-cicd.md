# INFRA-003: CI/CD Pipeline (Decision + Baseline)

**Status**: 🆕 Not Started
**Assignee**: TBD
**Priority**: Medium
**Created**: 2026-02-06
**Updated**: 2026-12-24

---

## Overview

Every copy of the template should be able to check a revision, deploy it, and clean up any temporary environment, without inventing its own process. The template has no CI workflow today, and `main` has no branch protection.

## What Exists

- **Database releases.** `scripts/db/release.sh` pushes the schema before launch and applies migrations after it. Launching writes the baseline migration and records it on the deployed databases (`init/tasks/launch.ts`, `init/tasks/baselineDeployedDatabases.ts`). `launched` is the one switch for this.
- **Frontend deploys.** Each app's `vercel.json` turns every branch off and `main` on. Vercel deploys any branch the file does not mention, so listing `main` alone was not enough.
- **API deploys.** Kingdom, a copy of the template, uses Railway's own GitHub connection. No workflow or script of ours is involved.

## Build Order

1. **CI on every PR:** run `bun run check` against isolated Postgres and Redis.
2. **Merge rules:** decide whether `main` requires that check. Small fixes go straight to `main` today, so requiring it changes how we work. Use GitHub's own required checks and approval counts.
3. **PR previews:** only if we want an environment per PR. See the requirements below.
4. **Delivery settings:** add a committed settings file when a step above has something to read from it.

## Preview Requirements

- A preview owns its API, worker, database, Redis, storage, sign-in origins and secrets. It never copies production credentials.
- Its worker never reads another environment's queues, and it sends no real email or webhooks.
- The frontend builds after the preview API has a URL.
- Closing or merging the PR removes the preview, including one that was only half created. Cleanup can be run again safely, reports what it could not remove, and never touches a persistent resource.
- A deploy that finishes after its PR closed does not bring the preview back.
- A periodic job removes previews whose close event was missed.
- PRs from forks get no deployment credentials, and a PR cannot change the policy that deploys it.

## Production Requirements

- Two production releases never run at once, and a newer push does not cancel one that has started changing the database.
- The revision that was checked is the revision that ships, not whatever the branch points at later.
- Rolling back the application does not roll back the database, so a schema change has to work with the previous release too.

## Open Decisions

- [ ] Does CI run in GitHub Actions, on the platform, or both?
- [ ] Do we want an environment per PR?
- [ ] Does `main` require the check to pass?

## Why the Earlier Proposal Was Closed

[PR #114](https://github.com/inixiative/template/pull/114) added a delivery settings file, setup screens and a planner that printed what a deploy would do. It was closed on 2026-12-24. Nothing deployed or blocked a merge based on those settings, and its database setting duplicated `launched`. The full proposal is on the branch `codex/cicd-policy-proposal`, in `docs/CICD-PROPOSAL.md`.

## Related Tickets

- **Related**: INFRA-005 (Platform baseline selection)
- **Related**: INFRA-001 (Init script for Render setup)
- **Related**: TEST-001 (E2E architecture)

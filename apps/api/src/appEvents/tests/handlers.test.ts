import { describe, expect, it } from 'bun:test';
import { InquiryType } from '@template/db/generated/client/enums';
import { AppEventName, appEventHandlers } from '#/appEvents/handlers';
import { INQUIRY_LIFECYCLE_STATUSES } from '#/appEvents/handlers/inquiry';

describe('appEventHandlers', () => {
  it('has a handler for every AppEventName', () => {
    for (const name of Object.values(AppEventName)) {
      expect(appEventHandlers[name]).toBeDefined();
      expect(typeof appEventHandlers[name]).toBe('function');
    }
  });

  it('registers all five lifecycle events for every InquiryType and no generic inquiry.* events', () => {
    const names = new Set<string>(Object.values(AppEventName));
    expect(names.has('inquiry.sent')).toBe(false);
    expect(names.has('inquiry.resolved')).toBe(false);
    expect(names.has('inquiry.canceled')).toBe(false);

    for (const type of Object.values(InquiryType)) {
      for (const status of INQUIRY_LIFECYCLE_STATUSES) {
        expect(names.has(`${type}.${status}`)).toBe(true);
      }
    }
  });

  it('defines all expected user events', () => {
    expect(AppEventName.userCreated).toBe('user.created');
    expect(AppEventName.userVerificationRequested).toBe('user.verificationRequested');
  });

  it('has no extra handlers beyond AppEventName', () => {
    const names = Object.values(AppEventName);
    const handlerNames = Object.keys(appEventHandlers);
    expect(handlerNames.sort()).toEqual(names.sort());
  });
});

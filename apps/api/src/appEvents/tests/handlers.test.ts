import { describe, expect, it } from 'bun:test';
import { InquiryType } from '@template/db/generated/client/enums';
import { AppEventName, appEventHandlers } from '#/appEvents/handlers';

describe('appEventHandlers', () => {
  it('has a handler for every AppEventName', () => {
    for (const name of Object.values(AppEventName)) {
      expect(appEventHandlers[name]).toBeDefined();
      expect(typeof appEventHandlers[name]).toBe('function');
    }
  });

  it('registers all five outcome events for every InquiryType and no generic inquiry.* events', () => {
    const names = new Set<string>(Object.values(AppEventName));
    expect(names.has('inquiry.sent')).toBe(false);
    expect(names.has('inquiry.resolved')).toBe(false);
    expect(names.has('inquiry.canceled')).toBe(false);

    for (const type of Object.values(InquiryType)) {
      for (const outcome of ['sent', 'approved', 'denied', 'changesRequested', 'canceled']) {
        expect(names.has(`${type}.${outcome}`)).toBe(true);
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

/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import { z } from 'zod';

const calendarDate = z.iso.date();

export const makeDateDisplay = (locale?: string, timeZone?: string) => {
  const dates = new Intl.DateTimeFormat(locale, { timeZone: 'UTC' });
  const instants = new Intl.DateTimeFormat(locale, { timeZone });
  const timestamps = new Intl.DateTimeFormat(locale, {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  });
  return {
    timestamp: (value: string | Date) => timestamps.format(new Date(value)),
    calendarDate: (value: string) => dates.format(new Date(calendarDate.parse(value))),
    instant: (value: string | Date) => instants.format(new Date(value)),
  };
};

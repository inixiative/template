/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { emailSourceEnd } from '@template/ui/lib/email/emailSourceEnd';

export const mapEmailTextRuns = (
  text: string,
  mapRun: (run: string) => string,
  mapSource: (source: string) => string = (source) => source,
): string => {
  let out = '';
  let run = '';
  let at = 0;
  while (at < text.length) {
    const end = emailSourceEnd(text, at);
    if (end === null) {
      run += text[at];
      at += 1;
      continue;
    }
    out += mapRun(run) + mapSource(text.slice(at, end));
    run = '';
    at = end;
  }
  return out + mapRun(run);
};

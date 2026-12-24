/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
export const jsonResponse = <Body = never>(body: NoInfer<Body>, status = 200) =>
  Response.json(body, { status });

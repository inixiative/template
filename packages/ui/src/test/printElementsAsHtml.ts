/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */

// why: a failed assertion otherwise prints the whole happy-dom window, slow enough to time out `waitFor`.
export const printElementsAsHtml = () =>
  Object.defineProperty(Element.prototype, Symbol.for('nodejs.util.inspect.custom'), {
    value(this: Element) {
      return this.outerHTML;
    },
  });

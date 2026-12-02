import sanitizeHtml from "sanitize-html";
import { renderLatexInHtml, renderMathPlainText } from "@/lib/math-rich-text";

export function publicQuestionHtml(value: string) {
  if (!value.trim()) return "";
  if (!/<\/?[a-z][^>]*>/i.test(value)) {
    return `<span>${renderMathPlainText(value, { invalidFormulaFallback: "source" })}</span>`;
  }
  const cleaned = sanitizeHtml(value, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, "img"],
    allowedAttributes: {
      a: ["href"],
      img: ["src", "alt", "width", "height"],
      td: ["colspan", "rowspan"],
      th: ["colspan", "rowspan"]
    },
    allowedSchemes: ["https", "http"],
    allowedSchemesByTag: { img: ["https", "http", "data"] },
    allowProtocolRelative: false,
    exclusiveFilter: (frame) => frame.tag === "img" &&
      /^data:/i.test(frame.attribs.src || "") &&
      !/^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=\r\n]+$/i.test(frame.attribs.src)
  });
  return cleaned ? `<div>${renderLatexInHtml(cleaned)}</div>` : "";
}

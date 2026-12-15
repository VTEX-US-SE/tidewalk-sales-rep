const DROP = "script,style,iframe,object,embed,link,meta,base,form,input,button,textarea,select,frame,frameset,svg,math,template";
const URL_ATTRS = ["href", "src", "xlink:href", "action", "formaction", "srcset"];

/** Strips active content from product description HTML (client only; returns "" without a DOM). */
export function sanitizeHtml(html: string): string {
  if (!html || typeof window === "undefined" || typeof DOMParser === "undefined") return "";
  const root = new DOMParser().parseFromString(html, "text/html").body;
  root.querySelectorAll(DROP).forEach((el) => el.remove());
  root.querySelectorAll("*").forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const value = attr.value.replace(/[\s\u0000-\u001f]/g, "").toLowerCase();
      if (name.startsWith("on") || name === "style") el.removeAttribute(attr.name);
      else if (URL_ATTRS.includes(name) && /^(javascript|vbscript|data):/.test(value) && !/^data:image\//.test(value)) el.removeAttribute(attr.name);
    }
    if (el.tagName === "A") {
      el.setAttribute("rel", "noopener noreferrer");
      el.setAttribute("target", "_blank");
    }
  });
  return root.innerHTML;
}

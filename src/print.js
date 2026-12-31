import { invMarkup } from "./invoice.js";
import { esc } from "./domain.js";

// Keep explicit archive prints separate from the browser's print shortcut.
export function setupPrinting(host, root, getEditor, notify) {
  let requested = false;
  function prepare(invoice, draft = false) {
    const label = invoice.settings.language === "ar" ? "مسودة" : "DRAFT";
    root.innerHTML =
      '<div class="paperbox">' +
      (draft ? '<strong class="draft-mark">' + esc(label) + "</strong>" : "") +
      invMarkup(invoice) +
      "</div>";
  }
  host.addEventListener("beforeprint", () => {
    if (requested) return;
    const current = getEditor();
    if (current) prepare(current.invoice, current.draft);
    else root.innerHTML = "";
  });
  host.addEventListener("afterprint", () => {
    requested = false;
    root.innerHTML = "";
  });
  return async (invoice) => {
    if (requested) return;
    requested = true;
    try {
      prepare(invoice);
      await Promise.all(
        [...root.querySelectorAll("img")].map((img) => img.decode?.()),
      );
      notify("printHint");
      host.print();
    } catch {
      root.innerHTML = "";
      notify("printError", true);
    } finally {
      requested = false;
    }
  };
}

/** Ce que partagent les écrans d'amis et de défis : liens à envoyer et bandeaux. */

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export const button = (
  cls: string,
  text: string,
  onClick: () => void
): HTMLButtonElement => {
  const b = el("button", cls, text);
  b.type = "button";
  b.onclick = onClick;
  return b;
};

/** Lien vers le jeu qui contient un défi ou un club. */
export const linkOf = (kind: "defi" | "ami", code: string): string =>
  `${location.origin}${location.pathname}#${kind}=${code}`;

/** Partage du téléphone si possible, sinon copie ; à défaut, le lien s'affiche pour être copié à la main. */
export async function share(
  text: string,
  url: string,
  feedback: HTMLElement
): Promise<void> {
  const touch = matchMedia("(pointer: coarse)").matches;
  try {
    if (touch && navigator.share) {
      await navigator.share({ text, url });
      feedback.textContent = "Lien partagé.";
      return;
    }
    await navigator.clipboard.writeText(`${text} ${url}`);
    feedback.textContent = "Lien copié : colle-le dans un message à ton ami.";
  } catch (e) {
    // Partage annulé : rien à dire
    if (e instanceof DOMException && e.name === "AbortError") return;
    const field = el("input", "duel-input");
    field.readOnly = true;
    field.value = url;
    field.setAttribute("aria-label", "Lien à copier");
    field.onfocus = () => field.select();
    feedback.replaceChildren("Copie ce lien et envoie-le à ton ami :", field);
    field.focus();
  }
}

/** Bandeau : ce qu'on a reçu, et les boutons pour y répondre. */
export function banner(
  icon: HTMLElement,
  title: string,
  text: string,
  ...actions: HTMLElement[]
): HTMLElement {
  const box = el("div", "duel-banner");
  const words = el("div", "duel-words");
  words.append(el("b", undefined, title), el("span", undefined, text));
  const bar = el("div", "duel-actions");
  bar.append(...actions);
  box.append(icon, words, bar);
  return box;
}

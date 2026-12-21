import { createAvatar } from "./avatar";
import type { AvatarComponent } from "./types";

export interface AvatarGroupItem {
  name: string;
  initials?: string;
  src?: string;
}

export interface AvatarGroupConfig {
  label: string;
  items: readonly AvatarGroupItem[];
  maxVisible?: number;
}

export interface AvatarGroupComponent {
  element: HTMLUListElement;
  destroy(): void;
}

export function createAvatarGroup({ label, items, maxVisible = 4 }: AvatarGroupConfig): AvatarGroupComponent {
  if (!label.trim()) throw new TypeError("Avatar group requires an accessible label");
  if (!Number.isInteger(maxVisible) || maxVisible < 0) {
    throw new RangeError("Avatar group maxVisible must be a non-negative integer");
  }

  const visible = items.slice(0, maxVisible);
  if (visible.some(({ name }) => !name.trim())) {
    throw new TypeError("Each visible avatar requires a name");
  }

  const element = document.createElement("ul");
  element.className = "mtrl-avatar-group";
  element.setAttribute("role", "list");
  element.setAttribute("aria-label", label);
  const avatars: AvatarComponent[] = [];
  for (const { name, initials, src } of visible) {
    const text = initials ?? name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("");
    let image: HTMLImageElement | undefined;
    if (src) {
      image = document.createElement("img");
      image.alt = "";
      image.src = src;
    }
    const avatar = createAvatar({
      variant: image ? "image" : "text",
      size: "medium",
      text,
      ariaLabel: name,
      content: image,
    });
    avatars.push(avatar);
    const item = document.createElement("li");
    item.append(avatar.element);
    element.append(item);
  }

  const hiddenCount = items.length - visible.length;
  if (hiddenCount > 0) {
    const item = document.createElement("li");
    const count = document.createElement("span");
    count.className = "mtrl-avatar-group__overflow";
    count.textContent = `+${hiddenCount}`;
    count.setAttribute("aria-hidden", "true");
    const description = document.createElement("span");
    description.className = "mtrl-avatar-group__description";
    description.textContent = `${hiddenCount} more ${hiddenCount === 1 ? "person" : "people"}`;
    item.append(count, description);
    element.append(item);
  }

  return {
    element,
    destroy() {
      for (const avatar of avatars.splice(0)) avatar.destroy();
      element.remove();
    },
  };
}

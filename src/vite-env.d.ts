/// <reference types="vite/client" />
declare module "gsap-trial/SplitText" {
  export class SplitText {
    chars: HTMLElement[];
    words: HTMLElement[];
    lines: HTMLElement[];
    constructor(
      target:
        | string
        | string[]
        | Element
        | Element[]
        | NodeListOf<Element>
        | null,
      vars?: Record<string, unknown>
    );
    revert(): void;
  }
}

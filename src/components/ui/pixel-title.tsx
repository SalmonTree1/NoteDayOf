import { HyperText } from "./hyper-text";

// Shared Geist Pixel page title with MagicUI Hyper Text decode on load.
export function PixelTitle({ text }: { text: string }) {
  return (
    <h1 className="mt-2 font-pixel text-[32px] leading-[1.05] tracking-tight sm:text-[44px]">
      <HyperText text={text} />
    </h1>
  );
}

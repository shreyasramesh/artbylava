import type { CSSProperties, ImgHTMLAttributes } from "react";
import "./picture-light.css";

export function LitArt({ children, ...image }: ImgHTMLAttributes<HTMLImageElement>) {
  const style = {
    "--art-mask": "url(" + image.src + ")",
    "--art-ratio": image.width && image.height ? Number(image.width) / Number(image.height) : undefined,
  } as CSSProperties;
  return <span className="lit-art" style={style}>
    <span aria-hidden="true" className="picture-light" />
    <img {...image} />
    {children}
  </span>;
}

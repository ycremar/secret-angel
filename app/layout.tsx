import type { Metadata } from "next";
import "./styles.css";

export const metadata: Metadata = {
  title: "Secret Angel · 秘密礼物交换",
  description: "和朋友一起组织一场秘密礼物交换。",
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}

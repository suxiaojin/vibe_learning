import type { Metadata } from "next";
import { getIndexConfig } from "@/lib/index-homepage";

export { Homepage as default } from "../_homepage/homepage";

export async function generateMetadata(): Promise<Metadata> {
  const { header } = await getIndexConfig();
  return {
    title: header.browserTitle,
    description: "浏览江苏专转本与河南专升本的专项练习、历年真题、学习搭子和备考资讯。",
    alternates: { canonical: "https://vibelearning.suxiaojin.com/index" }
  };
}

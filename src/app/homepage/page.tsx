import type { Metadata } from "next";
import { getIndexConfig } from "@/lib/index-homepage";

export { Homepage as default } from "../_homepage/homepage";

export async function generateMetadata(): Promise<Metadata> {
  const { header } = await getIndexConfig();
  return {
    title: header.browserTitle,
    description: header.metaDescription,
    alternates: { canonical: "https://vibelearning.suxiaojin.com/index" }
  };
}

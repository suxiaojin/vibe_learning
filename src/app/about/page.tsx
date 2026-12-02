import type { Metadata } from "next";
import { MarketingHomepage } from "@/components/marketing-homepage";
import { getCurrentUser } from "@/lib/auth";
import { getHomepageMedia, getHomepageText } from "@/lib/homepage-settings";

export async function generateMetadata(): Promise<Metadata> {
  const content = await getHomepageText();
  return {
    title: content.brand,
    description: `${content.heroDescriptionLead}${content.heroDescriptionMore}`
  };
}

export default async function AboutPage() {
  const [user, content, media] = await Promise.all([getCurrentUser(), getHomepageText(), getHomepageMedia()]);
  return <MarketingHomepage signedIn={Boolean(user)} content={content} media={media} />;
}

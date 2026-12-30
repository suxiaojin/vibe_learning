"use client";

import { useState, type ReactNode } from "react";
import { useStudentTheme } from "@/components/student-theme-scope";
import { getThemeLoginHeroUrl, getThemeNavIconUrl } from "@/lib/student-theme";
import type { StudentNavIconKey } from "@/lib/student-nav-icons";
import { cn } from "@/lib/utils";

export function useThemeImageSources(themeUrl: string | null, originalUrl: string | null, fallbackUrl?: string) {
  const [failedUrls, setFailedUrls] = useState<string[]>([]);
  const imageUrl = [themeUrl, originalUrl, fallbackUrl].find((url) => url && !failedUrls.includes(url));
  function onImageError() {
    if (imageUrl) setFailedUrls((urls) => [...urls, imageUrl]);
  }
  return { imageUrl, onImageError };
}

export function StudentThemeLoginHero({ originalUrl, alt }: { originalUrl: string; alt: string }) {
  const { config } = useStudentTheme();
  const themeUrl = getThemeLoginHeroUrl(config);
  const { imageUrl, onImageError } = useThemeImageSources(themeUrl, originalUrl, "/login-hero-vibelearning.png");
  const themed = Boolean(themeUrl && imageUrl === themeUrl);

  return (
    <div className={cn("relative hidden min-h-full overflow-hidden lg:block", themed ? "bg-mist" : "bg-[#5d35ff]")}>
      {imageUrl ? <img
        key={imageUrl}
        alt={alt}
        className="absolute inset-0 size-full object-cover"
        src={imageUrl}
        onError={onImageError}
      /> : null}
      {!themed ? <div className="absolute inset-0 bg-gradient-to-b from-[#5836ff]/10 via-transparent to-[#120828]/20" /> : null}
    </div>
  );
}

export function StudentThemeNavIcon({ iconKey, originalUrl, fallback }: {
  iconKey: StudentNavIconKey;
  originalUrl: string | null;
  fallback: ReactNode;
}) {
  const { config } = useStudentTheme();
  return <ThemeNavIconImage themeUrl={getThemeNavIconUrl(config, iconKey)} originalUrl={originalUrl} fallback={fallback} />;
}

export function ThemeNavIconImage({ themeUrl, originalUrl, fallback, className = "size-6 object-contain" }: {
  themeUrl: string | null;
  originalUrl: string | null;
  fallback: ReactNode;
  className?: string;
}) {
  const { imageUrl, onImageError } = useThemeImageSources(themeUrl, originalUrl);
  if (!imageUrl) return fallback;

  return <img
    key={imageUrl}
    alt=""
    aria-hidden="true"
    className={className}
    height={24}
    src={imageUrl}
    width={24}
    onError={onImageError}
  />;
}

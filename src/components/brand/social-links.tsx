import { FacebookIcon, InstagramIcon, TikTokIcon, XIcon } from "@/components/brand-icons";
import { SOCIAL_LINKS, type SocialId } from "@/lib/social";

const ICONS: Record<SocialId, (p: React.SVGProps<SVGSVGElement>) => React.ReactElement> = {
  x: XIcon,
  instagram: InstagramIcon,
  facebook: FacebookIcon,
  tiktok: TikTokIcon,
};

/**
 * The press's four networks, from `@/lib/social` and nowhere else: a row of icon links for
 * the footer and the phone's menu. Each is a 44px target and says, to a screen reader,
 * which network it is and that it opens in a new tab.
 */
export function SocialLinks({
  className = "",
  iconClassName = "h-[18px] w-[18px]",
  itemClassName = "h-11 w-11",
}: {
  className?: string;
  iconClassName?: string;
  /** Size of each icon link's tap target (44px by default; the phone drawer's rows are 48px). */
  itemClassName?: string;
}) {
  return (
    <ul className={`flex items-center gap-1 ${className}`}>
      {SOCIAL_LINKS.map((l) => {
        const Icon = ICONS[l.id];
        return (
          <li key={l.id}>
            <a
              href={l.href}
              aria-label={`Valice Press on ${l.label} (opens in a new tab)`}
              target="_blank"
              rel="noopener noreferrer"
              className={`flex ${itemClassName} items-center justify-center rounded-full text-fg-soft transition-colors hover:bg-ink/[0.08] hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-glow`}
            >
              <Icon className={iconClassName} />
            </a>
          </li>
        );
      })}
    </ul>
  );
}

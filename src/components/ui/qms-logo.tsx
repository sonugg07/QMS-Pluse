import { cn } from "@/lib/utils";

interface QmsLogoMarkProps {
  className?: string;
  transparent?: boolean;
}

/**
 * Official QMS logo mark using the crisp notched-square emblem (`/qms-logo.png`),
 * or a transparent white vector cutout when placed on colored hero surfaces.
 */
export function QmsLogoMark({
  className,
  transparent = false,
}: QmsLogoMarkProps) {
  if (transparent) {
    return (
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className={cn("shrink-0", className)}
        aria-label="QMS Pulse logo"
      >
        <path
          fill="#FFFFFF"
          fillRule="evenodd"
          clipRule="evenodd"
          d="M15 15H30V18.5H34V15H49V30H45.5V34H49V49H34V45.5H30V49H15V34H18.5V30H15V15ZM22.5 22.5V41.5H41.5V22.5H22.5Z"
        />
      </svg>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/qms-logo.png"
      alt="QMS Pulse logo"
      className={cn("shrink-0 rounded-xl object-cover", className)}
    />
  );
}


type AvatarStyle = "sage" | "olive" | "clay" | "sky";

const avatarBackgrounds: Record<AvatarStyle, string> = {
  sage: "bg-[#E3E9DF]",
  olive: "bg-[#E8E8D8]",
  clay: "bg-[#F0E2D9]",
  sky: "bg-[#DFE9EB]",
};

export function SocialAvatar({
  avatarStyle,
  size = "md",
}: {
  avatarStyle: AvatarStyle;
  size?: "sm" | "md" | "lg";
}) {
  const sizes = {
    sm: "size-10 [&_svg]:size-8",
    md: "size-14 [&_svg]:size-11",
    lg: "size-24 [&_svg]:size-[76px]",
  };

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ${avatarBackgrounds[avatarStyle]} ${sizes[size]}`}
    >
      <span className="h-1/2 w-2/3 rounded-md border border-[#BDAE94] bg-[#E9DDC9]" />
    </span>
  );
}

import Image from "next/image";
import { Team } from "@/lib/types";
import { getTeamLogoUrl, getTeamPrimaryColor } from "@/lib/team-logos";

// `large` is the playoff bracket's bigger size.
export const ChampionCard = ({
  team,
  width,
  large = false,
}: {
  team: Team;
  width?: number | string;
  large?: boolean;
}) => {
  const logoUrl = team.logo || getTeamLogoUrl(team.name);
  const teamColor = team.color || getTeamPrimaryColor(team.name);
  const logoSize = large ? 96 : 80;

  return (
    <div
      className="flex flex-col items-center gap-2 rounded-xl border-2 border-gray-200 bg-white px-4 pb-4 pt-3 text-center shadow-lg"
      style={{
        width: width ?? (large ? 250 : 220),
        ...(teamColor ? { borderColor: teamColor } : {}),
      }}
    >
      <span
        className={`${large ? "text-2xl" : "text-xl"} font-black uppercase tracking-tight text-gray-900`}
      >
        Champion
      </span>
      {logoUrl && (
        <Image
          src={logoUrl}
          alt=""
          width={logoSize}
          height={logoSize}
          className="object-contain"
          style={{ width: logoSize, height: logoSize }}
        />
      )}
      <span
        className={`flex max-w-full items-baseline gap-1 ${large ? "text-lg" : "text-base"} font-bold text-gray-900`}
      >
        {team.seed > 0 && (
          <span
            className={`${large ? "text-sm" : "text-xs"} font-normal text-gray-400`}
          >
            {team.seed}
          </span>
        )}
        <span className="truncate">{team.name}</span>
      </span>
    </div>
  );
};

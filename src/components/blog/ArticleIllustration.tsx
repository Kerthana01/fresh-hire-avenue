import { useId, type ReactNode } from "react";

// Local, decorative SVG only. No fonts, images, animation or external resources.
const palette =
  "[--art-bg:#eef5ef] [--art-end:#dcece3] [--art-paper:#fffdf7] [--art-soft:#f2f6ef] [--art-ink:#194d39] [--art-mid:#6b8d7b] [--art-line:#cbddd1] [--art-green:#216c49] [--art-mint:#b8e4cb] [--art-sage:#91b29a] [--art-blue:#ccdde8] [--art-blue-ink:#5b7890] [--art-warm:#e8cda5] [--art-alert:#b77d68] [--art-deep:#193b30] dark:[--art-bg:#152c24] dark:[--art-end:#254135] dark:[--art-paper:#2c4739] dark:[--art-soft:#243d32] dark:[--art-ink:#d9eee0] dark:[--art-mid:#a5c2ae] dark:[--art-line:#4e6c59] dark:[--art-green:#96d7ae] dark:[--art-mint:#346349] dark:[--art-sage:#88aa91] dark:[--art-blue:#355565] dark:[--art-blue-ink:#abc9d7] dark:[--art-warm:#a18760] dark:[--art-alert:#dda98b] dark:[--art-deep:#10291f]";

type SceneProps = { shadow: string };
function Surface({
  x,
  y,
  w,
  h,
  angle = 0,
  shadow,
  fill = "var(--art-paper)",
  children,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  angle?: number;
  shadow?: string;
  fill?: string;
  children?: ReactNode;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle} ${w / 2} ${h / 2})`}>
      <rect
        width={w}
        height={h}
        rx="13"
        fill={fill}
        stroke="var(--art-line)"
        strokeWidth="1.5"
        filter={shadow ? `url(#${shadow})` : undefined}
      />
      {children}
    </g>
  );
}
function Check({ x, y, r = 19 }: { x: number; y: number; r?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r + 5} fill="var(--art-paper)" stroke="var(--art-line)" />
      <circle r={r} fill="var(--art-green)" />
      <path d="m-8 0 5 5 12-12" fill="none" stroke="var(--art-paper)" strokeWidth="3" />
    </g>
  );
}
function Briefcase({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path
        d="M-11-15v-5a4 4 0 0 1 4-4H7a4 4 0 0 1 4 4v5"
        fill="none"
        stroke="var(--art-ink)"
        strokeWidth="3"
      />
      <rect x="-25" y="-15" width="50" height="36" rx="7" fill="var(--art-green)" />
      <path
        d="M-24-2Q0 12 24-2"
        fill="none"
        stroke="var(--art-paper)"
        strokeOpacity=".65"
        strokeWidth="2"
      />
      <rect x="-4" y="0" width="8" height="8" rx="2" fill="var(--art-warm)" />
    </g>
  );
}
function Magnifier({ x, y, r = 37 }: { x: number; y: number; r?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={`M${r * 0.68} ${r * 0.73}l32 33`} stroke="var(--art-ink)" strokeWidth="12" />
      <circle
        r={r}
        fill="var(--art-paper)"
        fillOpacity=".85"
        stroke="var(--art-ink)"
        strokeWidth="6"
      />
      <circle
        r={r - 8}
        fill="var(--art-blue)"
        fillOpacity=".35"
        stroke="var(--art-paper)"
        strokeWidth="2"
      />
      <path
        d={`M${-r * 0.55} -4a${r * 0.6} ${r * 0.6} 0 0 1 ${r * 0.45} ${-r * 0.5}`}
        fill="none"
        stroke="var(--art-paper)"
        strokeWidth="4"
      />
    </g>
  );
}
function Avatar({ x, y, r = 20 }: { x: number; y: number; r?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill="var(--art-blue)" stroke="var(--art-paper)" strokeWidth="4" />
      <circle cy={-r * 0.22} r={r * 0.25} fill="var(--art-blue-ink)" />
      <path
        d={`M${-r * 0.5} ${r * 0.58}a${r * 0.5} ${r * 0.5} 0 0 1 ${r} 0`}
        fill="var(--art-blue-ink)"
      />
    </g>
  );
}
function Rupee({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${scale})`}
      d="M-11-15h24M-11-6h24M-7-15C13-15 14 5-8 5L11 22"
      fill="none"
      stroke="var(--art-ink)"
      strokeWidth="3"
    />
  );
}

function ResumeScene({ shadow }: SceneProps) {
  return (
    <>
      <ellipse cx="322" cy="167" rx="211" ry="119" fill="var(--art-mint)" opacity=".45" />
      <path
        d="M126 88h36m-36 0v35m375 118h-36m36 0v-35"
        fill="none"
        stroke="var(--art-sage)"
        strokeWidth="2"
      />
      <Surface x={229} y={43} w={181} h={235} angle={-7} shadow={shadow}>
        <path d="M144 0v29h37" fill="var(--art-soft)" stroke="var(--art-line)" />
        <circle cx="36" cy="38" r="15" fill="var(--art-blue)" />
        <path d="M63 31h67M63 42h43" stroke="var(--art-ink)" strokeWidth="5" />
        <path d="M22 70h137" stroke="var(--art-line)" />
        <rect x="22" y="86" width="63" height="7" rx="3" fill="var(--art-green)" />
        <path d="M22 106h127M22 117h105" stroke="var(--art-mid)" strokeWidth="3" />
        <rect x="18" y="137" width="146" height="43" rx="7" fill="var(--art-mint)" />
        <rect x="27" y="147" width="53" height="8" rx="3" fill="var(--art-green)" />
        <path d="M27 165h38m15 0h28m14 0h29" stroke="var(--art-ink)" strokeWidth="4" />
        <path d="M22 197h114M22 209h92" stroke="var(--art-line)" strokeWidth="3" />
      </Surface>
      <Surface x={119} y={123} w={137} h={51} angle={-3} shadow={shadow}>
        <rect x="11" y="11" width="29" height="29" rx="7" fill="var(--art-mint)" />
        <path
          d="m22 19-5 6 5 6m8-12 5 6-5 6"
          fill="none"
          stroke="var(--art-green)"
          strokeWidth="2"
        />
        <path d="M52 19h65M52 30h43" stroke="var(--art-sage)" strokeWidth="4" />
      </Surface>
      <path
        d="M180 194h280"
        stroke="var(--art-green)"
        strokeWidth="2"
        strokeDasharray="5 6"
        opacity=".65"
      />
      <path d="M208 181v25m229-25v25" stroke="var(--art-green)" strokeWidth="3" />
      <Check x={429} y={226} r={26} />
      <circle cx="476" cy="96" r="8" fill="var(--art-warm)" />
    </>
  );
}
function SearchScene({ shadow }: SceneProps) {
  return (
    <>
      <path d="M119 77Q258 17 475 67l47 162Q346 304 144 260Z" fill="var(--art-blue)" opacity=".5" />
      <Surface x={151} y={63} w={292} h={185} angle={-4} shadow={shadow}>
        <path d="M0 27h292" stroke="var(--art-line)" />
        <circle cx="17" cy="14" r="3" fill="var(--art-alert)" />
        <circle cx="28" cy="14" r="3" fill="var(--art-warm)" />
        <circle cx="39" cy="14" r="3" fill="var(--art-sage)" />
        <rect
          x="18"
          y="43"
          width="255"
          height="31"
          rx="8"
          fill="var(--art-soft)"
          stroke="var(--art-line)"
        />
        <circle cx="34" cy="57" r="6" fill="none" stroke="var(--art-mid)" strokeWidth="2" />
        <path d="m39 62 4 4M53 57h105" stroke="var(--art-mid)" strokeWidth="2" />
        {[91, 123, 155].map((y, i) => (
          <g key={y}>
            <rect
              x="18"
              y={y}
              width="22"
              height="22"
              rx="6"
              fill={i === 1 ? "var(--art-warm)" : "var(--art-mint)"}
            />
            <path
              d={`M52 ${y + 6}h${i === 1 ? 87 : 113}M52 ${y + 16}h70`}
              stroke="var(--art-mid)"
              strokeWidth="3"
            />
            <circle cx="258" cy={y + 10} r="5" fill="var(--art-mint)" />
          </g>
        ))}
      </Surface>
      <path
        d="M247 266h68q15 0 15-16t16-16h50q19 0 19-19v-29"
        fill="none"
        stroke="var(--art-green)"
        strokeWidth="3"
        strokeDasharray="5 7"
      />
      <circle
        cx="276"
        cy="266"
        r="7"
        fill="var(--art-paper)"
        stroke="var(--art-green)"
        strokeWidth="3"
      />
      <circle
        cx="364"
        cy="234"
        r="7"
        fill="var(--art-warm)"
        stroke="var(--art-green)"
        strokeWidth="3"
      />
      <Surface x={111} y={194} w={77} h={71} angle={-8} shadow={shadow}>
        <Briefcase x={39} y={40} scale={0.84} />
      </Surface>
      <Magnifier x={458} y={172} r={39} />
    </>
  );
}
function AssignmentScene({ shadow }: SceneProps) {
  return (
    <>
      <ellipse cx="315" cy="162" rx="213" ry="112" fill="var(--art-mint)" opacity=".4" />
      <path d="M116 78h90m-45-10v20M439 272h75" stroke="var(--art-line)" strokeWidth="2" />
      <Surface x={131} y={80} w={290} h={174} shadow={shadow} fill="var(--art-deep)">
        <path d="M0 27h290" stroke="var(--art-sage)" strokeOpacity=".25" />
        <circle cx="18" cy="14" r="3" fill="#e8cda5" />
        <circle cx="30" cy="14" r="3" fill="#91b29a" />
        <path d="M55 49v102" stroke="#91b29a" strokeOpacity=".3" />
        <path d="m37 53-8 8 8 8m-8 25 8 8-8 8" stroke="#b8e4cb" strokeWidth="2" fill="none" />
        <path
          d="M73 53h45M89 72h98M89 91h70M73 111h49M89 130h113M73 149h38"
          stroke="#b8e4cb"
          strokeWidth="4"
        />
        <path d="M130 53h54M172 91h43M134 111h37" stroke="#ccdde8" strokeWidth="4" />
        <path d="M202 72h33M125 149h50" stroke="#e8cda5" strokeWidth="4" />
      </Surface>
      <path
        d="m111 254 16 15h287l17-15Z"
        fill="var(--art-blue)"
        stroke="var(--art-blue-ink)"
        strokeWidth="1.5"
      />
      <path d="M241 255h62l-6 5h-50Z" fill="var(--art-blue-ink)" opacity=".45" />
      <Surface x={426} y={55} w={111} h={158} angle={8} shadow={shadow}>
        <rect x="27" y="-6" width="57" height="15" rx="5" fill="var(--art-sage)" />
        {[39, 75, 111].map((y, i) => (
          <g key={y}>
            <rect
              x="16"
              y={y}
              width="17"
              height="17"
              rx="4"
              fill={i < 2 ? "var(--art-mint)" : "var(--art-soft)"}
              stroke="var(--art-line)"
            />
            {i < 2 && (
              <path
                d={`m20 ${y + 8} 3 3 6-7`}
                stroke="var(--art-green)"
                strokeWidth="2"
                fill="none"
              />
            )}
            <path d={`M44 ${y + 5}h49M44 ${y + 14}h35`} stroke="var(--art-mid)" strokeWidth="3" />
          </g>
        ))}
      </Surface>
      <Check x={471} y={244} r={22} />
    </>
  );
}
function ProfileScene({ shadow }: SceneProps) {
  return (
    <>
      <path d="M170 86q120-90 304 14l-6 148q-168 60-306-9Z" fill="var(--art-blue)" opacity=".4" />
      <g fill="none" stroke="var(--art-sage)" strokeWidth="2">
        <path d="M152 108h50q18 0 18 22v16h36M402 127h41q19 0 19-22h20M394 208h36q29 0 29 25h28" />
        <path d="M169 233h52" strokeDasharray="4 6" />
      </g>
      <Avatar x={137} y={107} r={25} />
      <Avatar x={493} y={91} r={22} />
      <Avatar x={500} y={237} r={23} />
      <Surface x={235} y={51} w={172} h={224} angle={3} shadow={shadow}>
        <path d="M13 0h146a13 13 0 0 1 13 13v48H0V13A13 13 0 0 1 13 0" fill="var(--art-green)" />
        <path d="m78 0 54 61h40V27L148 0" fill="var(--art-mint)" opacity=".35" />
        <Avatar x={46} y={65} r={27} />
        <path d="M20 109h111" stroke="var(--art-ink)" strokeWidth="5" />
        <path d="M20 123h80" stroke="var(--art-mid)" strokeWidth="3" />
        <rect x="20" y="143" width="72" height="19" rx="9" fill="var(--art-mint)" />
        <circle cx="31" cy="152" r="3" fill="var(--art-green)" />
        <path d="M42 152h37" stroke="var(--art-green)" strokeWidth="2" />
        <path d="M20 183h132M20 195h123M20 207h89" stroke="var(--art-line)" strokeWidth="3" />
      </Surface>
      <Surface x={113} y={207} w={155} h={55} angle={-8} shadow={shadow}>
        <path d="m23 13 4 10 11 4-11 4-4 10-4-10-10-4 10-4Z" fill="var(--art-blue-ink)" />
        <path d="M50 21h85M50 34h59" stroke="var(--art-mid)" strokeWidth="4" />
      </Surface>
      <circle cx="449" cy="160" r="8" fill="var(--art-warm)" />
    </>
  );
}
function PathwaysScene({ shadow }: SceneProps) {
  return (
    <>
      <ellipse cx="322" cy="176" rx="210" ry="109" fill="var(--art-mint)" opacity=".4" />
      <g fill="none" stroke="var(--art-mid)" strokeWidth="2.5">
        <path d="M155 241h67q27 0 27-28V112q0-28 30-28h175" />
        <path d="M250 163h204M250 227q0 22 28 22h174" />
      </g>
      <path
        d="M284 224h54v29h-54Zm56-47h54v76h-54Zm56-48h54v124h-54Z"
        fill="var(--art-sage)"
        opacity=".3"
      />
      <path d="m285 211 55-48 48 15 62-78" fill="none" stroke="var(--art-green)" strokeWidth="5" />
      <path d="m433 102 18-6-1 19" fill="none" stroke="var(--art-green)" strokeWidth="5" />
      {[84, 163, 249].map((y) => (
        <circle
          key={y}
          cx="250"
          cy={y}
          r="7"
          fill="var(--art-paper)"
          stroke="var(--art-green)"
          strokeWidth="3"
        />
      ))}
      <Surface x={111} y={206} w={81} h={66} angle={-5} shadow={shadow}>
        <Briefcase x={41} y={38} scale={0.8} />
      </Surface>
      <Surface x={457} y={54} w={72} h={61} angle={5} shadow={shadow}>
        <path
          d="M15 17q11-6 21 0 10-6 21 0v27q-11-6-21 0-10-6-21 0ZM36 17v27"
          fill="var(--art-mint)"
          stroke="var(--art-green)"
          strokeWidth="2"
        />
      </Surface>
      <Surface x={457} y={133} w={72} h={61} angle={-4} shadow={shadow}>
        <circle cx="25" cy="25" r="8" fill="var(--art-blue-ink)" />
        <path d="M14 45q0-15 22-15v15" fill="var(--art-blue)" />
        <path d="M45 22h14M45 33h11" stroke="var(--art-mid)" strokeWidth="3" />
      </Surface>
      <Surface x={457} y={218} w={72} h={61} angle={4} shadow={shadow}>
        <Briefcase x={36} y={35} scale={0.72} />
      </Surface>
    </>
  );
}
function SecurityScene({ shadow }: SceneProps) {
  return (
    <>
      <path d="M135 85Q273 13 490 77l40 157q-165 74-369 15Z" fill="var(--art-blue)" opacity=".4" />
      <Surface x={348} y={53} w={152} h={218} angle={8} shadow={shadow}>
        <rect x="21" y="24" width="40" height="8" rx="3" fill="var(--art-mid)" />
        <path d="M21 54h108M21 66h86M21 78h99" stroke="var(--art-line)" strokeWidth="3" />
        <rect x="15" y="101" width="122" height="60" rx="8" fill="var(--art-warm)" opacity=".45" />
        <path d="m49 142 15-27 15 27Z" fill="none" stroke="var(--art-alert)" strokeWidth="2.5" />
        <path d="M64 124v7m0 5v1M89 122h31M89 134h23" stroke="var(--art-alert)" strokeWidth="2.5" />
        <path d="M21 183h99M21 196h73" stroke="var(--art-line)" strokeWidth="3" />
      </Surface>
      <g filter={`url(#${shadow})`}>
        <path
          d="M251 65q40 31 82 34v66q0 65-82 103-82-38-82-103V99q42-3 82-34Z"
          fill="var(--art-green)"
        />
        <path
          d="M251 85q33 23 63 27v52q0 51-63 83-63-32-63-83v-52q30-4 63-27Z"
          fill="none"
          stroke="var(--art-mint)"
          strokeWidth="2"
        />
        <path d="m220 161 22 22 41-48" fill="none" stroke="var(--art-paper)" strokeWidth="8" />
      </g>
      <Magnifier x={458} y={187} r={40} />
      <path d="m447 174 22 24m0-24-22 24" stroke="var(--art-alert)" strokeWidth="3" />
      <Check x={153} y={89} r={14} />
      <path d="M115 180v26h24M512 96h19v19" fill="none" stroke="var(--art-sage)" strokeWidth="2" />
    </>
  );
}
function SalaryScene({ shadow }: SceneProps) {
  return (
    <>
      <ellipse cx="320" cy="164" rx="212" ry="113" fill="var(--art-blue)" opacity=".4" />
      <Surface x={139} y={55} w={245} h={210} angle={-3} shadow={shadow}>
        <circle cx="50" cy="50" r="24" fill="none" stroke="var(--art-mint)" strokeWidth="13" />
        <path d="M50 26a24 24 0 0 1 21 36" fill="none" stroke="var(--art-green)" strokeWidth="13" />
        <path d="M50 74a24 24 0 0 1-24-24" fill="none" stroke="var(--art-warm)" strokeWidth="13" />
        <path d="M96 35h116M96 51h80M96 67h93" stroke="var(--art-line)" strokeWidth="4" />
        <path d="M24 180h197" stroke="var(--art-line)" strokeWidth="1.5" />
        <rect x="35" y="127" width="34" height="52" rx="5" fill="var(--art-blue)" />
        <rect x="88" y="105" width="34" height="74" rx="5" fill="var(--art-sage)" />
        <rect x="141" y="85" width="34" height="94" rx="5" fill="var(--art-green)" />
        <path d="M35 193h31M88 193h31M141 193h31" stroke="var(--art-line)" strokeWidth="3" />
      </Surface>
      <circle
        cx="458"
        cy="105"
        r="29"
        fill="var(--art-warm)"
        stroke="var(--art-paper)"
        strokeWidth="4"
      />
      <Rupee x={458} y={102} scale={0.7} />
      <path
        d="m399 161 21-50 52 22-14 46"
        fill="var(--art-mint)"
        stroke="var(--art-green)"
        strokeWidth="2"
      />
      <path d="m421 139 4-10 25 9" fill="none" stroke="var(--art-green)" strokeWidth="2" />
      <Surface x={354} y={166} w={163} h={105} angle={4} shadow={shadow} fill="var(--art-green)">
        <path d="M14 17h136" stroke="var(--art-paper)" strokeOpacity=".35" strokeWidth="2" />
        <path d="M117 38h46v38h-46q-15-19 0-38Z" fill="var(--art-paper)" stroke="var(--art-line)" />
        <circle cx="129" cy="57" r="4" fill="var(--art-green)" />
      </Surface>
      <circle
        cx="360"
        cy="209"
        r="32"
        fill="var(--art-paper)"
        stroke="var(--art-line)"
        strokeWidth="2"
      />
      <circle cx="360" cy="209" r="25" fill="var(--art-warm)" />
      <Rupee x={360} y={205} scale={0.8} />
    </>
  );
}

const scenes = {
  "resume-writing": ResumeScene,
  "job-search-strategies": SearchScene,
  "interview-preparation": AssignmentScene,
  "linkedin-personal-branding": ProfileScene,
  "fresher-career-guidance": PathwaysScene,
  "job-scam-awareness": SecurityScene,
  "salary-career-growth": SalaryScene,
};

export function ArticleIllustration({
  category,
  large = false,
}: {
  category: string;
  large?: boolean;
}) {
  const id = "article-art-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const key = Object.hasOwn(scenes, category)
    ? (category as keyof typeof scenes)
    : "resume-writing";
  const Scene = scenes[key];
  return (
    <div
      aria-hidden="true"
      data-article-illustration={key}
      className={`relative flex w-full shrink-0 items-center justify-center overflow-hidden border-b border-border bg-[var(--art-bg)] ${large ? "h-full min-h-48 sm:min-h-64" : "h-40"} ${palette}`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="640"
        height="320"
        viewBox="0 0 640 320"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        focusable="false"
        aria-hidden="true"
        className={large ? "max-h-80 w-full" : "h-full w-full"}
      >
        <defs>
          <radialGradient id={id + "-backdrop"} cx="50%" cy="50%" r="50%">
            <stop stopColor="var(--art-end)" />
            <stop offset="1" stopColor="var(--art-bg)" />
          </radialGradient>
          <filter
            id={id + "-shadow"}
            x="-40%"
            y="-40%"
            width="180%"
            height="190%"
            colorInterpolationFilters="sRGB"
          >
            <feDropShadow dx="0" dy="8" stdDeviation="7" floodColor="#102f23" floodOpacity=".13" />
          </filter>
        </defs>
        <rect width="640" height="320" fill={`url(#${id}-backdrop)`} />
        <path d="M83 282h474" stroke="var(--art-line)" strokeOpacity=".7" />
        <g transform="translate(320 160) scale(1.08) translate(-320 -160)">
          <Scene shadow={id + "-shadow"} />
        </g>
      </svg>
    </div>
  );
}

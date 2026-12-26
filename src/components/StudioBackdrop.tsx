/** Decorative pixel-art florist desk that sits behind the bouquet canvas. */
export function StudioBackdrop() {
  return (
    <svg className="studio-backdrop" viewBox="0 0 900 900" aria-hidden="true" shapeRendering="crispEdges">
      <defs>
        <linearGradient id="wallGlow" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFDF9" stopOpacity="0.9" />
          <stop offset="0.55" stopColor="#F7EDEB" stopOpacity="0.25" />
          <stop offset="1" stopColor="#EAC8D5" stopOpacity="0.32" />
        </linearGradient>
        <linearGradient id="sunBeam" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFF6D8" stopOpacity="0.55" />
          <stop offset="1" stopColor="#FFF6D8" stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect x="0" y="0" width="900" height="900" fill="url(#wallGlow)" />

      {/* soft sun rays from the window */}
      <polygon points="96,210 250,210 520,760 230,760" fill="url(#sunBeam)" />
      <polygon points="150,210 196,210 392,760 318,760" fill="#FFF8E4" opacity="0.28" />

      {/* pixel window */}
      <g opacity="0.9">
        <rect x="54" y="40" width="176" height="184" fill="#FFFDF9" />
        <rect x="62" y="48" width="160" height="168" fill="#DCE9F2" />
        <rect x="62" y="48" width="160" height="52" fill="#C7DDF0" />
        <rect x="62" y="100" width="160" height="6" fill="#FFFDF9" />
        <rect x="138" y="48" width="8" height="168" fill="#FFFDF9" />
        <rect x="62" y="148" width="160" height="6" fill="#FFFDF9" />
        {/* tiny clouds */}
        <rect x="76" y="76" width="34" height="8" fill="#FFFDF9" opacity="0.9" />
        <rect x="84" y="68" width="18" height="8" fill="#FFFDF9" opacity="0.9" />
        <rect x="158" y="122" width="42" height="8" fill="#FFFDF9" opacity="0.85" />
        <rect x="168" y="114" width="20" height="8" fill="#FFFDF9" opacity="0.85" />
        {/* little curtain */}
        <rect x="54" y="36" width="176" height="8" fill="#B7D3C0" />
        <rect x="54" y="44" width="10" height="18" fill="#A6C4B0" />
        <rect x="220" y="44" width="10" height="18" fill="#A6C4B0" />
        {/* sill */}
        <rect x="44" y="224" width="196" height="10" fill="#FFFDF9" />
        <rect x="52" y="234" width="180" height="4" fill="#E7D9D4" />
        {/* tiny potted sprout on the sill */}
        <rect x="180" y="204" width="22" height="20" fill="#D9A88F" />
        <rect x="184" y="200" width="14" height="6" fill="#C48F78" />
        <rect x="189" y="190" width="4" height="12" fill="#7BA888" />
        <rect x="181" y="186" width="8" height="6" fill="#A9D0AE" />
        <rect x="193" y="182" width="8" height="6" fill="#8DBF9A" />
      </g>

      {/* shelf with little jars */}
      <g opacity="0.9">
        <rect x="640" y="112" width="206" height="8" fill="#D7BFAF" />
        <rect x="650" y="120" width="10" height="10" fill="#C4A998" />
        <rect x="826" y="120" width="10" height="10" fill="#C4A998" />
        {/* jar 1 */}
        <rect x="668" y="76" width="32" height="36" fill="#FFFDF9" opacity="0.85" />
        <rect x="672" y="70" width="24" height="6" fill="#C8BCEB" />
        <rect x="672" y="94" width="24" height="14" fill="#EAC8D5" />
        {/* jar 2 */}
        <rect x="716" y="84" width="26" height="28" fill="#FFFDF9" opacity="0.85" />
        <rect x="720" y="78" width="18" height="6" fill="#B7D3C0" />
        <rect x="720" y="98" width="18" height="10" fill="#B7D3C0" opacity="0.8" />
        {/* little vase */}
        <rect x="760" y="82" width="28" height="30" fill="#A8B8D7" />
        <rect x="766" y="76" width="16" height="6" fill="#8FA1C4" />
        <rect x="772" y="62" width="4" height="16" fill="#7BA888" />
        <rect x="764" y="58" width="10" height="8" fill="#EAC8D5" />
        <rect x="776" y="54" width="10" height="8" fill="#C8BCEB" />
        <rect x="770" y="66" width="8" height="6" fill="#F7D46E" />
        {/* books */}
        <rect x="804" y="88" width="12" height="24" fill="#C8BCEB" />
        <rect x="816" y="82" width="14" height="30" fill="#EAC8D5" />
        <rect x="830" y="92" width="10" height="20" fill="#B7D3C0" />
      </g>

      {/* wooden desk */}
      <g>
        <rect x="0" y="704" width="900" height="12" fill="#E9D0B6" />
        <rect x="0" y="716" width="900" height="184" fill="#D8B999" />
        <rect x="0" y="716" width="900" height="8" fill="#CDAA88" />
        <rect x="0" y="806" width="900" height="6" fill="#C7A382" />
        <rect x="0" y="880" width="900" height="20" fill="#C29C7A" />
        {[0, 150, 300, 450, 600, 750].map((x) => (
          <rect key={x} x={x} y="724" width="6" height="156" fill="#CDAA88" opacity="0.75" />
        ))}
        {/* wood grain */}
        {[
          [40, 748, 70, 4], [180, 772, 90, 4], [700, 756, 80, 4], [84, 842, 60, 4], [760, 838, 90, 4],
          [330, 742, 54, 4], [580, 786, 64, 4], [60, 796, 36, 4], [820, 792, 40, 4], [260, 858, 70, 4],
        ].map(([x, y, w, h], i) => (
          <rect key={i} x={x} y={y} width={w} height={h} fill="#C19A77" opacity="0.5" />
        ))}
      </g>

      {/* paper roll on the left */}
      <g opacity="0.94">
        <rect x="42" y="548" width="86" height="164" fill="#F3E6D3" />
        <rect x="42" y="548" width="14" height="164" fill="#FFF9EF" />
        <rect x="114" y="548" width="14" height="164" fill="#E2D0B8" />
        <rect x="42" y="548" width="86" height="12" fill="#E8D6BE" />
        <rect x="48" y="560" width="74" height="10" fill="#D9C4AA" />
        <rect x="58" y="560" width="54" height="10" fill="#B79E82" />
        <rect x="42" y="610" width="86" height="10" fill="#EAC8D5" />
        <rect x="42" y="668" width="86" height="8" fill="#C8BCEB" />
        <rect x="74" y="596" width="20" height="52" fill="#FFFDF9" opacity="0.55" />
      </g>

      {/* ribbon spools on the right */}
      <g opacity="0.95">
        <rect x="742" y="756" width="96" height="18" fill="#C8BCEB" />
        <rect x="742" y="756" width="96" height="6" fill="#DED5F5" />
        <rect x="756" y="774" width="68" height="16" fill="#A99BD3" />
        <rect x="756" y="774" width="68" height="5" fill="#C8BCEB" />
        <rect x="770" y="790" width="40" height="8" fill="#8F80BD" />
        <rect x="760" y="726" width="74" height="18" fill="#EAC8D5" />
        <rect x="760" y="726" width="74" height="6" fill="#F7DDE6" />
        <rect x="772" y="744" width="50" height="12" fill="#D7A9BA" />
        <rect x="750" y="700" width="58" height="16" fill="#B7D3C0" />
        <rect x="750" y="700" width="58" height="5" fill="#D5E9DA" />
        <rect x="762" y="716" width="34" height="10" fill="#93B5A0" />
        {/* loose ribbon curl */}
        <rect x="694" y="770" width="48" height="8" fill="#EAC8D5" />
        <rect x="682" y="778" width="24" height="8" fill="#D7A9BA" />
        <rect x="676" y="786" width="16" height="8" fill="#EAC8D5" />
      </g>

      {/* scissors */}
      <g opacity="0.95" transform="translate(92 742)">
        <rect x="0" y="44" width="34" height="8" fill="#8E9AA6" />
        <rect x="34" y="36" width="34" height="8" fill="#B8C4CE" />
        <rect x="68" y="22" width="40" height="8" fill="#DCE5EB" />
        <rect x="108" y="10" width="34" height="8" fill="#F4F8FA" />
        <rect x="8" y="52" width="30" height="8" fill="#A9B6C2" />
        <rect x="38" y="58" width="36" height="8" fill="#C9D4DC" />
        <rect x="74" y="62" width="40" height="8" fill="#E4EBEF" />
        <rect x="0" y="70" width="20" height="10" fill="#8E9AA6" />
        <rect x="-8" y="80" width="24" height="22" fill="#A8B8D7" />
        <rect x="-4" y="102" width="16" height="8" fill="#8FA1C4" />
        <rect x="-4" y="88" width="16" height="12" fill="#FFFDF9" opacity="0.35" />
        <rect x="46" y="88" width="24" height="22" fill="#C8BCEB" />
        <rect x="50" y="110" width="16" height="8" fill="#A99BD3" />
        <rect x="50" y="94" width="16" height="12" fill="#FFFDF9" opacity="0.35" />
      </g>

      {/* tiny vase with sprigs on right desk */}
      <g opacity="0.95">
        <rect x="630" y="760" width="44" height="10" fill="#FFFDF9" />
        <rect x="636" y="770" width="32" height="8" fill="#E8DAD4" />
        <rect x="640" y="778" width="24" height="46" fill="#A8B8D7" />
        <rect x="640" y="778" width="8" height="46" fill="#C2D0E8" />
        <rect x="656" y="778" width="8" height="46" fill="#8FA1C4" />
        <rect x="650" y="740" width="4" height="38" fill="#7BA888" />
        <rect x="638" y="746" width="4" height="30" fill="#7BA888" />
        <rect x="662" y="742" width="4" height="34" fill="#7BA888" />
        <rect x="642" y="738" width="12" height="10" fill="#C8BCEB" />
        <rect x="662" y="732" width="12" height="10" fill="#EAC8D5" />
        <rect x="650" y="728" width="10" height="10" fill="#F7D46E" />
      </g>

      {/* tiny sparkles */}
      {[
        [300, 120, 8], [590, 180, 6], [280, 300, 6], [640, 380, 8], [180, 360, 6], [700, 520, 6], [250, 520, 6],
      ].map(([x, y, s], i) => (
        <g key={i} opacity="0.5">
          <rect x={x} y={y - s} width={4} height={s * 2} fill="#FFFDF9" />
          <rect x={x - s} y={y} width={s * 2} height={4} fill="#FFFDF9" />
        </g>
      ))}
    </svg>
  );
}

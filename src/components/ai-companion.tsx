export function AiCompanion({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-label="필로소테라피 AI 캐릭터"
      className={className}
      fill="none"
      role="img"
      viewBox="0 0 128 140"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M21 126c1-18 12-29 31-31h25c18 2 29 13 30 31"
        fill="#788B78"
      />
      <path
        d="M28 66c0-23 15-39 36-39s36 16 36 39v15c0 21-15 33-36 33S28 102 28 81V66Z"
        fill="#F3EADB"
        stroke="#D3C4AD"
        strokeWidth="2"
      />
      <path
        d="M23 67c0-27 17-46 41-46s41 19 41 46c-10-4-17-12-20-24-14 14-35 20-62 19Z"
        fill="#536B5C"
      />
      <circle cx="50" cy="76" r="3" fill="#36463B" />
      <circle cx="78" cy="76" r="3" fill="#36463B" />
      <path
        d="M55 89c5 6 13 6 18 0"
        stroke="#B9896E"
        strokeLinecap="round"
        strokeWidth="2"
      />
      <path
        d="M83 23c7-8 17-8 24 0"
        stroke="#B28B55"
        strokeLinecap="round"
        strokeWidth="2"
      />
      <path d="M103 11v9m-4-5h8" stroke="#B28B55" strokeLinecap="round" />
      <circle cx="18" cy="104" fill="#E7D7B9" r="5" />
      <circle cx="112" cy="104" fill="#E7D7B9" r="4" />
    </svg>
  );
}

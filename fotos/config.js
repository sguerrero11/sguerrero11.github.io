/* Public unsigned upload config — safe for client-side use (no API secret). */
window.FOTOS_CONFIG = {
  cloudName: "ajifi5vw",
  uploadPreset: "viagens_unsigned",
  folder: "viagens",
  /* Family shared-site gate — same as SITE_GATE (assets/secrets.js). */
  gatePassword: (typeof window !== "undefined" && window.SITE_GATE && window.SITE_GATE.password) || "arpex",
  metaTag: "viagens_gallery_meta",
  /* Chronological: oldest → newest */
  trips: [
    {
      id: "arraial",
      label: "Arraial do Cabo · 2025",
      tag: "trip_arraial",
      listUrl: "https://res.cloudinary.com/ajifi5vw/image/list/trip_arraial.json"
    },
    {
      id: "buzios",
      label: "Búzios · 2026",
      tag: "trip_buzios",
      listUrl: "https://res.cloudinary.com/ajifi5vw/image/list/trip_buzios.json"
    },
    {
      id: "paraty",
      label: "Paraty · 2026",
      tag: "trip_paraty",
      listUrl: "https://res.cloudinary.com/ajifi5vw/image/list/trip_paraty.json"
    },
    {
      id: "floripa",
      label: "Floripa · 2026",
      tag: "trip_floripa",
      listUrl: "https://res.cloudinary.com/ajifi5vw/image/list/trip_floripa.json"
    },
    {
      id: "norte",
      label: "Norte · 2027",
      tag: "trip_norte",
      listUrl: "https://res.cloudinary.com/ajifi5vw/image/list/trip_norte.json"
    }
  ]
};

/* Public Cloudinary unsigned upload config — safe for client-side use. */
window.FOTOS_CONFIG = {
  cloudName: "ajifi5vw",
  uploadPreset: "viagens_unsigned",
  folder: "viagens",
  trips: [
    {
      id: "norte",
      label: "Norte 2027",
      tag: "trip_norte",
      listUrl: "https://res.cloudinary.com/ajifi5vw/image/list/trip_norte.json"
    },
    {
      id: "floripa",
      label: "Floripa 2026",
      tag: "trip_floripa",
      listUrl: "https://res.cloudinary.com/ajifi5vw/image/list/trip_floripa.json"
    }
  ]
};

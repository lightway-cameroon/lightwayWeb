export const environment = {
  production: false,
  // Gateway Spring GraphQL
  graphqlUrl: 'http://localhost:4000/graphql',
  // Conservé pour l'interceptor existant (auth REST)
  apiUrl: 'http://localhost:8084',
  // Endpoints navigation (Lot AD : import REST & tuiles Leaflet)
  navigationRestUrl: 'http://localhost:4000/admin/navigation',
  mapTileUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  // Données simulées conformes aux contrats (basculer à false dès que le Lot A est livré)
  useMockRoads: true,
};

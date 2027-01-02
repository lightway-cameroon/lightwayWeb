export const environment = {
  production: false,
  // Gateway Spring GraphQL
  graphqlUrl: 'http://localhost:4000/graphql',
  // Conservé pour l'interceptor existant (auth REST)
  apiUrl: 'http://localhost:8084',
  // Endpoints navigation (Lot AD : import REST & tuiles Leaflet)
  navigationRestUrl: 'http://localhost:4000/admin/navigation',
  mapTileUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  // Données réelles branchées via la gateway (basculer à true pour le mode simulé hors ligne)
  useMockRoads: false,
};

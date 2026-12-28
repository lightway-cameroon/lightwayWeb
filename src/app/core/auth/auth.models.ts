export interface AuthPayload {
  accessToken: string;
  refreshToken: string;
  expiresIn: number; // secondes
}

export interface RegisterInput {
  email: string;
  name: string;
  phone?: string;
  password: string;
}
export interface LoginInput {
  email: string;
  password: string;
}

/** Réponse REST du endpoint de login/refresh (utilisée par AuthServiceSession). */
export interface TokensResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn?: number;
}



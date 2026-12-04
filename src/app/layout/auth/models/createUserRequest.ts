import { User } from '../../../features/dashboard/models/user.model';

export interface CreateUserRequest {
  name: string;
  email: string;
  phone: string | null;
  role: User['role'];
}

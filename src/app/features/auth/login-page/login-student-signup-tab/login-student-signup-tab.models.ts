import type { IUserDto } from '../../../../core/auth/auth.service';

export interface IDirectRegistrationSuccess {
  readonly token: string;
  readonly user: IUserDto;
}

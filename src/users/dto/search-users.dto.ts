import { IsString, IsNotEmpty } from 'class-validator';

export class SearchUsersDto {
  @IsString()
  @IsNotEmpty()
  searchText: string;
}

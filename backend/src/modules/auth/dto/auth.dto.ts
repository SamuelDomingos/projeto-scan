import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from "class-validator"
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger"

export class RegisterDto {
  @ApiProperty({ example: "voce@empresa.com" })
  @IsEmail()
  email!: string

  @ApiProperty({ example: "umaSenhaForte123" })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password!: string

  @ApiPropertyOptional({ example: "Seu Nome" })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string

  @ApiPropertyOptional({ example: "AB12CD34", maxLength: 16 })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  referralCode?: string
}

export class LoginDto {
  @ApiProperty({ example: "voce@empresa.com" })
  @IsEmail()
  email!: string

  @ApiProperty({ example: "umaSenhaForte123" })
  @IsString()
  @MinLength(1)
  password!: string
}

export class ChangePasswordDto {
  @ApiProperty({ example: "senhaAtual123" })
  @IsString()
  @MinLength(1)
  currentPassword!: string

  @ApiProperty({ example: "novaSenhaForte123" })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  newPassword!: string
}

export class ForgotPasswordDto {
  @ApiProperty({ example: "voce@empresa.com" })
  @IsEmail()
  email!: string
}

export class ResetPasswordDto {
  @ApiProperty({ example: "QmFzZTY0dXJsLXRva2VuLQ" })
  @IsString()
  @MinLength(16)
  @MaxLength(256)
  token!: string

  @ApiProperty({ example: "novaSenhaForte123" })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password!: string
}

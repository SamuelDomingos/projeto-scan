import { ApiProperty } from "@nestjs/swagger"
import { IsIn } from "class-validator"

/**
 * Como repetir um scan finalizado/falho:
 *  - `restart`: nova execução do zero;
 *  - `resume` : reaproveita a superfície descoberta e retoma depois da última
 *               etapa pesada concluída (recon/crawl/nuclei).
 */
export class RetryScanDto {
  @ApiProperty({ enum: ["restart", "resume"], default: "restart" })
  @IsIn(["restart", "resume"])
  mode!: "restart" | "resume"
}

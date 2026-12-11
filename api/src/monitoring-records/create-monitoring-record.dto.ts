import { Transform, type TransformFnParams } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, IsString, IsUUID, Matches, Max, Min } from 'class-validator';
import { MAX_FIELD_ID, MIN_FIELD_ID } from '../fields/field-id';

const PESTS = ['Chinche', 'Isoca', 'Trips', 'Arañuela', 'Pulgón'] as const;

function parseInteger({ value }: TransformFnParams): unknown {
  return typeof value === 'string' && /^-?\d+$/.test(value) ? Number(value) : value;
}

export class CreateMonitoringRecordDto {
  @IsUUID()
  id!: string;

  @Transform(parseInteger)
  @IsInt()
  @Min(MIN_FIELD_ID)
  @Max(MAX_FIELD_ID)
  fieldId!: number;

  @IsIn(PESTS)
  pest!: (typeof PESTS)[number];

  @Transform(parseInteger)
  @IsInt()
  @Min(0)
  @Max(50)
  count!: number;

  @IsOptional()
  @IsString()
  observation?: string;

  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/)
  capturedAt!: string;
}

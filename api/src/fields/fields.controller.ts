import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import { FieldsService } from './fields.service';

@Controller('fields')
export class FieldsController {
  constructor(private readonly fields: FieldsService) {}

  @Get()
  async list(@Res() response: Response): Promise<void> {
    const fields = await this.fields.list();
    response.type('application/geo+json').end(JSON.stringify(fields));
  }
}

import { Controller, Get, Headers, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';
import { FieldsService } from './fields.service';

@Controller('fields')
export class FieldsController {
  constructor(private readonly fields: FieldsService) {}

  @Get()
  async list(
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    const { toGeoJson, tag } = await this.fields.getSnapshot();
    const weakTag = `W/${tag}`;

    response.setHeader('ETag', weakTag);
    const candidates = ifNoneMatch?.split(',').map((value) => value.trim()) ?? [];
    if (candidates.some((candidate) => candidate === '*' || candidate === tag || candidate === weakTag)) {
      response.status(HttpStatus.NOT_MODIFIED).end();
      return;
    }

    response.type('application/geo+json').json(toGeoJson());
  }
}

import { Controller, Get, Headers, Res } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Response } from 'express';
import type { FeatureCollection, Polygon } from 'geojson';
import { Repository } from 'typeorm';
import { Field } from './field.entity';

type FieldProperties = Pick<Field, 'id' | 'name' | 'crop'>;
type FieldRow = FieldProperties & Pick<Field, 'geometry'> & { latestUpdate: string };

@Controller('fields')
export class FieldsController {
  constructor(@InjectRepository(Field) private readonly fields: Repository<Field>) {}

  @Get()
  async list(
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    const rows = await this.fields
      .createQueryBuilder('field')
      .select('field.id', 'id')
      .addSelect('field.name', 'name')
      .addSelect('field.crop', 'crop')
      .addSelect('field.geometry', 'geometry')
      .addSelect('EXTRACT(EPOCH FROM MAX(field.updatedAt) OVER ())::text', 'latestUpdate')
      .orderBy('field.id', 'ASC')
      .getRawMany<FieldRow>();

    const tag = `"${rows.length}-${rows[0]?.latestUpdate ?? 'empty'}"`;
    response.setHeader('ETag', `W/${tag}`);
    const matches = ifNoneMatch?.split(',').some((value) => {
      const candidate = value.trim();
      return candidate === '*' || candidate === tag || candidate === `W/${tag}`;
    });
    if (matches) {
      response.status(304).end();
      return;
    }

    const collection: FeatureCollection<Polygon, FieldProperties> = {
      type: 'FeatureCollection',
      features: rows.map(({ id, name, crop, geometry }) => ({
        type: 'Feature',
        properties: { id, name, crop },
        geometry,
      })),
    };
    response.type('application/geo+json').json(collection);
  }
}

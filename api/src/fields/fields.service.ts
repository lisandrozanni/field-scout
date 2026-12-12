import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { FeatureCollection, Polygon } from 'geojson';
import type { Repository } from 'typeorm';
import { Field } from './field.entity';

type FieldProperties = Pick<Field, 'id' | 'name' | 'crop'>;

@Injectable()
export class FieldsService {
  constructor(@InjectRepository(Field) private readonly fields: Repository<Field>) {}

  async list(): Promise<FeatureCollection<Polygon, FieldProperties>> {
    const rows = await this.fields.find({
      select: { id: true, name: true, crop: true, geometry: true },
      order: { id: 'ASC' },
    });

    return {
      type: 'FeatureCollection',
      features: rows.map(({ id, name, crop, geometry }) => ({
        type: 'Feature',
        properties: { id, name, crop },
        geometry,
      })),
    };
  }
}

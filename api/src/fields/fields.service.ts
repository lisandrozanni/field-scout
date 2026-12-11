import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { FeatureCollection, Polygon } from 'geojson';
import type { Repository } from 'typeorm';
import { Field } from './field.entity';

type FieldProperties = Pick<Field, 'id' | 'name' | 'crop'>;
type FieldRow = FieldProperties & Pick<Field, 'geometry'> & { latestUpdate: string };

@Injectable()
export class FieldsService {
  constructor(@InjectRepository(Field) private readonly fields: Repository<Field>) {}

  async getSnapshot() {
    const rows = await this.fields
      .createQueryBuilder('field')
      .select('field.id', 'id')
      .addSelect('field.name', 'name')
      .addSelect('field.crop', 'crop')
      .addSelect('field.geometry', 'geometry')
      .addSelect('EXTRACT(EPOCH FROM MAX(field.updatedAt) OVER ())::text', 'latestUpdate')
      .orderBy('field.id', 'ASC')
      .getRawMany<FieldRow>();

    return {
      tag: `"${rows.length}-${rows[0]?.latestUpdate ?? 'empty'}"`,
      toGeoJson(): FeatureCollection<Polygon, FieldProperties> {
        return {
          type: 'FeatureCollection',
          features: rows.map(({ id, name, crop, geometry }) => ({
            type: 'Feature',
            properties: { id, name, crop },
            geometry,
          })),
        };
      },
    };
  }
}

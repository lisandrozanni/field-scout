import type { Polygon } from 'geojson';
import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('fields')
export class Field {
  @PrimaryColumn('integer')
  id!: number;

  @Column('text')
  name!: string;

  @Column('text')
  crop!: string;

  @Column('jsonb')
  geometry!: Polygon;

  @UpdateDateColumn({
    name: 'updated_at',
    type: 'timestamptz',
    default: () => 'CURRENT_TIMESTAMP',
  })
  updatedAt!: Date;
}

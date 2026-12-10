import 'reflect-metadata';
import { DataSource, type DataSourceOptions } from 'typeorm';
import { Field } from '../fields/field.entity';
import { CreateFields1760000000000 } from './migrations/1760000000000-create-fields';
import { CreateMonitoringRecords1760000000001 } from './migrations/1760000000001-create-monitoring-records';

export const databaseOptions: DataSourceOptions = {
  type: 'postgres',
  host: process.env.POSTGRES_HOST ?? 'localhost',
  port: Number(process.env.POSTGRES_PORT ?? 5432),
  username: process.env.POSTGRES_USER ?? 'field_scout',
  password: process.env.POSTGRES_PASSWORD ?? 'field_scout',
  database: process.env.POSTGRES_DB ?? 'field_scout',
  entities: [Field],
  migrations: [CreateFields1760000000000, CreateMonitoringRecords1760000000001],
  synchronize: false,
};

export default new DataSource(databaseOptions);

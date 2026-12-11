import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { databaseOptions } from './database/data-source';
import { FieldsModule } from './fields/fields.module';
import { MonitoringRecordsModule } from './monitoring-records/monitoring-records.module';

@Module({
  imports: [TypeOrmModule.forRoot(databaseOptions), FieldsModule, MonitoringRecordsModule],
})
export class AppModule {}

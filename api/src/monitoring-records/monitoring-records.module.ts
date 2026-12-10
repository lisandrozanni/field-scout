import { Module } from '@nestjs/common';
import { MonitoringRecordsController } from './monitoring-records.controller';
import { MonitoringRecordsService } from './monitoring-records.service';

@Module({
  controllers: [MonitoringRecordsController],
  providers: [MonitoringRecordsService],
})
export class MonitoringRecordsModule {}
